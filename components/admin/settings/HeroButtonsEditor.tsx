"use client";

import { ChevronDown, ChevronUp, MousePointerClick, Plus, RotateCcw, X } from "lucide-react";
import { generateUUID } from "@/lib/uuid";
import { HERO_BUTTONS_MAX, HERO_BUTTON_LABEL_MAX, HOME_LINK_MAX, HeroButton } from "@/lib/homeContent";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const errorInput = "border-red-500 focus:border-red-500 focus:ring-red-500/30";
const smallLabel = "block text-xs font-semibold text-muted mb-1";
const iconButton =
  "p-2 rounded-lg text-emerald-800 dark:text-emerald-500 hover:bg-surface-hover transition-colors disabled:opacity-30 disabled:cursor-not-allowed";

/** Destinations du site proposées directement ; « Autre lien » = adresse libre. */
const DESTINATIONS = [
  { url: "#menu", label: "Le menu" },
  { url: "#livraison", label: "La section Livraison" },
  { url: "#panier", label: "Le panier (bas de page)" },
];

/** Boutons du Hero : texte, destination, ordre (3 maximum). */
export function HeroButtonsEditor({
  buttons,
  isCustom,
  errors,
  disabled,
  onChange,
}: {
  buttons: HeroButton[];
  /** false = bouton d'origine du site (jamais modifié). */
  isCustom: boolean;
  errors: Record<string, string>;
  disabled: boolean;
  /** null = revenir au bouton d'origine. */
  onChange: (next: HeroButton[] | null) => void;
}) {
  const update = (id: string, patch: Partial<HeroButton>) =>
    onChange(buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const move = (index: number, delta: number) => {
    const next = [...buttons];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-foreground">
          <MousePointerClick className="w-4 h-4 text-muted" /> Boutons
        </p>
        {isCustom && (
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Remettre le bouton d&apos;origine
          </button>
        )}
      </div>
      {buttons.length === 0 && <p className="text-xs text-muted">Aucun bouton n&apos;est affiché dans le Hero.</p>}
      {buttons.map((b, i) => {
        const preset = DESTINATIONS.some((d) => d.url === b.url);
        return (
          <div key={b.id} className="rounded-2xl border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-foreground">
                Bouton {i + 1} <span className="text-xs font-medium text-muted">{i === 0 ? "(principal)" : "(secondaire)"}</span>
              </p>
              <div className="flex items-center">
                <button type="button" className={iconButton} disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label={`Monter le bouton ${i + 1}`}>
                  <ChevronUp className="w-5 h-5" />
                </button>
                <button type="button" className={iconButton} disabled={disabled || i === buttons.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre le bouton ${i + 1}`}>
                  <ChevronDown className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  className={`${iconButton} hover:text-rose-600`}
                  disabled={disabled}
                  onClick={() => onChange(buttons.filter((x) => x.id !== b.id))}
                  aria-label={`Supprimer le bouton ${i + 1}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={smallLabel} htmlFor={`${b.id}-label`}>Texte du bouton *</label>
                <input
                  id={`${b.id}-label`}
                  type="text"
                  maxLength={HERO_BUTTON_LABEL_MAX}
                  placeholder="Ex : Commander maintenant"
                  className={`${inputClass} ${errors[`${b.id}-label`] ? errorInput : ""}`}
                  value={b.label}
                  disabled={disabled}
                  onChange={(e) => update(b.id, { label: e.target.value })}
                />
                {errors[`${b.id}-label`] && <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors[`${b.id}-label`]}</p>}
              </div>
              <div>
                <label className={smallLabel} htmlFor={`${b.id}-dest`}>Destination</label>
                <select
                  id={`${b.id}-dest`}
                  className={inputClass}
                  value={preset ? b.url : "custom"}
                  disabled={disabled}
                  onChange={(e) => update(b.id, { url: e.target.value === "custom" ? "" : e.target.value })}
                >
                  {DESTINATIONS.map((d) => (
                    <option key={d.url} value={d.url}>{d.label}</option>
                  ))}
                  <option value="custom">Autre lien…</option>
                </select>
                {!preset && (
                  <input
                    type="text"
                    inputMode="url"
                    aria-label={`Adresse du bouton ${i + 1}`}
                    maxLength={HOME_LINK_MAX}
                    placeholder="https://…"
                    className={`${inputClass} mt-2 ${errors[`${b.id}-url`] ? errorInput : ""}`}
                    value={b.url}
                    disabled={disabled}
                    onChange={(e) => update(b.id, { url: e.target.value })}
                  />
                )}
                {errors[`${b.id}-url`] && <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors[`${b.id}-url`]}</p>}
              </div>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => onChange([...buttons, { id: generateUUID(), label: "", url: "#menu", translations: {} }])}
        disabled={disabled || buttons.length >= HERO_BUTTONS_MAX}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-700/40 text-emerald-800 dark:text-emerald-400 text-sm font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Plus className="w-4 h-4" /> Ajouter un bouton
      </button>
    </div>
  );
}
