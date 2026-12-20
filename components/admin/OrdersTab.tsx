"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminCurrency } from "@/lib/i18n/useI18n";
import {
  RefreshCw,
  Phone,
  MapPin,
  Clock,
  Utensils,
  Bike,
  Package,
  Loader2,
  AlertCircle,
  ClipboardList,
  Store,
  BellRing,
  CheckCheck,
} from "lucide-react";
import { useOrderAlerts, OrderAlertDeviceControls } from "@/components/admin/OrderAlerts";
import { useAdminSession } from "@/components/admin/AdminSession";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID } from "@/lib/config";
import { customerPhoneE164, formatInternationalPhone } from "@/lib/phoneValidation";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useDelivery } from "@/lib/context/DeliveryContext";
import type { Database, Json, OrderStatus } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type OrderWithItems = OrderRow & { order_items: OrderItemRow[] | null };

const STATUS_OPTIONS: { value: OrderStatus; label: string; className: string }[] = [
  { value: "en_attente", label: "En attente", className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
  { value: "confirmee", label: "Confirmée", className: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30" },
  { value: "en_preparation", label: "En préparation", className: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30" },
  { value: "prete", label: "Prête", className: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30" },
  { value: "en_livraison", label: "En livraison", className: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30" },
  { value: "livree", label: "Livrée / Servie", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
  { value: "annulee", label: "Annulée", className: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30" },
];

const ACTIVE_STATUSES: OrderStatus[] = ["en_attente", "confirmee", "en_preparation", "prete", "en_livraison"];

const MODE_LABELS: Record<string, { label: string; icon: typeof Utensils }> = {
  sur_place: { label: "Sur place", icon: Utensils },
  livraison: { label: "Livraison", icon: Bike },
  en_route: { label: "À emporter", icon: Package },
  a_emporter: { label: "À emporter", icon: Package },
};

interface OptionView {
  name: string;
  quantity: number;
  groupTitle?: string;
}

function parseOptions(value: Json): OptionView[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((o) => {
    if (o && typeof o === "object" && !Array.isArray(o) && typeof o.name === "string") {
      return [
        {
          name: o.name,
          quantity: typeof o.quantity === "number" ? o.quantity : 1,
          groupTitle: typeof o.groupTitle === "string" ? o.groupTitle : undefined,
        },
      ];
    }
    return [];
  });
}

/** Date d'une commande, affichée dans le fuseau horaire du restaurant (Paramètres → Entreprise). */
function formatDate(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function orderReference(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

interface OrdersTabProps {
  onNotify: (message: string, kind?: "success" | "error") => void;
}

export function OrdersTab({ onNotify }: OrdersTabProps) {
  const { price } = useAdminCurrency();
  const { settings } = useSiteSettings();
  const { branches: allBranches } = useDelivery();
  // V5.17 : un membre Staff ne reçoit (RLS) et ne filtre que ses branches ; null = toutes
  const myBranches = useAdminSession()?.branchSlugs ?? null;
  const branchKey = myBranches?.join(",") ?? "*";
  const branches = myBranches ? allBranches.filter((b) => myBranches.includes(b.id)) : allBranches;
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"active" | "all" | OrderStatus>("active");
  const [pickedBranch, setBranchFilter] = useState<string>("all");
  const branchFilter = branches.some((b) => b.id === pickedBranch) ? pickedBranch : "all";
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  // V5.14 : réception confirmée par le personnel (sonnerie de CETTE commande arrêtée)
  const alerts = useOrderAlerts();

  const handleAcknowledge = async (order: OrderWithItems) => {
    if (!alerts) return;
    const result = await alerts.acknowledge(order.id);
    if (result.ok) {
      const now = new Date().toISOString();
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, received_at: o.received_at ?? now } : o)));
      onNotify(`Commande #${orderReference(order.id)} : réception confirmée`);
    } else {
      onNotify(`Échec de la confirmation : ${result.error}`, "error");
    }
  };

  const loadOrders = useCallback(async () => {
    const supabase = createClient();
    const { data, error: loadErr } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("restaurant_id", RESTAURANT_ID)
      .order("created_at", { ascending: false })
      .limit(200);

    if (loadErr) {
      setError(loadErr.message);
    } else {
      setOrders((data ?? []) as OrderWithItems[]);
      setError(null);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (delay: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadOrders(), delay);
    };

    schedule(0);

    // Nouvelles commandes et changements de statut en temps réel
    const channel = supabase
      .channel(`shakpot-orders-${RESTAURANT_ID}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `restaurant_id=eq.${RESTAURANT_ID}` },
        () => schedule(300)
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [loadOrders, branchKey]);

  const handleStatusChange = async (order: OrderWithItems, status: OrderStatus) => {
    if (status === order.status) return;
    setUpdatingId(order.id);
    const previous = order.status;
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status } : o)));

    const { error: updateErr } = await createClient()
      .from("orders")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", order.id);

    setUpdatingId(null);
    if (updateErr) {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: previous } : o)));
      onNotify(`Échec de la mise à jour : ${updateErr.message}`, "error");
    } else {
      const label = STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status;
      onNotify(`Commande #${orderReference(order.id)} : ${label}`);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? ACTIVE_STATUSES.includes(o.status) : o.status === statusFilter);
      const matchesBranch = branchFilter === "all" || o.branch_slug === branchFilter;
      return matchesStatus && matchesBranch;
    });
  }, [orders, statusFilter, branchFilter]);

  const pendingCount = orders.filter((o) => o.status === "en_attente").length;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="bg-surface p-4 sm:p-5 rounded-2xl border border-border flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-foreground flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-600" />
            <span>Commandes</span>
            {pendingCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500 text-white font-extrabold">
                {pendingCount} en attente
              </span>
            )}
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Commandes passées sur le site (mise à jour en temps réel). Le client les envoie aussi par WhatsApp à la branche.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 rounded-xl border border-border bg-surface text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            aria-label="Filtrer par statut"
          >
            <option value="active">Commandes en cours</option>
            <option value="all">Toutes les commandes</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border bg-surface text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            aria-label="Filtrer par branche"
          >
            <option value="all">{myBranches ? "Toutes mes branches" : "Toutes les branches"}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              void loadOrders();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted hover:text-foreground hover:bg-surface-hover"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {myBranches && (
        <p className={`text-xs font-semibold flex items-start gap-1.5 ${branches.length > 0 ? "text-muted" : "text-rose-600 dark:text-rose-400"}`}>
          <Store className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span>
            {branches.length > 0
              ? `Vos branches : ${branches.map((b) => b.name).join(", ")}`
              : "Aucune branche ne vous est affectée : demandez à un administrateur de choisir vos branches (page Personnel)."}
          </span>
        </p>
      )}

      <OrderAlertDeviceControls compact onNotify={onNotify} />

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-600 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Impossible de charger les commandes : {error}</span>
        </div>
      )}

      {isLoading && orders.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-muted text-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Chargement des commandes…</span>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="text-center py-12 bg-surface rounded-2xl border border-border border-dashed">
          <ClipboardList className="w-10 h-10 mx-auto text-muted/60 mb-3" />
          <p className="text-sm font-semibold text-foreground">Aucune commande</p>
          <p className="text-xs text-muted mt-1">Aucune commande ne correspond aux filtres sélectionnés.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const mode = MODE_LABELS[order.mode] ?? MODE_LABELS.sur_place;
            const ModeIcon = mode.icon;
            const statusInfo = STATUS_OPTIONS.find((s) => s.value === order.status) ?? STATUS_OPTIONS[0];
            // Nouvelle commande dont la réception n'est pas encore confirmée (elle sonne)
            const awaitingAck =
              order.received_at === null && order.status !== "livree" && order.status !== "annulee";
            const isAcknowledging = alerts?.acknowledgingIds.includes(order.id) ?? false;

            return (
              <div
                key={order.id}
                className={`bg-surface border rounded-2xl p-4 sm:p-5 space-y-3 ${
                  awaitingAck ? "border-rose-500 ring-2 ring-rose-500/30" : "border-border"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-foreground">
                      #{orderReference(order.id)}
                      <span className="ml-2 text-xs font-semibold text-muted">{formatDate(order.created_at, settings.timezone)}</span>
                    </p>
                    <p className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <ModeIcon className="w-3.5 h-3.5" />
                        {mode.label}
                      </span>
                      {order.branch_name && (
                        <span className="inline-flex items-center gap-1">
                          <Store className="w-3.5 h-3.5" />
                          {order.branch_name}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className={`shrink-0 text-[11px] font-bold px-2 py-1 rounded-lg border ${statusInfo.className}`}>
                    {statusInfo.label}
                  </span>
                </div>

                <div className="text-xs space-y-1 text-foreground">
                  <p className="font-bold">
                    {order.customer_name}
                    <a
                      href={`tel:${customerPhoneE164(order.customer_phone)}`}
                      className="ml-2 inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
                    >
                      <Phone className="w-3 h-3" />
                      {formatInternationalPhone(customerPhoneE164(order.customer_phone))}
                    </a>
                  </p>
                  {order.mode === "sur_place" && order.table_number && (
                    <p className="text-muted">Table N° {order.table_number}</p>
                  )}
                  {order.mode === "livraison" && (
                    <p className="text-muted inline-flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {order.delivery_zone}
                        {order.delivery_address ? ` — ${order.delivery_address}` : ""}
                      </span>
                    </p>
                  )}
                  {(order.mode === "en_route" || order.mode === "a_emporter") && order.pickup_time && (
                    <p className="text-muted inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Retrait à {order.pickup_time}
                    </p>
                  )}
                  {order.instructions && (
                    <p className="text-amber-700 dark:text-amber-300">📝 {order.instructions}</p>
                  )}
                </div>

                <ul className="text-xs border-t border-border pt-2 space-y-1.5">
                  {(order.order_items ?? []).map((item) => {
                    const options = parseOptions(item.selected_options);
                    return (
                      <li key={item.id} className="flex justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-semibold text-foreground">
                            {item.quantity} × {item.product_name}
                          </span>
                          {options.length > 0 && (
                            <span className="block text-muted text-[11px]">
                              {options.map((o) => `${o.name}${o.quantity > 1 ? ` x${o.quantity}` : ""}`).join(", ")}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-muted">
                          {price(item.total_price)}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-3">
                  <div className="text-xs text-muted">
                    {order.delivery_fee > 0 && (
                      <span className="block">Livraison : {price(order.delivery_fee)}</span>
                    )}
                    <span className="text-sm font-black text-foreground">
                      Total : {price(order.total)}
                    </span>
                    {order.payment_method && (
                      <span className="ml-2 uppercase text-[10px] font-bold">({order.payment_method})</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {updatingId === order.id && <Loader2 className="w-4 h-4 animate-spin text-muted" />}
                    <select
                      value={order.status}
                      onChange={(e) => void handleStatusChange(order, e.target.value as OrderStatus)}
                      disabled={updatingId === order.id}
                      className="px-3 py-2 rounded-xl border border-border bg-surface text-foreground text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      aria-label={`Statut de la commande ${orderReference(order.id)}`}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* V5.14 : confirmation de réception (arrête la sonnerie de CETTE commande uniquement) */}
                {awaitingAck ? (
                  <div className="flex justify-center border-t border-rose-500/30 pt-3">
                    <button
                      type="button"
                      onClick={() => void handleAcknowledge(order)}
                      disabled={isAcknowledging || !alerts}
                      title="Confirmer la réception de la commande"
                      aria-label={`Confirmer la réception de la commande ${orderReference(order.id)}`}
                      className="w-12 h-12 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 transition-transform active:scale-95 disabled:opacity-60 cursor-pointer"
                    >
                      {isAcknowledging ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <BellRing className="w-5 h-5 animate-pulse" />
                      )}
                    </button>
                  </div>
                ) : (
                  order.received_by && (
                    <p
                      className="flex justify-center text-emerald-600 dark:text-emerald-400"
                      title="Réception confirmée"
                      aria-label="Réception confirmée"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </p>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
