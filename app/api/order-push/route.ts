import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

/**
 * V5.14 : envoi des notifications « Nouvelle commande disponible » au personnel.
 *
 * Appelée par la base Supabase (déclencheur trg_orders_queue_push via pg_net) juste après
 * l'enregistrement d'une commande, avec un jeton unique et à usage unique. Sans ce jeton valide,
 * rien n'est envoyé : la route ne peut pas servir à envoyer de fausses notifications.
 * Les clés d'envoi (VAPID) restent dans Supabase (table privée push_config) : aucune clé dans le code.
 * Aucune donnée personnelle ni détail de commande n'est envoyé dans la notification.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ClaimResult {
  kind: "order" | "test";
  tag: string;
  vapid_public_key: string;
  vapid_private_key: string;
  vapid_subject: string;
  subscriptions: { endpoint: string; p256dh: string; auth: string }[];
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return json({ error: "not_configured" }, 503);

  let body: { id?: unknown; token?: unknown };
  try {
    body = (await request.json()) as { id?: unknown; token?: unknown };
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const id = typeof body.id === "string" ? body.id : "";
  const token = typeof body.token === "string" ? body.token : "";
  if (!UUID.test(id) || !UUID.test(token)) return json({ error: "bad_request" }, 400);

  const supabase = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("push_claim", { p_id: id, p_token: token });
  if (error) return json({ error: "claim_failed" }, 500);
  if (!data) return json({ error: "invalid_or_used_token" }, 404);
  const claim = data as unknown as ClaimResult;

  const payload = JSON.stringify(
    claim.kind === "test"
      ? {
          title: "Test des notifications",
          body: "Les notifications de commandes fonctionnent sur cet appareil.",
          tag: claim.tag,
          url: "/admin/dashboard?tab=orders",
        }
      : {
          title: "Nouvelle commande disponible",
          body: "Ouvrez la page Commandes pour confirmer sa réception.",
          tag: claim.tag,
          url: "/admin/dashboard?tab=orders",
        }
  );

  const options: webpush.RequestOptions = {
    vapidDetails: {
      subject: claim.vapid_subject,
      publicKey: claim.vapid_public_key,
      privateKey: claim.vapid_private_key,
    },
    TTL: 4 * 60 * 60, // une commande non livrée dans les 4 h n'a plus de sens
    urgency: "high",
    timeout: 10000,
  };
  // Remplacement côté service de notification : une seule version par commande (jamais de doublon)
  const topic = claim.tag.replace(/^shakpot-(order|test)-/, "").replace(/-/g, "");
  if (/^[A-Za-z0-9_-]{1,32}$/.test(topic)) options.topic = topic;

  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    (claim.subscriptions ?? []).map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          options
        );
        sent += 1;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // Abonnement expiré ou supprimé (application désinstallée, autorisation retirée…)
        if (status === 404 || status === 410) gone.push(sub.endpoint);
      }
    })
  );

  if (gone.length > 0) {
    await supabase.rpc("push_remove_endpoints", { p_id: id, p_token: token, p_endpoints: gone });
  }

  return json({ sent, removed: gone.length, total: claim.subscriptions?.length ?? 0 });
}
