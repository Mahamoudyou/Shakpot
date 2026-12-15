"use client";

import { useState } from "react";
import { Check, Languages } from "lucide-react";
import { LANGUAGE_OPTIONS, SiteLanguage, SiteSettings, clientLanguages } from "@/lib/siteSettings";
import { Translations, translationLanguages, withTranslation } from "@/lib/translations";

const fieldClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";

const languageLabel = (code: SiteLanguage) => LANGUAGE_OPTIONS.find((l) => l.value === code)?.frLabel ?? code;

type LanguageSettings = Pick<SiteSettings, "language" | "languageScopes">;

/**
 * Choix de la langue à saisir. value null = textes d'origine (langue par défaut du restaurant).
 * Les langues non proposées aux clients restent modifiables mais sont signalées.
 */
export function ContentLanguageTabs({
  settings,
  languages,
  value,
  translated,
  onChange,
}: {
  settings: LanguageSettings;
  languages: SiteLanguage[];
  value: SiteLanguage | null;
  /** Langues ayant déjà au moins une traduction. */
  translated: SiteLanguage[];
  onChange: (language: SiteLanguage | null) => void;
}) {
  const active = clientLanguages(settings);
  const tab = (code: SiteLanguage | null, label: string, note?: string) => (
    <button
      key={code ?? "original"}
      type="button"
      aria-pressed={value === code}
      onClick={() => onChange(code)}
      className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-10 rounded-xl border text-xs sm:text-sm font-bold transition-colors ${
        value === code
          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-600/20"
          : "border-border text-foreground hover:bg-surface-hover"
      }`}
    >
      {code && translated.includes(code) && <Check className="w-3.5 h-3.5 text-emerald-600" aria-label="traduit" />}
      <span>{label}</span>
      {note && <span className="text-[11px] font-medium text-muted">{note}</span>}
    </button>
  );
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Languages className="w-4 h-4 text-muted" /> Langue des textes
      </p>
      <div className="flex flex-wrap gap-2">
        {tab(null, languageLabel(settings.language as SiteLanguage), "texte d'origine")}
        {languages.map((code) => tab(code, languageLabel(code), active.includes(code) ? undefined : "non activée"))}
      </div>
      {value && (
        <p className="text-xs text-muted">
          Traduction en {languageLabel(value).toLowerCase()}. Un champ laissé vide affiche le texte indiqué en gris.
          {!active.includes(value) &&
            " Cette langue n'est pas encore proposée aux visiteurs : activez-la dans Général → Langues activées."}
        </p>
      )}
    </div>
  );
}

/** Une traduction à saisir : texte d'origine rappelé au-dessus, texte affiché par défaut en gris dans le champ. */
export function TranslationRow({
  id,
  label,
  original,
  fallback,
  value,
  language,
  max,
  multiline,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  original: string;
  /** Texte affiché aux visiteurs tant qu'aucune traduction n'est saisie. */
  fallback: string;
  value: string;
  language: SiteLanguage;
  max: number;
  multiline?: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const shared = {
    id,
    lang: language,
    maxLength: max,
    placeholder: fallback,
    value,
    disabled,
    className: `${fieldClass} ${multiline ? "resize-y" : ""}`,
  };
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold text-foreground">{label}</label>
      <p className="text-xs text-muted mb-1.5 break-words whitespace-pre-line">Origine : {original}</p>
      {multiline ? (
        <textarea rows={3} {...shared} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type="text" {...shared} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

/** Traductions d'un seul texte (description du restaurant ou d'un plat), une langue à la fois. */
export function TranslationsEditor({
  id,
  settings,
  original,
  translations,
  max,
  disabled,
  onChange,
}: {
  id: string;
  settings: LanguageSettings;
  original: string;
  translations: Translations;
  max: number;
  disabled: boolean;
  onChange: (next: Translations) => void;
}) {
  const languages = translationLanguages(settings.language, translations);
  const active = clientLanguages(settings);
  // Première langue proposée aux visiteurs par défaut
  const [picked, setPicked] = useState<SiteLanguage | null>(null);
  const language = picked && languages.includes(picked) ? picked : languages.find((l) => active.includes(l)) ?? languages[0];

  return (
    <div className="mt-3 rounded-xl border border-border bg-surface-hover/40 p-3 space-y-2.5">
      <p className="flex items-center gap-2 text-xs font-bold text-foreground">
        <Languages className="w-4 h-4 text-muted" /> Traductions de la description
      </p>
      <div className="flex flex-wrap gap-1.5">
        {languages.map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={language === code}
            onClick={() => setPicked(code)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
              language === code
                ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                : "border-border text-muted hover:text-foreground hover:bg-surface-hover"
            }`}
          >
            {translations[code]?.trim() && <Check className="w-3 h-3 text-emerald-600" aria-label="traduit" />}
            {languageLabel(code)}
          </button>
        ))}
      </div>
      <textarea
        id={id}
        rows={2}
        lang={language}
        maxLength={max}
        aria-label={`Description en ${languageLabel(language).toLowerCase()}`}
        placeholder={original || "Écrivez d'abord la description d'origine."}
        className={`${fieldClass} resize-y`}
        value={translations[language] ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(withTranslation(translations, language, e.target.value))}
      />
      <p className="text-[11px] text-muted">
        Laissé vide, le texte d&apos;origine est affiché.
        {!active.includes(language) &&
          " Cette langue n'est pas encore proposée aux visiteurs (Paramètres → Général → Langues activées)."}
      </p>
    </div>
  );
}
