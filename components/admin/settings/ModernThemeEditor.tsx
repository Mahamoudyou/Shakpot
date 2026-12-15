"use client";

import { useState } from "react";
import { ArrowLeft, ExternalLink, Info, Loader2, RotateCcw } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { SiteLanguage, SiteSettings, formatPhoneDisplay } from "@/lib/siteSettings";
import { getDictionary } from "@/lib/i18n";
import { formatPrice } from "@/lib/currency";
import { getPhoneCountry } from "@/lib/phoneCountries";
import {
  DELIVERY_IMAGE_FORMATS,
  DELIVERY_LINK_FORMAT,
  HomeDelivery,
  homeDeliveryDefaults,
  localizeHomeDelivery,
  resolveHomeDelivery,
} from "@/lib/homeDelivery";
import {
  DEFAULT_HERO_IMAGE,
  HERO_BUTTON_LABEL_MAX,
  HOME_FIELD_KEYS,
  HOME_LINK_MAX,
  HeroButton,
  HomeContent,
  HomeFieldKey,
  HomeFieldTab,
  HomeTextContext,
  homeButtons,
  homeField,
  homeText,
} from "@/lib/homeContent";
import { translationLanguages, withFieldTranslation } from "@/lib/translations";
import { ImageField } from "./ImageField";
import { HeroButtonsEditor } from "./HeroButtonsEditor";
import { HomeDeliveryPanel, validateHomeDelivery } from "./HomeDeliveryPanel";
import { HomeDeliveryTranslations } from "./HomeDeliveryTranslations";
import { ContentLanguageTabs, TranslationRow } from "./TranslationFields";
import type { SettingsSectionProps } from "./settingsSections";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";

type Tab = HomeFieldTab | "delivery";
const TABS: { id: Tab; label: string; anchor: string }[] = [
  { id: "hero", label: "Hero (haut de page)", anchor: "/" },
  { id: "page", label: "Menu, en-tête et pied de page", anchor: "/#menu" },
  { id: "delivery", label: "Livraison", anchor: "/#livraison" },
];

/** Bloc Livraison actuellement affiché, mis en forme pour le formulaire. */
function homeDeliveryDraftOf(settings: SiteSettings): HomeDelivery {
  const resolved = resolveHomeDelivery(
    settings.homeDelivery,
    homeDeliveryDefaults(getDictionary(settings.language), settings.name),
    settings.phone
  );
  return {
    ...resolved,
    calls: resolved.calls.map((c) => ({ ...c, number: formatPhoneDisplay(c.number) })),
    whatsapps: resolved.whatsapps.map((w) => ({ ...w, number: formatPhoneDisplay(w.number) })),
  };
}

/** Contrôle et nettoyage avant enregistrement (le serveur refait les mêmes vérifications). */
function validateContent(c: HomeContent): { errors: Record<string, string>; clean: HomeContent } {
  const errors: Record<string, string> = {};
  const texts: HomeContent["texts"] = {};
  for (const key of HOME_FIELD_KEYS) {
    const value = c.texts[key]?.trim();
    // Bouton indispensable laissé vide : retour au texte d'origine
    if (value === undefined || (value === "" && homeField(key).required)) continue;
    texts[key] = value;
  }
  const heroButtons =
    c.heroButtons?.map((b) => {
      const label = b.label.replace(/\s+/g, " ").trim();
      const url = b.url.trim();
      if (!label) errors[`${b.id}-label`] = "Texte du bouton obligatoire.";
      if (!DELIVERY_LINK_FORMAT.test(url)) {
        errors[`${b.id}-url`] = "Lien invalide : commencez par https://, / (page du site), # (section) ou mailto:.";
      }
      return { ...b, label, url };
    }) ?? null;
  const termsUrl = c.termsUrl?.trim() || null;
  if (termsUrl && !DELIVERY_LINK_FORMAT.test(termsUrl)) {
    errors.terms = "Lien invalide : commencez par https:// ou / (page du site).";
  }
  if (c.heroImageUrl && !DELIVERY_IMAGE_FORMATS.test(c.heroImageUrl)) {
    errors.image = "Format d'image non accepté : choisissez une image PNG, JPG, WEBP, GIF ou AVIF.";
  }
  return { errors, clean: { ...c, texts, heroButtons, termsUrl } };
}

/**
 * Paramètres → Apparence → Modern → Personnaliser (V5.15) : tout le contenu de la page d'accueil du
 * premier thème (Hero, en-tête, menu, pied de page) et le bloc Livraison, dans toutes les langues.
 */
export function ModernThemeEditor({ canEdit, onNotify, onClose }: SettingsSectionProps & { onClose: () => void }) {
  const { settings, isLoaded, saveHomeContent, saveHomeDelivery } = useSiteSettings();
  const [tab, setTab] = useState<Tab>("hero");
  // null = textes d'origine (langue par défaut du restaurant)
  const [pickedLanguage, setLanguage] = useState<SiteLanguage | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Brouillons (null = aucune modification en cours : le formulaire suit la base en temps réel)
  const [contentDraft, setContentDraft] = useState<HomeContent | null>(null);
  const [contentErrors, setContentErrors] = useState<Record<string, string>>({});
  const content = contentDraft ?? settings.homeContent;
  const contentDirty = contentDraft !== null && JSON.stringify(contentDraft) !== JSON.stringify(settings.homeContent);

  const deliveryBaseline = homeDeliveryDraftOf(settings);
  const [deliveryDraft, setDeliveryDraft] = useState<HomeDelivery | null>(null);
  const [deliveryErrors, setDeliveryErrors] = useState<Record<string, string>>({});
  const delivery = deliveryDraft ?? deliveryBaseline;
  const deliveryDirty = deliveryDraft !== null && JSON.stringify(deliveryDraft) !== JSON.stringify(deliveryBaseline);

  const isDirty = contentDirty || deliveryDirty;
  const disabled = !canEdit || isSaving;

  const updateContent = (patch: Partial<HomeContent>) => {
    setContentDraft({ ...content, ...patch });
    if (Object.keys(contentErrors).length > 0) setContentErrors({});
  };
  const updateDelivery = (next: HomeDelivery) => {
    setDeliveryDraft(next);
    if (Object.keys(deliveryErrors).length > 0) setDeliveryErrors({});
  };

  // Textes d'origine du site dans une langue donnée
  const contextOf = (language: string): HomeTextContext => ({
    t: getDictionary(language),
    price: (amount) => formatPrice(amount, settings.currency, language),
  });
  const origin = contextOf(settings.language);

  // Langues traduisibles et langues ayant déjà une traduction dans l'onglet affiché
  const existing =
    tab === "delivery"
      ? [delivery.translations, ...[...delivery.calls, ...delivery.whatsapps, ...delivery.links].map((x) => x.translations ?? {})]
      : [content.translations, ...(content.heroButtons ?? []).map((b) => b.translations)];
  const translated = [...new Set(existing.flatMap((tr) => Object.keys(tr)))] as SiteLanguage[];
  const languages = translationLanguages(settings.language, Object.assign({}, ...existing));
  const language = pickedLanguage && languages.includes(pickedLanguage) ? pickedLanguage : null;

  // ---------- Boutons du Hero ----------
  const buttons: HeroButton[] =
    content.heroButtons ?? homeButtons(content, settings.language, origin.t, origin.t).map((b) => ({ ...b, translations: {} }));

  // ---------- Textes ----------
  const setText = (key: HomeFieldKey, value: string) => {
    const texts = { ...content.texts, [key]: value };
    // Identique au texte d'origine : rien d'enregistré, le site garde ses traductions automatiques
    if (value === homeField(key).original(origin)) delete texts[key];
    updateContent({ texts });
  };

  const textInput = (key: HomeFieldKey) => {
    const def = homeField(key);
    const original = def.original(origin);
    const custom = content.texts[key];
    const value = custom ?? original;
    const id = `home-content-${key}`;
    const shared = {
      id,
      maxLength: def.max,
      value,
      disabled,
      placeholder: original || "Facultatif",
      className: `${inputClass} ${def.multiline ? "resize-y" : ""}`,
    };
    return (
      <div key={key}>
        <div className="flex items-baseline justify-between gap-3 mb-1.5">
          <label htmlFor={id} className="text-sm font-bold text-foreground">{def.label}</label>
          {custom !== undefined && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setText(key, original)}
              className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" /> Texte d&apos;origine
            </button>
          )}
        </div>
        {def.multiline ? (
          <textarea rows={2} {...shared} onChange={(e) => setText(key, e.target.value)} />
        ) : (
          <input type="text" {...shared} onChange={(e) => setText(key, e.target.value)} />
        )}
        {custom?.trim() === "" && original && (
          <p className="text-xs text-muted mt-1">
            {def.required ? "Texte indispensable : le texte d'origine sera affiché." : "Vide : cet élément n'est pas affiché sur le site."}
          </p>
        )}
      </div>
    );
  };

  const translationInput = (key: HomeFieldKey, lang: SiteLanguage) => {
    const def = homeField(key);
    const original = homeText({ ...content, translations: {} }, key, settings.language, origin);
    if (!original) return null; // élément masqué : rien à traduire
    return (
      <TranslationRow
        key={key}
        id={`home-content-${key}-${lang}`}
        label={def.label}
        original={original}
        fallback={homeText({ ...content, translations: {} }, key, lang, contextOf(lang))}
        value={content.translations[lang]?.[key] ?? ""}
        language={lang}
        max={def.max}
        multiline={def.multiline}
        disabled={disabled}
        onChange={(value) => updateContent({ translations: withFieldTranslation(content.translations, lang, key, value) })}
      />
    );
  };

  /** Champs d'un onglet, regroupés par partie de la page. */
  const fieldGroups = (fieldTab: HomeFieldTab, extra: Partial<Record<string, React.ReactNode>> = {}) => {
    const groups = [...new Set(HOME_FIELD_KEYS.filter((k) => homeField(k).tab === fieldTab).map((k) => homeField(k).group))];
    return groups.map((group) => {
      const keys = HOME_FIELD_KEYS.filter((k) => homeField(k).tab === fieldTab && homeField(k).group === group);
      return (
        <section key={group} className="space-y-4">
          <h3 className="text-base font-bold text-foreground">{group}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {keys.map((key) => (language ? translationInput(key, language) : textInput(key)))}
          </div>
          {extra[group]}
        </section>
      );
    });
  };

  const buttonTranslations = language && (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {buttons.map((b, i) =>
        b.label.trim() ? (
          <TranslationRow
            key={b.id}
            id={`hero-button-${b.id}-${language}`}
            label={`Bouton ${i + 1}`}
            original={b.label}
            fallback={
              homeButtons(
                { ...content, heroButtons: [{ ...b, translations: {} }] },
                language,
                getDictionary(language),
                origin.t
              )[0].label
            }
            value={b.translations[language]?.label ?? ""}
            language={language}
            max={HERO_BUTTON_LABEL_MAX}
            disabled={disabled}
            onChange={(value) =>
              updateContent({
                heroButtons: buttons.map((x) =>
                  x.id === b.id ? { ...x, translations: withFieldTranslation(x.translations, language, "label", value) } : x
                ),
              })
            }
          />
        ) : null
      )}
    </div>
  );

  const scrollToError = () =>
    requestAnimationFrame(() =>
      document
        .querySelector("#modern-theme-editor .border-red-500, #modern-theme-editor [data-field-error]")
        ?.scrollIntoView({ behavior: "smooth", block: "center" })
    );

  const handleSave = async () => {
    const nextContent = contentDirty && contentDraft ? validateContent(contentDraft) : null;
    const nextDelivery = deliveryDirty && deliveryDraft ? validateHomeDelivery(deliveryDraft, settings.phoneCountry) : null;
    setContentErrors(nextContent?.errors ?? {});
    setDeliveryErrors(nextDelivery?.errors ?? {});
    if (nextContent && Object.keys(nextContent.errors).length > 0) {
      setTab(nextContent.errors.terms && Object.keys(nextContent.errors).length === 1 ? "page" : "hero");
      setLanguage(null);
      onNotify("Corrigez les champs signalés en rouge.", "error");
      scrollToError();
      return;
    }
    if (nextDelivery && Object.keys(nextDelivery.errors).length > 0) {
      setTab("delivery");
      setLanguage(null);
      onNotify("Bloc Livraison : corrigez les champs signalés en rouge.", "error");
      scrollToError();
      return;
    }

    setIsSaving(true);
    if (nextContent) {
      const result = await saveHomeContent({ ...settings, homeContent: nextContent.clean });
      if (!result.ok) {
        setIsSaving(false);
        onNotify(result.error || "L'enregistrement de la page d'accueil a échoué.", "error");
        return;
      }
      setContentDraft(null);
    }
    if (nextDelivery) {
      const result = await saveHomeDelivery({ ...settings, homeDelivery: nextDelivery.clean });
      if (!result.ok) {
        setIsSaving(false);
        onNotify(result.error || "L'enregistrement du bloc Livraison a échoué.", "error");
        return;
      }
      setDeliveryDraft(null);
    }
    setIsSaving(false);
    setConfirmLeave(false);
    onNotify("Page d'accueil enregistrée : le site est à jour.");
  };

  const anchor = TABS.find((x) => x.id === tab)?.anchor ?? "/";

  return (
    <div id="modern-theme-editor" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (isDirty ? setConfirmLeave(true) : onClose())}
          className="inline-flex items-center gap-2 px-3.5 py-2 min-h-10 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-surface-hover transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Retour à l&apos;apparence
        </button>
        <a
          href={anchor}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
        >
          Voir sur le site <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      {confirmLeave && (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-4">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-300 sm:mr-auto">
            Des modifications ne sont pas enregistrées. Les abandonner ?
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirmLeave(false)} className="px-4 py-2 rounded-xl border border-border bg-surface text-sm font-semibold hover:bg-surface-hover">
              Continuer l&apos;édition
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold">
              Abandonner
            </button>
          </div>
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold text-foreground">Thème Modern : page d&apos;accueil</h2>
        <p className="text-xs text-muted mt-1">
          Modifiez les textes, les images et les boutons. Un texte non modifié reste celui d&apos;origine, déjà traduit
          dans toutes les langues du site.
        </p>
      </div>

      {settings.layoutTheme !== "modern" && (
        <p className="flex items-start gap-2 text-xs font-semibold text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/30 border border-sky-500/30 rounded-xl p-3">
          <Info className="w-4 h-4 shrink-0" />
          <span>
            Le site utilise actuellement un autre thème. Le Hero, l&apos;en-tête, le menu et le pied de page personnalisés
            ici seront visibles dès que vous choisirez « Modern ». Le bloc Livraison est visible avec tous les thèmes.
          </span>
        </p>
      )}

      <div role="tablist" aria-label="Parties de la page d'accueil" className="flex flex-wrap gap-2">
        {TABS.map((x) => {
          const hasError =
            x.id === "delivery"
              ? Object.keys(deliveryErrors).length > 0
              : Object.keys(contentErrors).some((k) => (k === "terms") === (x.id === "page"));
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={tab === x.id}
              onClick={() => setTab(x.id)}
              className={`px-4 py-2 min-h-11 rounded-xl border text-sm font-bold transition-colors ${
                tab === x.id
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : hasError
                    ? "border-red-500 text-red-600 dark:text-red-400"
                    : "border-border text-foreground hover:bg-surface-hover"
              }`}
            >
              {x.label}
            </button>
          );
        })}
      </div>

      <ContentLanguageTabs
        settings={settings}
        languages={languages}
        value={language}
        translated={translated}
        onChange={setLanguage}
      />

      {tab === "hero" && (
        <div className="space-y-8">
          {!language && (
            <div data-field-error={contentErrors.image ? "" : undefined}>
              <ImageField
                label="Image principale"
                hint="Image ronde ou carrée conseillée (600 × 600 pixels minimum), de préférence sur fond transparent. L'image de fond derrière le Hero se change dans Général → Image de Couverture."
                value={content.heroImageUrl}
                defaultPreview={DEFAULT_HERO_IMAGE}
                folder="hero"
                disabled={disabled}
                onChange={(url) => updateContent({ heroImageUrl: url })}
              />
              {contentErrors.image && (
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{contentErrors.image}</p>
              )}
            </div>
          )}
          {fieldGroups("hero", {
            "Titre et textes": language ? (
              buttonTranslations
            ) : (
              <HeroButtonsEditor
                buttons={buttons}
                isCustom={content.heroButtons !== null}
                errors={contentErrors}
                disabled={disabled}
                onChange={(next) => updateContent({ heroButtons: next })}
              />
            ),
          })}
        </div>
      )}

      {tab === "page" && (
        <div className="space-y-8">
          {fieldGroups("page", {
            "Pied de page": language ? null : (
              <div>
                <label htmlFor="home-content-terms-url" className="block text-sm font-bold text-foreground mb-1.5">
                  Adresse des conditions d&apos;utilisation
                </label>
                <input
                  id="home-content-terms-url"
                  type="text"
                  inputMode="url"
                  maxLength={HOME_LINK_MAX}
                  placeholder="https://…"
                  className={`${inputClass} ${contentErrors.terms ? "border-red-500" : ""}`}
                  value={content.termsUrl ?? ""}
                  disabled={disabled}
                  onChange={(e) => updateContent({ termsUrl: e.target.value || null })}
                />
                <p className={`text-xs mt-1 ${contentErrors.terms ? "text-red-600 dark:text-red-400 font-semibold" : "text-muted"}`}>
                  {contentErrors.terms ??
                    "Page ouverte par le lien. Sans adresse, le lien ne mène nulle part : videz son texte pour le masquer."}
                </p>
              </div>
            ),
          })}
          <p className="text-xs text-muted">
            Le nom, le logo, la description du restaurant et les réseaux sociaux se modifient dans Général ; les adresses,
            les téléphones et les horaires dans Entreprise.
          </p>
        </div>
      )}

      {tab === "delivery" &&
        (language ? (
          <HomeDeliveryTranslations
            draft={delivery}
            displayed={localizeHomeDelivery(
              {
                ...delivery,
                translations: {},
                calls: delivery.calls.map((c) => ({ ...c, translations: {} })),
                whatsapps: delivery.whatsapps.map((w) => ({ ...w, translations: {} })),
                links: delivery.links.map((l) => ({ ...l, translations: {} })),
              },
              language,
              homeDeliveryDefaults(origin.t, settings.name),
              homeDeliveryDefaults(getDictionary(language), settings.name)
            )}
            language={language}
            disabled={disabled}
            onChange={updateDelivery}
          />
        ) : (
          <HomeDeliveryPanel
            draft={delivery}
            isConfigured={settings.homeDelivery !== null}
            phoneCountry={getPhoneCountry(settings.phoneCountry)}
            disabled={disabled}
            errors={deliveryErrors}
            onChange={updateDelivery}
          />
        ))}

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
