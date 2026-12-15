"use client";

import { useState } from "react";
import { CalendarClock, Store } from "lucide-react";
import type { Branch } from "@/lib/delivery";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { getDictionary } from "@/lib/i18n";
import { isValidTime, toMinutes } from "@/lib/businessHours";
import { ALL_DAYS, ProductSchedule, ProductWindow, getWindowOpening } from "@/lib/productSchedule";
import { nextOpeningLabel, useClock } from "@/lib/useRestaurantStatus";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const checkboxClass = "w-4 h-4 accent-emerald-600 cursor-pointer shrink-0";
const timeClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";

/** Jours + heure de début + heure de fin d'un créneau. */
function WindowFields({
  id,
  value,
  onChange,
}: {
  id: string;
  value: ProductWindow;
  onChange: (next: ProductWindow) => void;
}) {
  const { settings } = useSiteSettings();
  const now = useClock();
  const complete = value.days.length > 0 && isValidTime(value.start) && isValidTime(value.end);
  const opening = complete && now ? getWindowOpening(value, settings.timezone, now) : null;

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="text-xs font-semibold text-foreground mb-2">Jours de disponibilité *</legend>
        <label className="inline-flex items-center gap-2.5 min-h-9 text-sm font-bold text-foreground cursor-pointer">
          <input
            type="checkbox"
            className={checkboxClass}
            checked={value.days.length === 7}
            onChange={(e) => onChange({ ...value, days: e.target.checked ? ALL_DAYS : [] })}
          />
          Tous les jours
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 pt-2 mt-1 border-t border-border">
          {DAYS.map((name, d) => (
            <label key={name} className="inline-flex items-center gap-2.5 min-h-9 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                className={checkboxClass}
                checked={value.days.includes(d)}
                onChange={(e) =>
                  onChange({ ...value, days: ALL_DAYS.filter((x) => (x === d ? e.target.checked : value.days.includes(x))) })
                }
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-start`} className="text-xs font-semibold text-foreground block mb-1.5">
            Disponible à partir de *
          </label>
          <input
            id={`${id}-start`}
            type="time"
            className={timeClass}
            value={value.start}
            onChange={(e) => onChange({ ...value, start: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-end`} className="text-xs font-semibold text-foreground block mb-1.5">
            Disponible jusqu&apos;à *
          </label>
          <input
            id={`${id}-end`}
            type="time"
            className={timeClass}
            value={value.end}
            onChange={(e) => onChange({ ...value, end: e.target.value })}
          />
        </div>
      </div>

      {complete && value.start === value.end && (
        <p className="text-[11px] text-muted">Même heure de début et de fin : disponible toute la journée, les jours cochés.</p>
      )}
      {complete && toMinutes(value.end) < toMinutes(value.start) && value.end !== "00:00" && (
        <p className="text-[11px] text-muted">Ce créneau passe minuit : il se termine à {value.end} le lendemain.</p>
      )}
      {opening && (
        <p className={`text-xs font-semibold ${opening.open ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
          {opening.open
            ? "Avec ces horaires, le produit est actuellement dans son créneau."
            : `Avec ces horaires, le produit est actuellement hors créneau${
                opening.next ? ` (prochain : ${nextOpeningLabel(getDictionary("fr"), opening.next)})` : ""
              }.`}
        </p>
      )}
    </div>
  );
}

/**
 * Fiche produit → Inventaire → Disponibilité programmée (V5.16). Indépendante de la rupture de stock.
 * `branches` : branches où le produit est proposé.
 */
export function ProductScheduleEditor({
  value,
  branches,
  onChange,
}: {
  value: ProductSchedule;
  branches: Branch[];
  onChange: (next: ProductSchedule) => void;
}) {
  const { settings } = useSiteSettings();
  const [perBranch, setPerBranch] = useState(() => Object.keys(value.branches).length > 0);
  const { enabled, branches: own, ...common } = value;

  const setOwn = (branchId: string, next: ProductWindow | null) => {
    const copy = { ...own };
    if (next) copy[branchId] = next;
    else delete copy[branchId];
    onChange({ ...value, branches: copy });
  };

  return (
    <div className="p-4 rounded-2xl bg-surface border border-border space-y-4">
      <div>
        <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
          <CalendarClock className="w-4 h-4 text-emerald-600" /> Disponibilité programmée
        </h4>
        <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
          Le produit devient commandable puis indisponible tout seul, aux jours et heures choisis. Il reste visible sur le
          site. La rupture de stock et la fermeture d&apos;une branche restent prioritaires.
        </p>
      </div>

      <label className="flex items-center gap-2.5 text-sm font-semibold text-foreground cursor-pointer">
        <input
          type="checkbox"
          className={checkboxClass}
          checked={enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
        Activer la disponibilité programmée
      </label>

      {enabled && (
        <div className="space-y-4 pt-3 border-t border-border">
          <WindowFields id="product-schedule" value={common} onChange={(w) => onChange({ ...value, ...w })} />
          <p className="text-[11px] text-muted">
            Heures du restaurant : {settings.timezone} (Paramètres → Entreprise → Fuseau horaire). « 00:00 » en fin = minuit.
          </p>

          {branches.length > 1 && (
            <div className="space-y-3 pt-3 border-t border-border">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  className={checkboxClass}
                  checked={perBranch}
                  onChange={(e) => {
                    setPerBranch(e.target.checked);
                    if (!e.target.checked) onChange({ ...value, branches: {} });
                  }}
                />
                Horaires différents dans certaines branches
              </label>
              {perBranch &&
                branches.map((b) => {
                  const window = own[b.id];
                  return (
                    <div key={b.id} className="rounded-xl border border-border bg-surface-hover/40 p-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
                          <Store className="w-4 h-4 text-muted" /> {b.name}
                        </p>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer min-h-9">
                          <input
                            type="checkbox"
                            className={checkboxClass}
                            aria-label={`Horaires propres à ${b.name}`}
                            checked={Boolean(window)}
                            onChange={(e) => setOwn(b.id, e.target.checked ? { ...common } : null)}
                          />
                          Horaires propres
                        </label>
                      </div>
                      {window ? (
                        <WindowFields id={`product-schedule-${b.id}`} value={window} onChange={(w) => setOwn(b.id, w)} />
                      ) : (
                        <p className="text-[11px] text-muted">Suit les horaires communs ci-dessus.</p>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
