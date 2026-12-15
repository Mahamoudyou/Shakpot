"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CalendarX2, Clock, Lock, Settings } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useI18n } from "@/lib/i18n/useI18n";
import { nextOpeningLabel, useRestaurantStatus } from "@/lib/useRestaurantStatus";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { BranchHoursList } from "@/components/shared/BranchHoursList";
import { formatLocalDate, toMinutes } from "@/lib/businessHours";

/**
 * Écran « Nous sommes fermés » (Paramètres → Entreprise) : affiché au-dessus du site public
 * hors horaires d'ouverture, un jour fermé ou pendant une fermeture exceptionnelle.
 * Le site reste visible en arrière-plan mais n'est plus utilisable (ni navigation, ni commande).
 * Il disparaît tout seul à la réouverture.
 */
export function ClosedOverlay() {
  const status = useRestaurantStatus();
  const { settings } = useSiteSettings();
  const { t, language } = useI18n();
  const { activeBranches, branchHoursEnabled } = useDelivery();
  const showBranchHours = branchHoursEnabled && activeBranches.length > 0;
  const isClosed = status !== null && !status.open;

  // Empêche le défilement de la page tant que l'écran de fermeture est affiché
  useEffect(() => {
    if (!isClosed) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isClosed]);

  if (!status || status.open) return null;

  const isExceptional = status.reason === "exceptional";
  const days = t.footer.days;

  let message: string;
  let reopening: string | null = null;
  if (status.reason === "exceptional") {
    message = t.closed.exceptional(
      formatLocalDate(status.start, language),
      formatLocalDate(status.end, language),
      status.closureReason.trim()
    );
  } else {
    message = status.reason === "dayClosed" ? t.closed.closedToday : t.closed.currentlyClosed;
    if (status.next) {
      reopening = nextOpeningLabel(t, status.next);
    }
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="closed-title"
      aria-describedby="closed-message"
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md overflow-y-auto"
    >
      <div className="w-full max-w-md my-auto rounded-3xl bg-surface text-foreground shadow-2xl border border-border p-6 sm:p-8 text-center">
        <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center">
          {isExceptional ? <CalendarX2 className="w-8 h-8" /> : <Lock className="w-8 h-8" />}
        </div>
        <h2 id="closed-title" className="text-2xl font-black tracking-tight mb-2">
          {isExceptional ? t.closed.exceptionalTitle : t.closed.title}
        </h2>
        <p id="closed-message" className="text-sm sm:text-base text-muted leading-relaxed">
          {message}
        </p>

        {reopening && (
          <p className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300 text-sm font-bold">
            <Clock className="w-4 h-4" />
            {t.closed.reopening} : {reopening}
          </p>
        )}

        {(settings.hoursEnabled || showBranchHours) && (
          <div className="mt-6 text-left">
            <p className="flex items-center justify-center gap-2 text-sm text-muted mb-3">
              <Clock className="w-4 h-4" /> {t.closed.hoursTitle}
            </p>
            {showBranchHours ? (
              <BranchHoursList tone="surface" />
            ) : (
            <ul className="space-y-1.5 text-sm max-w-xs mx-auto">
              {settings.openingHours.map((d, i) => (
                <li key={i} className="flex justify-between gap-4">
                  <span>{days[i]}</span>
                  <span className={`font-mono ${d.closed ? "text-muted" : ""}`}>
                    {d.closed
                      ? t.footer.dayClosed
                      : toMinutes(d.open) === toMinutes(d.close)
                        ? t.footer.open24
                        : `${d.open} - ${d.close}`}
                  </span>
                </li>
              ))}
            </ul>
            )}
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-border">
          <Link
            href="/admin/login"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary-600 dark:text-primary-400 hover:underline"
          >
            <Settings className="w-4 h-4" />
            {t.closed.admin}
          </Link>
        </div>
      </div>
    </div>
  );
}
