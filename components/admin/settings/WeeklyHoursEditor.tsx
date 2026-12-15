"use client";

import type { DaySchedule, WeeklySchedule } from "@/lib/businessHours";

const timeClass =
  "px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed w-32";
const checkboxClass = "w-4 h-4 rounded accent-emerald-700 cursor-pointer disabled:cursor-not-allowed";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

/** Horaires des 7 jours (ouverture, fermeture ou jour fermé) : horaires généraux et horaires d'une branche. */
export function WeeklyHoursEditor({
  hours,
  disabled,
  labelPrefix = "",
  onChange,
}: {
  hours: WeeklySchedule;
  disabled: boolean;
  /** Ajouté aux libellés lus par les lecteurs d'écran (ex. « EINGUELLA, »). */
  labelPrefix?: string;
  onChange: (next: WeeklySchedule) => void;
}) {
  const updateDay = (index: number, patch: Partial<DaySchedule>) =>
    onChange(hours.map((d, i) => (i === index ? { ...d, ...patch } : d)));

  return (
    <div className="space-y-3">
      {hours.map((d, i) => (
        <div key={DAYS[i]} className="flex flex-wrap items-center gap-x-4 gap-y-2 min-h-11">
          <span className="w-24 text-sm text-foreground">{DAYS[i]}</span>
          <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer w-24">
            <input
              type="checkbox"
              aria-label={`${labelPrefix}${DAYS[i]} : fermé`}
              className={checkboxClass}
              checked={d.closed}
              disabled={disabled}
              onChange={(e) => updateDay(i, { closed: e.target.checked })}
            />
            Fermé
          </label>
          {!d.closed && (
            <div className="flex items-center gap-2">
              <input
                type="time"
                aria-label={`${labelPrefix}${DAYS[i]} : ouverture`}
                className={timeClass}
                value={d.open}
                disabled={disabled}
                onChange={(e) => e.target.value && updateDay(i, { open: e.target.value })}
              />
              <span className="text-sm text-muted">à</span>
              <input
                type="time"
                aria-label={`${labelPrefix}${DAYS[i]} : fermeture`}
                className={timeClass}
                value={d.close}
                disabled={disabled}
                onChange={(e) => e.target.value && updateDay(i, { close: e.target.value })}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
