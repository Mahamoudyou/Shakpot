// ==============================================================================
// MOYENS DE PAIEMENT
// - V5.11 : méthodes configurées par le restaurant, PAR BRANCHE (Administration → Paiements,
//   table payment_methods). Dès qu'au moins une méthode active existe, seules celles-ci sont
//   proposées au client, et uniquement celles de la branche qui prépare sa commande.
// - Sinon (restaurant pas encore configuré) : liste historique ci-dessous, validée côté serveur
//   par create_order_with_items (supabase.sql).
// ==============================================================================

import type { Database } from "@/types/database.types";

export const PAYMENT_METHODS = [
  { id: "waafi", name: "Waafi", desc: "Telesom / Waafi Mobile", badge: "WAAFI" },
  { id: "dmoney", name: "D-Money", desc: "Djibouti Telecom", badge: "D-MONEY" },
  { id: "exipay", name: "Exipay", desc: "Paiement sécurisé", badge: "EXIPAY" },
  { id: "sabapay", name: "SabaPay", desc: "Banque Saba Islamique", badge: "SABA" },
  { id: "kakpay", name: "KakPay", desc: "Portefeuille mobile", badge: "KAKPAY" },
  { id: "cacpay", name: "CacPay", desc: "CAC Bank Mobile", badge: "CACPAY" },
] as const;

export type PaymentMethodRow = Database["public"]["Tables"]["payment_methods"]["Row"];

/** Types proposés dans le formulaire (paiement manuel : QR code + code marchand + consigne). */
export const PAYMENT_METHOD_TYPES = [
  { id: "cash_on_delivery", label: "Paiement à la livraison" },
  { id: "cinetpay", label: "Payer avec CinetPay" },
  { id: "paytech", label: "Payer avec PayTech" },
  { id: "stripe", label: "Payer avec Stripe" },
  { id: "wave", label: "Payer avec Wave" },
  { id: "money_fusion", label: "Payer avec Money Fusion" },
  { id: "other", label: "Autre" },
] as const;

export type PaymentMethodType = (typeof PAYMENT_METHOD_TYPES)[number]["id"];

export interface PaymentMethod {
  id: string;
  branchSlug: string;
  type: PaymentMethodType;
  name: string;
  merchantCode: string;
  qrCodeUrl: string | null;
  logoUrl: string | null;
  instructions: string;
  isActive: boolean;
  sortOrder: number;
}

export const PAYMENT_LIMITS = { name: 60, merchantCode: 40, instructions: 500, perBranch: 20 } as const;

/** Mêmes règles que la RPC admin_save_payment_method. */
export const MERCHANT_CODE_FORMAT = /^[A-Za-z0-9*#+._/-]([A-Za-z0-9 *#+._/-]*[A-Za-z0-9*#+._/-])?$/;
export const PAYMENT_IMAGE_FORMAT = /^(https:\/\/|\/)[^\s"<>]+\.(png|jpe?g|webp|gif|avif|svg)(\?[^\s"<>]*)?$/i;

export function isPaymentMethodType(value: string): value is PaymentMethodType {
  return PAYMENT_METHOD_TYPES.some((t) => t.id === value);
}

export function paymentTypeLabel(type: string): string {
  return PAYMENT_METHOD_TYPES.find((t) => t.id === type)?.label ?? "Autre";
}

export function mapPaymentMethod(row: PaymentMethodRow): PaymentMethod {
  return {
    id: row.id,
    branchSlug: row.branch_slug,
    type: isPaymentMethodType(row.method_type) ? row.method_type : "other",
    name: row.name,
    merchantCode: row.merchant_code ?? "",
    qrCodeUrl: row.qr_code_url || null,
    logoUrl: row.logo_url || null,
    instructions: row.instructions ?? "",
    isActive: row.is_active,
    sortOrder: row.sort_order ?? 0,
  };
}

/** Méthodes actives d'une branche, dans l'ordre de création. */
export function methodsForBranch(methods: readonly PaymentMethod[], branchSlug: string | null | undefined): PaymentMethod[] {
  if (!branchSlug) return [];
  return methods.filter((m) => m.isActive && m.branchSlug === branchSlug);
}

/** Le restaurant utilise-t-il ses propres méthodes (au moins une active) ? */
export function usesCustomPayments(methods: readonly PaymentMethod[]): boolean {
  return methods.some((m) => m.isActive);
}

export interface PaymentMethodInput {
  branchSlug: string;
  type: PaymentMethodType;
  name: string;
  merchantCode: string;
  qrCodeUrl: string | null;
  logoUrl: string | null;
  instructions: string;
  isActive: boolean;
}

/** Contrôle du formulaire (le serveur refait les mêmes vérifications). Renvoie les erreurs par champ. */
export function validatePaymentMethod(input: PaymentMethodInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.name.replace(/\s+/g, " ").trim();
  const code = input.merchantCode.replace(/\s+/g, " ").trim();
  if (!input.branchSlug) errors.branch = "Choisissez la branche de cette méthode de paiement.";
  if (!name) errors.name = "Le nom de la méthode est obligatoire.";
  else if (name.length > PAYMENT_LIMITS.name) errors.name = `${PAYMENT_LIMITS.name} caractères maximum.`;
  if (code && (code.length > PAYMENT_LIMITS.merchantCode || !MERCHANT_CODE_FORMAT.test(code))) {
    errors.merchantCode = "Code marchand invalide : lettres, chiffres et * # + - . / _ uniquement (40 caractères maximum).";
  }
  if (input.instructions.trim().length > PAYMENT_LIMITS.instructions) {
    errors.instructions = `${PAYMENT_LIMITS.instructions} caractères maximum.`;
  }
  if (input.type !== "cash_on_delivery" && !code && !input.qrCodeUrl) {
    errors.merchantCode = errors.merchantCode ?? "Indiquez le code marchand ou choisissez le QR code de paiement.";
  }
  return errors;
}

/**
 * Copie un texte dans le presse-papiers : API moderne (HTTPS) puis repli pour les anciens
 * navigateurs mobiles (zone de texte temporaire + execCommand). Renvoie true si la copie a réussi.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // on tente le repli ci-dessous
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
