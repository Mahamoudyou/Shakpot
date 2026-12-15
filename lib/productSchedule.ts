// ==============================================================================
// DISPONIBILITÉ PROGRAMMÉE DES PRODUITS (Administration → Produits → Menu → Inventaire, V5.16)
// Colonne products.availability_schedule (JSONB). Indépendante de la rupture de stock (is_available)
// et des horaires d'ouverture des branches, qui restent prioritaires.
// Même moteur que les horaires d'ouverture (lib/businessHours.ts) ; même règle côté serveur :
// public.product_is_scheduled, appelée par create_order_with_items.
// ==============================================================================

import type { Json } from "@/types/database.types";
import type { Dictionary } from "@/lib/i18n";
import { BranchOpening, WeeklySchedule, getBranchOpening, isValidTime } from "@/lib/businessHours";

/** Créneau : jours (0 = lundi … 6 = dimanche), début et fin « HH:MM ». Fin < début = passe minuit. */
export interface ProductWindow {
  days: number[];
  start: string;
  end: string;
}

export interface ProductSchedule extends ProductWindow {
  /** false = fonction désactivée (réglages conservés) : le produit n'a aucun horaire. */
  enabled: boolean;
  /** Horaires propres à certaines branches (slug → créneau) ; les autres suivent le créneau commun. */
  branches: Record<string, ProductWindow>;
}

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function parseWindow(raw: unknown): ProductWindow | null {
  if (!isObject(raw) || !Array.isArray(raw.days)) return null;
  const { days: rawDays, start, end } = raw;
  const days = ALL_DAYS.filter((d) => (rawDays as unknown[]).includes(d));
  if (days.length === 0 || typeof start !== "string" || typeof end !== "string") return null;
  return isValidTime(start) && isValidTime(end) ? { days, start, end } : null;
}

/** Lecture de la colonne (null = aucune disponibilité programmée). */
export function parseProductSchedule(raw: unknown): ProductSchedule | null {
  const common = parseWindow(raw);
  if (!common || !isObject(raw)) return null;
  const branches: Record<string, ProductWindow> = {};
  if (isObject(raw.branches)) {
    for (const [slug, value] of Object.entries(raw.branches)) {
      const own = parseWindow(value);
      if (own) branches[slug] = own;
    }
  }
  return { ...common, enabled: raw.enabled === true, branches };
}

export const productScheduleToPayload = (s: ProductSchedule): Json => ({
  enabled: s.enabled,
  days: s.days,
  start: s.start,
  end: s.end,
  branches: Object.fromEntries(
    Object.entries(s.branches).map(([slug, w]) => [slug, { days: w.days, start: w.start, end: w.end }])
  ),
});

/** Créneau appliqué dans une branche (null = aucun horaire : produit toujours proposé). */
export function productWindow(
  schedule: ProductSchedule | null | undefined,
  branchId: string | null | undefined
): ProductWindow | null {
  if (!schedule?.enabled) return null;
  return (branchId ? schedule.branches[branchId] : undefined) ?? schedule;
}

const toWeek = (w: ProductWindow): WeeklySchedule =>
  ALL_DAYS.map((d) => ({ closed: !w.days.includes(d), open: w.start, close: w.end }));

/** Le produit est-il dans son créneau à l'instant `date` (fuseau du restaurant) ? Sinon, prochain créneau. */
export function getWindowOpening(window: ProductWindow | null, timezone: string, date: Date): BranchOpening {
  return window ? getBranchOpening(toWeek(window), timezone, date) : { open: true };
}

/** « Lundi – Vendredi », « Samedi, Dimanche » ; vide si tous les jours. */
export function formatDays(days: number[], names: readonly string[]): string {
  if (days.length >= 7) return "";
  const groups: number[][] = [];
  for (const d of ALL_DAYS.filter((x) => days.includes(x))) {
    const last = groups[groups.length - 1];
    if (last && last[last.length - 1] === d - 1) last.push(d);
    else groups.push([d]);
  }
  return groups
    .map((g) => (g.length > 2 ? `${names[g[0]]} – ${names[g[g.length - 1]]}` : g.map((d) => names[d]).join(", ")))
    .join(", ");
}

/** « Disponible de 10h à 15h (Lundi – Vendredi) » dans la langue demandée. */
export function windowLabel(w: ProductWindow, t: Dictionary): string {
  const hours =
    w.start === w.end
      ? t.product.scheduleAllDay
      : t.product.scheduleHours(t.product.scheduleTime(w.start), t.product.scheduleTime(w.end));
  const days = formatDays(w.days, t.footer.days);
  return days ? `${hours} (${days})` : hours;
}

/** Contrôle du formulaire : message d'erreur, ou null si tout est correct (le serveur refait le contrôle). */
export function scheduleError(s: ProductSchedule, branchName: (id: string) => string): string | null {
  if (!s.enabled) return null;
  const check = (w: ProductWindow, where: string) =>
    w.days.length === 0
      ? `Disponibilité programmée${where} : choisissez au moins un jour.`
      : !isValidTime(w.start) || !isValidTime(w.end)
        ? `Disponibilité programmée${where} : indiquez une heure de début et une heure de fin.`
        : null;
  return (
    check(s, "") ??
    Object.entries(s.branches)
      .map(([id, w]) => check(w, ` (${branchName(id)})`))
      .find((e) => e !== null) ??
    null
  );
}
