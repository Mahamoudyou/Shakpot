// ==============================================================================
// HORAIRES D'OUVERTURE, FERMETURE EXCEPTIONNELLE ET FUSEAU HORAIRE (Paramètres → Entreprise)
// Logique pure (sans navigateur) partagée par le site, l'administration et les tests.
// La même règle est appliquée côté serveur par public.schedule_is_open, public.restaurant_closed_reason
// et public.branch_is_open (supabase.sql).
// ==============================================================================

import { dateLocaleFor } from "@/lib/currency";

/** Horaires d'un jour ; « 00:00 » en fermeture = minuit. Fermeture < ouverture = passe minuit. */
export interface DaySchedule {
  closed: boolean;
  open: string;
  close: string;
}

/** 7 jours, du lundi (index 0) au dimanche (index 6). */
export type WeeklySchedule = DaySchedule[];

export interface ClosureSettings {
  closureEnabled: boolean;
  /** « AAAA-MM-JJ » (date locale du restaurant), vide si non renseignée. */
  closureStart: string;
  closureEnd: string;
  closureReason: string;
}

export interface ScheduleSettings extends ClosureSettings {
  timezone: string;
  hoursEnabled: boolean;
  openingHours: WeeklySchedule;
}

/** Prochaine ouverture : jour (0 = lundi), heure « HH:MM » et nombre de jours à attendre. */
export interface NextOpening {
  day: number;
  time: string;
  inDays: number;
}

/** État d'une branche qui a ses propres horaires (next null = horaires non configurés ou toujours fermée). */
export type BranchOpening = { open: true } | { open: false; next: NextOpening | null };

export type RestaurantStatus =
  | { open: true }
  | { open: false; reason: "exceptional"; start: string; end: string; closureReason: string }
  | {
      open: false;
      reason: "dayClosed" | "outsideHours";
      next: NextOpening | null;
    };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_OPENING_HOURS: WeeklySchedule = Array.from({ length: 7 }, () => ({
  closed: false,
  open: "10:00",
  close: "00:00",
}));

export function isValidTime(value: string): boolean {
  return TIME.test(value);
}

export function isValidDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Lit les horaires enregistrés (JSON) ; toute valeur invalide est remplacée par la valeur par défaut. */
export function parseOpeningHours(raw: unknown): WeeklySchedule {
  return DEFAULT_OPENING_HOURS.map((fallback, i) => {
    const day = Array.isArray(raw) ? raw[i] : null;
    if (!day || typeof day !== "object") return { ...fallback };
    const d = day as Record<string, unknown>;
    return {
      closed: d.closed === true,
      open: typeof d.open === "string" && isValidTime(d.open) ? d.open : fallback.open,
      close: typeof d.close === "string" && isValidTime(d.close) ? d.close : fallback.close,
    };
  });
}

/**
 * Horaires propres à une branche (V5.15). null = non configurés (ou illisibles) : la branche est alors
 * considérée comme FERMÉE quand l'option « horaires par branche » est active, jamais ouverte par défaut.
 */
export function parseBranchHours(raw: unknown): WeeklySchedule | null {
  if (!Array.isArray(raw) || raw.length !== 7) return null;
  const valid = raw.every(
    (d) =>
      !!d &&
      typeof d === "object" &&
      typeof (d as DaySchedule).open === "string" &&
      isValidTime((d as DaySchedule).open) &&
      typeof (d as DaySchedule).close === "string" &&
      isValidTime((d as DaySchedule).close)
  );
  return valid ? parseOpeningHours(raw) : null;
}

/** Date, jour de la semaine (0 = lundi) et minute courante dans le fuseau du restaurant. */
export function zonedNow(date: Date, timezone: string): { date: string; weekday: number; minutes: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
  } catch {
    return zonedNow(date, "UTC");
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: weekday < 0 ? 0 : weekday,
    minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")),
  };
}

/** Le restaurant est-il ouvert le jour `weekday` à la minute `minutes` (débordement de la veille compris) ? */
export function isOpenAt(schedule: WeeklySchedule, weekday: number, minutes: number): boolean {
  const today = schedule[weekday];
  if (today && !today.closed) {
    const o = toMinutes(today.open);
    const c = toMinutes(today.close);
    if (o === c) return true; // ouvert 24 h/24 ce jour-là
    if (c > o ? minutes >= o && minutes < c : minutes >= o) return true;
  }
  const yesterday = schedule[(weekday + 6) % 7];
  if (yesterday && !yesterday.closed) {
    const o = toMinutes(yesterday.open);
    const c = toMinutes(yesterday.close);
    // Horaires de la veille qui passent minuit (ex. 18:00 → 02:00)
    if (c < o && c > 0 && minutes < c) return true;
  }
  return false;
}

/** Prochaine heure d'ouverture à partir de maintenant (dans les 7 jours). */
export function nextOpening(
  schedule: WeeklySchedule,
  weekday: number,
  minutes: number
): NextOpening | null {
  for (let k = 0; k <= 7; k++) {
    const day = (weekday + k) % 7;
    const s = schedule[day];
    if (!s || s.closed) continue;
    if (k === 0 && toMinutes(s.open) <= minutes) continue;
    return { day, time: s.open, inDays: k };
  }
  return null;
}

/** La fermeture exceptionnelle s'applique-t-elle à cette date locale (bornes incluses) ? */
export function isInClosure(settings: ClosureSettings, localDate: string): boolean {
  return (
    settings.closureEnabled &&
    isValidDate(settings.closureStart) &&
    isValidDate(settings.closureEnd) &&
    settings.closureStart <= localDate &&
    localDate <= settings.closureEnd
  );
}

/** État d'une branche selon ses propres horaires (fermeture exceptionnelle non comprise). */
export function getBranchOpening(schedule: WeeklySchedule | null, timezone: string, date: Date = new Date()): BranchOpening {
  if (!schedule) return { open: false, next: null };
  const now = zonedNow(date, timezone);
  if (isOpenAt(schedule, now.weekday, now.minutes)) return { open: true };
  return { open: false, next: nextOpening(schedule, now.weekday, now.minutes) };
}

/**
 * État du restaurant à l'instant `date`, selon son fuseau horaire.
 * branchSchedules : horaires des branches actives quand l'option « horaires par branche » est active
 * (null = option désactivée, horaires généraux). Une seule branche ouverte suffit pour être ouvert.
 */
export function getRestaurantStatus(
  settings: ScheduleSettings,
  date: Date = new Date(),
  branchSchedules: (WeeklySchedule | null)[] | null = null
): RestaurantStatus {
  const now = zonedNow(date, settings.timezone);
  if (isInClosure(settings, now.date)) {
    return {
      open: false,
      reason: "exceptional",
      start: settings.closureStart,
      end: settings.closureEnd,
      closureReason: settings.closureReason,
    };
  }
  if (branchSchedules && branchSchedules.length > 0) {
    const openings = branchSchedules.map((s) => getBranchOpening(s, settings.timezone, date));
    if (openings.some((o) => o.open)) return { open: true };
    // Première réouverture parmi toutes les branches
    const next = openings
      .map((o) => (o.open ? null : o.next))
      .filter((n): n is NextOpening => n !== null)
      .sort((a, b) => a.inDays - b.inDays || a.time.localeCompare(b.time))[0];
    const closedToday = branchSchedules.every((s) => !s || s[now.weekday].closed);
    return { open: false, reason: closedToday ? "dayClosed" : "outsideHours", next: next ?? null };
  }
  if (!settings.hoursEnabled) return { open: true };
  if (isOpenAt(settings.openingHours, now.weekday, now.minutes)) return { open: true };
  return {
    open: false,
    reason: settings.openingHours[now.weekday]?.closed ? "dayClosed" : "outsideHours",
    next: nextOpening(settings.openingHours, now.weekday, now.minutes),
  };
}

/** « 2026-04-05 » → « 5 avril 2026 » / « April 5, 2026 ». */
export function formatLocalDate(value: string, language: string): string {
  if (!isValidDate(value)) return value;
  // Calendrier grégorien imposé (l'amharique utiliserait sinon le calendrier éthiopien)
  return new Intl.DateTimeFormat(`${dateLocaleFor(language)}-u-ca-gregory`, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
