// ==============================================================================
// BRANCHES & ZONES DE LIVRAISON (Paramètres → Livraison)
// Données issues des tables `branches` et `delivery_zones` de Supabase (une configuration
// par restaurant et par branche). Logique pure, partagée par le site, l'administration et les tests.
// Le montant réellement facturé est toujours recalculé par create_order_with_items (serveur).
// ==============================================================================

import type { Database } from "@/types/database.types";
import { WeeklySchedule, parseBranchHours } from "@/lib/businessHours";

type BranchRow = Database["public"]["Tables"]["branches"]["Row"];
type ZoneRow = Database["public"]["Tables"]["delivery_zones"]["Row"];

export interface Branch {
  /** Identifiant fonctionnel (slug) : c'est lui qui est stocké dans le panier et envoyé au serveur. */
  id: string;
  name: string;
  whatsappPhone: string;
  displayPhone: string;
  isActive: boolean;
  /** Livraison activée pour cette branche (Paramètres → Livraison ou Entreprise → Options de service). */
  deliveryEnabled: boolean;
  /** « Sur place » proposé par cette branche (Paramètres → Entreprise → Options de service). */
  dineInEnabled: boolean;
  /** « À emporter » proposé par cette branche. */
  takeawayEnabled: boolean;
  /** Livraison gratuite configurée pour cette branche (Paramètres → Livraison → Livraison gratuite). */
  freeDeliveryEnabled: boolean;
  /** Créneau de gratuité en minutes depuis minuit (heure locale du restaurant, fin exclue). */
  freeDeliveryStart: number | null;
  freeDeliveryEnd: number | null;
  /** Horaires propres à la branche (Paramètres → Entreprise) ; null = non configurés (V5.15). */
  openingHours: WeeklySchedule | null;
}

/** Offre de livraison gratuite telle qu'appliquée au panier (interrupteur général + branche). */
export interface FreeDeliveryWindow {
  start: number;
  end: number;
}

export interface DeliveryZone {
  /** UUID de la zone (envoyé au serveur, qui retrouve le tarif officiel). */
  id: string;
  slug: string;
  name: string;
  description: string;
  /** Slug de la branche qui dessert la zone. */
  branchId: string;
  /** Frais de livraison (montant entier dans la devise du restaurant). */
  price: number;
  estimatedTime: string;
  createdAt: string;
}

export const BRANCH_NAME_MAX = 60;

/** Ce que la suppression d'une branche modifie (RPC admin_branch_usage). */
export interface BranchUsage {
  zones: number;
  payments: number;
  /** Produits vendus uniquement dans cette branche. */
  productsOnly: number;
  /** Membres Staff affectés uniquement à cette branche. */
  staffOnly: number;
  orders: number;
  openOrders: number;
}

export function branchUsageFromJson(data: unknown): BranchUsage {
  const row = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const num = (key: string) => Number(row[key]) || 0;
  return {
    zones: num("zones"),
    payments: num("payments"),
    productsOnly: num("products_only"),
    staffOnly: num("staff_only"),
    orders: num("orders"),
    openOrders: num("open_orders"),
  };
}

export const ZONE_NAME_MAX = 60;
export const ZONE_DESCRIPTION_MAX = 200;
export const ZONE_PRICE_MAX = 1_000_000;

/** « BALBALA 11 » / « balbala_11 » → « balbala_11 » (compatibilité avec les anciens paniers). */
export function normalizeBranchSlug(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, "_");
}

export function branchFromRow(row: Partial<BranchRow>): Branch | null {
  if (!row.slug || !row.name) return null;
  return {
    id: row.slug,
    name: row.name,
    whatsappPhone: (row.whatsapp_phone ?? "").replace(/\D/g, ""),
    displayPhone: row.display_phone ?? row.whatsapp_phone ?? "",
    isActive: row.is_active !== false,
    deliveryEnabled: row.delivery_enabled !== false,
    dineInEnabled: row.service_dine_in !== false,
    takeawayEnabled: row.service_takeaway !== false,
    freeDeliveryEnabled: row.free_delivery_enabled === true,
    freeDeliveryStart: minuteOrNull(row.free_delivery_start),
    freeDeliveryEnd: minuteOrNull(row.free_delivery_end),
    openingHours: parseBranchHours(row.opening_hours),
  };
}

export const MINUTES_PER_DAY = 1440;

function minuteOrNull(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < MINUTES_PER_DAY ? n : null;
}

export function zoneFromRow(row: Partial<ZoneRow>): DeliveryZone | null {
  if (!row.id || !row.name || !row.branch_slug || row.is_active === false) return null;
  const price = Number(row.price);
  if (!Number.isFinite(price) || price < 0) return null;
  return {
    id: row.id,
    slug: row.zone_slug ?? row.id,
    name: row.name,
    description: row.description ?? "",
    branchId: row.branch_slug,
    price: Math.round(price),
    estimatedTime: row.estimated_time ?? "",
    createdAt: row.created_at ?? "",
  };
}

/** Zones d'une branche (jamais celles d'une autre), dans l'ordre de création. */
export function zonesForBranch(zones: DeliveryZone[], branchId: string | null | undefined): DeliveryZone[] {
  const slug = normalizeBranchSlug(branchId);
  if (!slug) return [];
  return zones
    .filter((z) => z.branchId === slug)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name));
}

/** Zones réellement proposées aux clients : branche active, livraison activée, au moins une zone. */
export function deliverableZones(branch: Branch | null | undefined, zones: DeliveryZone[]): DeliveryZone[] {
  if (!branch || !branch.isActive || !branch.deliveryEnabled) return [];
  return zonesForBranch(zones, branch.id);
}

/** Options de service d'une branche (aucune si la branche est inconnue ou fermée). */
export interface BranchServices {
  delivery: boolean;
  dineIn: boolean;
  takeaway: boolean;
}

export function branchServices(branch: Branch | null | undefined): BranchServices {
  if (!branch || !branch.isActive) return { delivery: false, dineIn: false, takeaway: false };
  return { delivery: branch.deliveryEnabled, dineIn: branch.dineInEnabled, takeaway: branch.takeawayEnabled };
}

/** Minutes écoulées depuis minuit (0-1439) dans le fuseau du restaurant. */
export function localMinutes(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? NaN);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? NaN);
    if (Number.isFinite(h) && Number.isFinite(m)) return ((h % 24) * 60 + m) % MINUTES_PER_DAY;
  } catch {
    // fuseau invalide : heure UTC
  }
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

/**
 * La minute `m` est-elle dans le créneau [start, end[ ?
 * start < end : créneau dans la journée ; start > end : créneau qui traverse minuit (ex. 22:00 → 02:00) ;
 * start = end : toute la journée. Même règle que public.minute_in_window (serveur).
 */
export function isMinuteInWindow(m: number, start: number, end: number): boolean {
  if (start === end) return true;
  if (start < end) return m >= start && m < end;
  return m >= start || m < end;
}

/** Créneau de gratuité applicable à une branche, ou null (offre désactivée / incomplète). */
export function branchFreeWindow(
  branch: Branch | null | undefined,
  offerEnabled: boolean
): FreeDeliveryWindow | null {
  if (!offerEnabled || !branch || !branch.freeDeliveryEnabled) return null;
  if (branch.freeDeliveryStart === null || branch.freeDeliveryEnd === null) return null;
  return { start: branch.freeDeliveryStart, end: branch.freeDeliveryEnd };
}

/** La livraison est-elle gratuite maintenant pour cette branche ? */
export function isFreeDeliveryNow(
  window: FreeDeliveryWindow | null,
  timeZone: string,
  date: Date = new Date()
): boolean {
  if (!window) return false;
  return isMinuteInWindow(localMinutes(date, timeZone), window.start, window.end);
}

/** Frais de livraison affichés (même règle que le serveur) : 0 pendant la gratuité, sinon le tarif de la zone. */
export function zoneFee(
  zone: DeliveryZone | undefined,
  window: FreeDeliveryWindow | null,
  timeZone: string,
  date: Date = new Date()
): number {
  if (!zone) return 0;
  return isFreeDeliveryNow(window, timeZone, date) ? 0 : zone.price;
}

/** 690 → « 11:30 ». */
export function formatMinutes(m: number): string {
  const v = ((Math.round(m) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}

/** « 11:30 » → 690 ; null si le format est invalide. */
export function parseTimeInput(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/** Validation du formulaire « zone de livraison » (le serveur refait les mêmes contrôles). */
export function validateZoneInput(
  input: { name: string; description: string; price: string },
  existing: DeliveryZone[],
  editingId: string | null
): { ok: true; name: string; description: string; price: number } | { ok: false; error: string } {
  const name = input.name.trim().replace(/\s+/g, " ");
  const description = input.description.trim();
  if (!name) return { ok: false, error: "Le nom de la zone est obligatoire." };
  if (name.length > ZONE_NAME_MAX) return { ok: false, error: `Le nom ne doit pas dépasser ${ZONE_NAME_MAX} caractères.` };
  if (description.length > ZONE_DESCRIPTION_MAX) {
    return { ok: false, error: `La description ne doit pas dépasser ${ZONE_DESCRIPTION_MAX} caractères.` };
  }
  const raw = input.price.trim().replace(/\s/g, "");
  if (!/^\d+$/.test(raw)) return { ok: false, error: "Les frais de livraison doivent être un nombre entier positif (0 = gratuit)." };
  const price = Number(raw);
  if (price > ZONE_PRICE_MAX) return { ok: false, error: "Frais de livraison trop élevés." };
  const duplicate = existing.some((z) => z.id !== editingId && z.name.toLowerCase() === name.toLowerCase());
  if (duplicate) return { ok: false, error: `Une zone « ${name} » existe déjà pour cette branche.` };
  return { ok: true, name, description, price };
}
