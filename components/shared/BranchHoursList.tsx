"use client";

import { ChevronDown } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { useI18n } from "@/lib/i18n/useI18n";
import { nextOpeningLabel, useBranchOpening, useRestaurantStatus } from "@/lib/useRestaurantStatus";
import { toMinutes, zonedNow, type DaySchedule } from "@/lib/businessHours";

/**
 * Horaires de chaque branche active (Paramètres → Entreprise → Horaires par branche, V5.15) :
 * une ligne dépliable par branche, avec son état actuel. Utilisé par le pied de page et l'écran de fermeture.
 */
export function BranchHoursList({ tone }: { tone: "dark" | "surface" }) {
  const { settings } = useSiteSettings();
  const { activeBranches } = useDelivery();
  const { t } = useI18n();
  const branchOpening = useBranchOpening();
  // Fermeture exceptionnelle : toutes les branches sont fermées, quels que soient leurs horaires
  const status = useRestaurantStatus();
  const exceptional = status !== null && !status.open && status.reason === "exceptional";
  const todayIndex = status ? zonedNow(new Date(), settings.timezone).weekday : -1;

  const dayText = (d: DaySchedule) =>
    d.closed
      ? t.footer.dayClosed
      : toMinutes(d.open) === toMinutes(d.close)
        ? t.footer.open24
        : `${d.open} - ${d.close}`;

  const dark = tone === "dark";
  return (
    <div className="space-y-2 text-sm">
      {activeBranches.map((branch) => {
        const opening = branchOpening(branch.id);
        const isOpen = opening.open && !exceptional;
        const schedule = branch.openingHours;
        const detail =
          isOpen && schedule && todayIndex >= 0
            ? dayText(schedule[todayIndex])
            : !opening.open && opening.next && !exceptional
              ? t.closed.opensShort(nextOpeningLabel(t, opening.next))
              : "";
        const header = (
          <>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${isOpen ? "bg-emerald-500" : "bg-rose-500"}`}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className={`block font-semibold break-words ${dark ? "text-white" : "text-foreground"}`}>{branch.name}</span>
              <span className={`block text-xs ${dark ? "text-neutral-400" : "text-muted"}`}>
                {isOpen ? t.footer.openNow : t.product.branchClosedShort}
                {detail && ` · ${detail}`}
              </span>
            </span>
          </>
        );
        const box = `rounded-xl border ${dark ? "border-neutral-800/80 bg-neutral-950/40" : "border-border bg-surface-hover/40"}`;
        if (!schedule) {
          return (
            <div key={branch.id} className={`${box} flex items-center gap-3 px-3.5 py-2.5 text-left`}>
              {header}
            </div>
          );
        }
        return (
          <details key={branch.id} className={`${box} group`}>
            <summary className="flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] cursor-pointer list-none text-left [&::-webkit-details-marker]:hidden">
              {header}
              <ChevronDown className={`w-4 h-4 shrink-0 transition-transform group-open:rotate-180 ${dark ? "text-neutral-400" : "text-muted"}`} />
            </summary>
            <ul className={`px-3.5 pb-3 pt-1 space-y-1.5 text-xs sm:text-sm ${dark ? "text-neutral-300" : "text-foreground"}`}>
              {schedule.map((d, i) => (
                <li
                  key={i}
                  className={`flex justify-between gap-4 ${
                    i === todayIndex ? `font-semibold ${dark ? "text-primary-400" : "text-primary-600 dark:text-primary-400"}` : ""
                  }`}
                >
                  <span>{t.footer.days[i]}</span>
                  <span className="font-mono">{dayText(d)}</span>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
