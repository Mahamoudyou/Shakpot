"use client";

import { useState } from "react";
import {
  Check,
  Crown,
  LayoutGrid,
  LayoutTemplate,
  List,
  Loader2,
  Lock,
  Moon,
  Palette,
  PencilRuler,
  RotateCcw,
  Sparkles,
  Store,
  Sun,
  Monitor,
} from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DisplayMode,
  HeaderStyle,
  LayoutTheme,
  SiteSettings,
  normalizeHexColor,
  readableTextColor,
} from "@/lib/siteSettings";
import type { SettingsSectionProps } from "./settingsSections";
import { ModernThemeEditor } from "./ModernThemeEditor";

type Appearance = Pick<SiteSettings, "displayMode" | "headerStyle" | "layoutTheme" | "primaryColor" | "secondaryColor">;

const pickAppearance = (s: SiteSettings): Appearance => ({
  displayMode: s.displayMode,
  headerStyle: s.headerStyle,
  layoutTheme: s.layoutTheme,
  primaryColor: s.primaryColor,
  secondaryColor: s.secondaryColor,
});

const sameAppearance = (a: Appearance, b: Appearance) =>
  a.displayMode === b.displayMode &&
  a.headerStyle === b.headerStyle &&
  a.layoutTheme === b.layoutTheme &&
  a.primaryColor === b.primaryColor &&
  a.secondaryColor === b.secondaryColor;

function SectionTitle({ icon: Icon, children }: { icon: typeof Sun; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-foreground">
      <Icon className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
      <span>{children}</span>
    </h2>
  );
}

/** Carte sélectionnable (bordure verte + fond vert clair quand elle est choisie, comme les références). */
function OptionCard({
  selected,
  disabled,
  onSelect,
  children,
  className = "",
}: {
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={`relative w-full text-left rounded-2xl border-2 p-4 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 disabled:cursor-not-allowed ${
        selected
          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 shadow-sm"
          : "border-border bg-surface hover:border-emerald-600/40 hover:bg-surface-hover"
      } ${disabled && !selected ? "opacity-70" : ""} ${className}`}
    >
      {selected && (
        <span className="absolute top-3 right-3 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
          <Check className="w-4 h-4" />
        </span>
      )}
      {children}
    </button>
  );
}

/** Mini-maquettes des thèmes par défaut (aperçu illustratif de la page d'accueil). */
function ThemePreview({ theme, primary, secondary }: { theme: LayoutTheme; primary: string; secondary: string }) {
  if (theme === "modern") {
    return (
      <div className="aspect-[16/10] rounded-xl overflow-hidden border border-border bg-white">
        <div className="h-[46%] relative" style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}>
          <div className="absolute left-3 top-3 space-y-1.5">
            <div className="h-2 w-16 rounded bg-white/90" />
            <div className="h-2 w-10 rounded bg-white/70" />
            <div className="h-3 w-12 rounded-full bg-white mt-2" />
          </div>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/30 border-2 border-white/60" />
        </div>
        <div className="p-2 grid grid-cols-3 gap-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-md border border-slate-200 overflow-hidden">
              <div className="h-5 bg-slate-200" />
              <div className="h-1.5 w-3/4 m-1 rounded bg-slate-300" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (theme === "minimal") {
    return (
      <div className="aspect-[16/10] rounded-xl overflow-hidden border border-border bg-white p-3">
        <div className="flex flex-col items-center gap-1 mb-2.5">
          <div className="h-2 w-20 rounded" style={{ background: primary }} />
          <div className="h-1.5 w-28 rounded bg-slate-200" />
        </div>
        <div className="space-y-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2 border-b border-slate-100 pb-1.5">
              <div className="w-5 h-5 rounded bg-slate-200 shrink-0" />
              <div className="flex-1 space-y-1">
                <div className="h-1.5 w-1/2 rounded bg-slate-300" />
                <div className="h-1 w-3/4 rounded bg-slate-200" />
              </div>
              <div className="h-1.5 w-6 rounded" style={{ background: primary }} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="aspect-[16/10] rounded-xl overflow-hidden border border-border bg-white">
      <div className="h-[24%] flex items-center justify-center" style={{ background: primary }}>
        <div className="h-2 w-20 rounded bg-white/90" />
      </div>
      <div className="p-2 grid grid-cols-3 gap-1">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="aspect-[4/3] rounded-md relative overflow-hidden"
            style={{ background: i % 2 ? "#cbd5e1" : "#e2e8f0" }}
          >
            <div className="absolute inset-x-0 bottom-0 h-1/3 bg-black/40 flex items-center px-1">
              <div className="h-1 w-2/3 rounded" style={{ background: secondary }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Champ couleur : nuancier + saisie hexadécimale (#rrggbb). */
function ColorField({
  id,
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  disabled: boolean;
  onChange: (hex: string) => void;
}) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  const [error, setError] = useState(false);
  // Couleur changée ailleurs (nuancier, base de données) : on recale le texte
  if (value !== synced) {
    setSynced(value);
    setText(value);
    setError(false);
  }

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold text-foreground mb-1.5">{label}</label>
      <div className="flex items-stretch gap-2">
        <input
          type="color"
          aria-label={`${label} : nuancier`}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-border bg-surface p-1 disabled:cursor-not-allowed"
        />
        <input
          id={id}
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          value={text}
          disabled={disabled}
          aria-invalid={error || undefined}
          aria-describedby={`${id}-help`}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            const normalized = /^#?[0-9a-fA-F]{6}$/.test(raw.trim()) ? normalizeHexColor(raw) : null;
            setError(false);
            if (normalized) onChange(normalized);
          }}
          onBlur={() => {
            const normalized = normalizeHexColor(text);
            if (normalized) {
              setText(normalized);
              if (normalized !== value) onChange(normalized);
            } else {
              setError(true);
            }
          }}
          className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl border bg-surface text-foreground text-sm font-mono uppercase focus:outline-none focus:ring-2 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed ${
            error
              ? "border-red-500 focus:ring-red-500/30"
              : "border-border focus:ring-emerald-600/40 focus:border-emerald-600"
          }`}
        />
      </div>
      <p
        id={`${id}-help`}
        className={`text-xs mt-1.5 ${error ? "text-red-600 dark:text-red-400 font-semibold" : "text-muted"}`}
      >
        {error ? "Couleur invalide : utilisez le format #RRGGBB (ex. #006113)." : hint}
      </p>
    </div>
  );
}

const DISPLAY_OPTIONS: { value: DisplayMode; title: string; description: string }[] = [
  { value: "light", title: "Mode Clair", description: "Interface lumineuse avec un contraste optimal" },
  { value: "dark", title: "Mode Sombre", description: "Interface sombre pour une meilleure visibilité nocturne" },
];

const HEADER_OPTIONS: { value: HeaderStyle; title: string; description: string; icon: typeof Sun }[] = [
  { value: "modern", title: "En-tête Moderne", description: "Design moderne avec une mise en page élégante", icon: LayoutGrid },
  { value: "classic", title: "En-tête Classique", description: "Design traditionnel avec navigation simple", icon: List },
];

const THEME_OPTIONS: { value: LayoutTheme; title: string; description: string }[] = [
  { value: "modern", title: "Modern", description: "Design moderne avec une grande image d'en-tête" },
  { value: "minimal", title: "Minimal", description: "Design épuré et minimaliste" },
  { value: "grid", title: "Grid", description: "Mise en page en grille avec images" },
];

const PREMIUM_THEMES = [
  {
    name: "PizzaTheme",
    description:
      "PizzaTheme est un thème élégant et intuitif pour les amateurs de pizza et les restaurants, offrant une expérience fluide et immersive.",
    gradient: "from-orange-500 via-red-500 to-rose-600",
    emoji: "🍕",
  },
  {
    name: "FoodTheme",
    description:
      "Un thème de restaurant élégant et moderne pour les amateurs de nourriture, offrant une expérience fluide et immersive.",
    gradient: "from-emerald-500 via-teal-500 to-cyan-600",
    emoji: "🍽️",
  },
];

export function AppearanceSection({ canEdit, onNotify }: SettingsSectionProps) {
  const { settings, isLoaded, saveAppearance } = useSiteSettings();

  // Brouillon de l'apparence ; « baseline » = dernière version connue de la base
  const [baseline, setBaseline] = useState<Appearance>(() => pickAppearance(settings));
  const [draft, setDraft] = useState<Appearance>(() => pickAppearance(settings));
  const [isSaving, setIsSaving] = useState(false);
  // V5.15 : gestionnaire du premier thème (page d'accueil), ouvert à la place des réglages
  const [isCustomizing, setIsCustomizing] = useState(false);
  const isDirty = !sameAppearance(draft, baseline);

  // Mise à jour reçue de la base (temps réel) : appliquée si aucune modification n'est en cours
  const current = pickAppearance(settings);
  if (!sameAppearance(current, baseline)) {
    setBaseline(current);
    if (!isDirty) setDraft(current);
  }

  const disabled = !canEdit || isSaving;
  const update = (patch: Partial<Appearance>) => setDraft((prev) => ({ ...prev, ...patch }));

  const handleSave = async () => {
    const primary = normalizeHexColor(draft.primaryColor);
    const secondary = normalizeHexColor(draft.secondaryColor);
    if (!primary || !secondary) {
      onNotify("Couleur invalide : utilisez le format #RRGGBB.", "error");
      return;
    }
    setIsSaving(true);
    const result = await saveAppearance({ ...settings, ...draft, primaryColor: primary, secondaryColor: secondary });
    setIsSaving(false);
    if (result.ok) {
      const saved = pickAppearance(result.saved ?? { ...settings, ...draft });
      setBaseline(saved);
      setDraft(saved);
      onNotify("Apparence enregistrée : le site est à jour.");
    } else {
      onNotify(result.error || "L'enregistrement a échoué.", "error");
    }
  };

  const onPrimary = readableTextColor(draft.primaryColor);
  const onSecondary = readableTextColor(draft.secondaryColor);

  if (isCustomizing) {
    return <ModernThemeEditor canEdit={canEdit} onNotify={onNotify} onClose={() => setIsCustomizing(false)} />;
  }

  return (
    <div className="space-y-10">
      {!canEdit && (
        <p className="text-xs text-muted bg-surface-hover p-3 rounded-xl border border-border">
          Rôle Staff : consultation uniquement. La modification de l&apos;apparence est réservée aux administrateurs.
        </p>
      )}

      {/* ==================== MODE D'AFFICHAGE ==================== */}
      <section className="space-y-5">
        <SectionTitle icon={Monitor}>Mode d&apos;affichage</SectionTitle>
        <div role="radiogroup" aria-label="Mode d'affichage" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {DISPLAY_OPTIONS.map((option) => (
            <OptionCard
              key={option.value}
              selected={draft.displayMode === option.value}
              disabled={disabled}
              onSelect={() => update({ displayMode: option.value })}
            >
              <div className="flex items-center gap-4 pr-8">
                <span
                  className={`w-12 h-12 shrink-0 rounded-xl flex items-center justify-center border shadow-sm ${
                    option.value === "light"
                      ? "bg-white border-slate-200 text-amber-500"
                      : "bg-slate-900 border-slate-700 text-slate-100"
                  }`}
                >
                  {option.value === "light" ? <Sun className="w-6 h-6" /> : <Moon className="w-6 h-6" />}
                </span>
                <span>
                  <span className="block font-bold text-foreground">{option.title}</span>
                  <span className="block text-sm text-muted">{option.description}</span>
                </span>
              </div>
            </OptionCard>
          ))}
        </div>
        <p className="text-xs text-muted">
          Mode appliqué à tous les visiteurs. Chacun garde la possibilité de basculer avec le bouton soleil / lune
          du site.
        </p>
      </section>

      {/* ==================== STYLE D'EN-TÊTE ==================== */}
      <section className="space-y-5">
        <SectionTitle icon={LayoutTemplate}>Style d&apos;en-tête</SectionTitle>
        <div role="radiogroup" aria-label="Style d'en-tête" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {HEADER_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <OptionCard
                key={option.value}
                selected={draft.headerStyle === option.value}
                disabled={disabled}
                onSelect={() => update({ headerStyle: option.value })}
              >
                <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/70 flex items-center justify-center mb-4">
                  <Icon className="w-14 h-14 text-emerald-600" strokeWidth={1.5} />
                </div>
                <span className="block font-bold text-foreground">{option.title}</span>
                <span className="block text-sm text-muted">{option.description}</span>
              </OptionCard>
            );
          })}
        </div>
      </section>

      {/* ==================== THÈME PAR DÉFAUT ==================== */}
      <section className="space-y-5">
        <SectionTitle icon={LayoutGrid}>Thème par défaut</SectionTitle>
        <div role="radiogroup" aria-label="Thème par défaut" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {THEME_OPTIONS.map((option) => (
            <div key={option.value} className="flex flex-col gap-2">
              <OptionCard
                selected={draft.layoutTheme === option.value}
                disabled={disabled}
                onSelect={() => update({ layoutTheme: option.value })}
                className="p-3"
              >
                <ThemePreview theme={option.value} primary={draft.primaryColor} secondary={draft.secondaryColor} />
                <span className="block font-bold text-foreground mt-3">{option.title}</span>
                <span className="block text-sm text-muted">{option.description}</span>
              </OptionCard>
              {/* Premier thème : contenu de la page d'accueil entièrement modifiable */}
              {option.value === "modern" && (
                <button
                  type="button"
                  onClick={() => setIsCustomizing(true)}
                  className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 min-h-11 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <PencilRuler className="w-4 h-4" /> Personnaliser la page d&apos;accueil
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ==================== THÈME PREMIUM (décoratif, non cliquable) ==================== */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <SectionTitle icon={Store}>Thème Premium</SectionTitle>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 text-xs font-bold shadow-sm">
            <Crown className="w-3.5 h-3.5" /> Premium
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-disabled="true">
          {PREMIUM_THEMES.map((theme) => (
            <div
              key={theme.name}
              className="relative rounded-2xl border-2 border-dashed border-amber-400/60 bg-surface p-3 select-none cursor-default"
              title="Thème premium : bientôt disponible"
            >
              <div className={`relative aspect-[16/9] rounded-xl overflow-hidden bg-gradient-to-br ${theme.gradient}`}>
                <span className="absolute inset-0 flex items-center justify-center text-6xl opacity-90" aria-hidden="true">
                  {theme.emoji}
                </span>
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/55 text-white text-[11px] font-bold backdrop-blur-sm">
                  <Crown className="w-3.5 h-3.5 text-amber-300" /> Premium
                </span>
                <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/85 text-slate-800 text-[11px] font-bold">
                  <Lock className="w-3 h-3" /> Bientôt disponible
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 mt-3">
                <div className="min-w-0">
                  <p className="font-bold text-foreground">{theme.name}</p>
                  <p className="text-sm text-muted">{theme.description}</p>
                </div>
                <span
                  aria-hidden="true"
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-fuchsia-500 to-indigo-500 text-white text-xs font-bold opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" /> customize
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ==================== PALETTE DE COULEURS ==================== */}
      <section className="space-y-5">
        <SectionTitle icon={Palette}>Palette de couleurs</SectionTitle>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ColorField
            id="appearance-primary"
            label="Couleur Primaire"
            hint="Couleur principale pour les boutons et les liens"
            value={draft.primaryColor}
            disabled={disabled}
            onChange={(hex) => update({ primaryColor: hex })}
          />
          <ColorField
            id="appearance-secondary"
            label="Couleur Secondaire"
            hint="Couleur secondaire pour les arrière-plans et les bordures"
            value={draft.secondaryColor}
            disabled={disabled}
            onChange={(hex) => update({ secondaryColor: hex })}
          />
        </div>

        {canEdit && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-border bg-surface-hover/60 p-4">
            <p className="text-xs text-muted sm:mr-auto">
              Palette d&apos;origine du site : primaire <span className="font-mono">{DEFAULT_PRIMARY_COLOR}</span>, secondaire{" "}
              <span className="font-mono">{DEFAULT_SECONDARY_COLOR}</span> (nuances exactes d&apos;origine).
            </p>
            <button
              type="button"
              disabled={
                disabled ||
                (normalizeHexColor(draft.primaryColor) === DEFAULT_PRIMARY_COLOR &&
                  normalizeHexColor(draft.secondaryColor) === DEFAULT_SECONDARY_COLOR)
              }
              onClick={() => update({ primaryColor: DEFAULT_PRIMARY_COLOR, secondaryColor: DEFAULT_SECONDARY_COLOR })}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-surface hover:bg-surface-hover text-foreground text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" /> Restaurer les couleurs d&apos;origine
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
          <p className="text-sm font-bold text-foreground">Aperçu de la couleur</p>
          <div
            className="w-full py-3 rounded-xl text-center text-sm font-bold shadow-sm"
            style={{ backgroundColor: draft.primaryColor, color: onPrimary }}
          >
            Primaire
          </div>
          <div
            className="w-full py-3 rounded-xl text-center text-sm font-bold shadow-sm"
            style={{ backgroundColor: draft.secondaryColor, color: onSecondary }}
          >
            Secondaire
          </div>
        </div>
      </section>

      {/* ==================== ENREGISTREMENT ==================== */}
      {canEdit && (
        <div className="pt-6 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
          {isDirty && !isSaving && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold sm:mr-auto">
              Modifications non enregistrées
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!isDirty || isSaving || !isLoaded}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-500 hover:from-emerald-700 hover:to-indigo-600 text-white text-sm font-bold shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isSaving ? "Enregistrement..." : "Enregistrer les modifications"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
