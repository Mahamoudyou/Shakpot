"use client";

import { useState } from "react";
import { Search, Globe, Share2, Plus, X, Loader2, AtSign } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { SiteSettings } from "@/lib/siteSettings";
import {
  FAVICON_FORMATS,
  OG_IMAGE_FORMATS,
  SEO_LIMITS,
  TWITTER_CARDS,
  TwitterCard,
  collapseSpaces,
  extractGoogleVerification,
  isValidGoogleVerification,
  isValidTwitterHandle,
  keywordError,
  normalizeKeywords,
  normalizeTwitterHandle,
} from "@/lib/seo";
import { ImageField } from "./ImageField";
import type { SettingsSectionProps } from "./settingsSections";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";
const hintClass = "text-xs text-muted mt-1.5";

function SectionTitle({ icon: Icon, children }: { icon: typeof Search; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-foreground">
      <Icon className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
      <span>{children}</span>
    </h2>
  );
}

/** Dimensions réelles d'une image (0 × 0 si le navigateur ne peut pas les lire, ex. certains SVG). */
function readImageSize(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

type ImageCheck = { error: string } | { warning: string | null };

async function checkFavicon(url: string): Promise<ImageCheck> {
  if (!FAVICON_FORMATS.test(url)) {
    return { error: "Favicon : choisissez une image PNG, JPG ou SVG (les autres formats ne fonctionnent pas comme icône d'application)." };
  }
  const size = await readImageSize(url);
  if (!size) return { error: "Impossible de lire cette image : choisissez-en une autre." };
  if (size.width === 0 || size.height === 0) return { warning: null };
  if (Math.min(size.width, size.height) < 32) {
    return { error: `Image trop petite (${size.width} × ${size.height} px) : 32 × 32 px minimum, 512 × 512 px recommandé.` };
  }
  const ratio = size.width / size.height;
  if (ratio < 0.9 || ratio > 1.1) {
    return { warning: `Image non carrée (${size.width} × ${size.height} px) : elle sera centrée sur un fond blanc. Une image carrée donne un meilleur résultat.` };
  }
  if (Math.min(size.width, size.height) < 192) {
    return { warning: `Image petite (${size.width} × ${size.height} px) : l'icône de l'application installée risque d'être floue (512 × 512 px recommandé).` };
  }
  return { warning: null };
}

async function checkShareImage(url: string): Promise<ImageCheck> {
  if (!OG_IMAGE_FORMATS.test(url) || !url.startsWith("https://")) {
    return { error: "Image de partage : choisissez une image PNG, JPG, WEBP ou GIF." };
  }
  const size = await readImageSize(url);
  if (!size) return { error: "Impossible de lire cette image : choisissez-en une autre." };
  if (size.width < 200 || size.height < 200) {
    return { error: `Image trop petite (${size.width} × ${size.height} px) : 200 × 200 px minimum, 1200 × 630 px recommandé.` };
  }
  if (size.width < 1200 || size.height < 630) {
    return { warning: `Image de ${size.width} × ${size.height} px : 1200 × 630 px est recommandé pour un affichage net sur les réseaux sociaux.` };
  }
  return { warning: null };
}

/** Validation avant enregistrement (le serveur revalide tout) : message d'erreur ou null. */
function validate(s: SiteSettings): string | null {
  if (s.seoTitle.length > SEO_LIMITS.title) return `Le titre du site est trop long (${SEO_LIMITS.title} caractères maximum).`;
  if (s.seoDescription.length > SEO_LIMITS.description) {
    return `La description est trop longue (${SEO_LIMITS.description} caractères maximum).`;
  }
  if (s.seoKeywords.length > SEO_LIMITS.keywords) return `Maximum ${SEO_LIMITS.keywords} mots-clés.`;
  if (s.twitterHandle && !isValidTwitterHandle(s.twitterHandle)) {
    return "Identifiant Twitter/X invalide (15 caractères maximum : lettres, chiffres et _).";
  }
  if (s.googleSiteVerification && !isValidGoogleVerification(s.googleSiteVerification)) {
    return "Code de vérification Google invalide : copiez le code fourni par Google Search Console.";
  }
  return null;
}

export function SeoSection({ canEdit, onNotify }: SettingsSectionProps) {
  const { settings, isLoaded, saveSeo } = useSiteSettings();

  const [baseline, setBaseline] = useState<SiteSettings>(settings);
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [isSaving, setIsSaving] = useState(false);
  const [keywordInput, setKeywordInput] = useState("");
  const [faviconWarning, setFaviconWarning] = useState<string | null>(null);
  const [shareWarning, setShareWarning] = useState<string | null>(null);

  const seoOf = (s: SiteSettings) =>
    JSON.stringify([
      s.seoTitle,
      s.seoDescription,
      s.seoKeywords,
      s.faviconUrl,
      s.ogImageUrl,
      s.twitterHandle,
      s.twitterCard,
      s.googleSiteVerification,
    ]);
  const isDirty = seoOf(draft) !== seoOf(baseline);

  // Mise à jour reçue de la base (temps réel) : appliquée si aucune modification n'est en cours
  if (settings !== baseline) {
    setBaseline(settings);
    if (!isDirty) setDraft(settings);
  }

  const disabled = !canEdit || isSaving;
  const update = (patch: Partial<SiteSettings>) => setDraft((prev) => ({ ...prev, ...patch }));

  // Mots-clés : « Ajouter », touche Entrée, ou plusieurs mots-clés collés séparés par des virgules
  const addKeywords = () => {
    const parts = keywordInput.split(/[,;\n]/).map(collapseSpaces).filter(Boolean);
    if (parts.length === 0) return;
    for (const part of parts) {
      const error = keywordError(part);
      if (error) {
        onNotify(`${error} (« ${part.slice(0, 60)} »)`, "error");
        return;
      }
    }
    const next = normalizeKeywords([...draft.seoKeywords, ...parts]);
    if (next.length > SEO_LIMITS.keywords) {
      onNotify(`Maximum ${SEO_LIMITS.keywords} mots-clés.`, "error");
      return;
    }
    update({ seoKeywords: next });
    setKeywordInput("");
  };
  const removeKeyword = (keyword: string) =>
    update({ seoKeywords: draft.seoKeywords.filter((k) => k !== keyword) });

  const pickImage = async (
    url: string | null,
    check: (url: string) => Promise<ImageCheck>,
    apply: (url: string | null) => void,
    setWarning: (w: string | null) => void
  ) => {
    if (!url) {
      apply(null);
      setWarning(null);
      return;
    }
    const result = await check(url);
    if ("error" in result) {
      onNotify(result.error, "error");
      return;
    }
    apply(url);
    setWarning(result.warning);
  };

  const handleSave = async () => {
    const cleaned: SiteSettings = {
      ...draft,
      seoTitle: collapseSpaces(draft.seoTitle),
      seoDescription: collapseSpaces(draft.seoDescription),
      seoKeywords: normalizeKeywords(draft.seoKeywords),
      twitterHandle: normalizeTwitterHandle(draft.twitterHandle),
      googleSiteVerification: extractGoogleVerification(draft.googleSiteVerification),
    };
    const problem = validate(cleaned);
    if (problem) {
      onNotify(problem, "error");
      return;
    }
    setIsSaving(true);
    const result = await saveSeo(cleaned);
    setIsSaving(false);
    if (result.ok) {
      const saved = result.saved ?? cleaned;
      setBaseline(saved);
      setDraft(saved);
      onNotify("Paramètres SEO enregistrés : le site public est mis à jour (moins d'une minute).");
    } else {
      onNotify(result.error || "L'enregistrement a échoué.", "error");
    }
  };

  const descriptionLength = draft.seoDescription.length;

  return (
    <div className="space-y-10">
      {!canEdit && (
        <p className="text-xs text-muted bg-surface-hover p-3 rounded-xl border border-border">
          Rôle Staff : consultation uniquement. La modification des paramètres est réservée aux administrateurs.
        </p>
      )}

      {/* ==================== PARAMÈTRES SEO ==================== */}
      <section className="space-y-6">
        <SectionTitle icon={Search}>Paramètres SEO</SectionTitle>

        <div>
          <label htmlFor="seo-title" className={labelClass}>Titre du site</label>
          <input
            id="seo-title"
            type="text"
            maxLength={SEO_LIMITS.title}
            placeholder={draft.name}
            className={inputClass}
            value={draft.seoTitle}
            disabled={disabled}
            onChange={(e) => update({ seoTitle: e.target.value })}
          />
          <p className={hintClass}>
            Apparaît dans l&apos;onglet du navigateur, les résultats de recherche et sous l&apos;icône de
            l&apos;application installée. Laissé vide : nom du restaurant (« {draft.name} »).
          </p>
        </div>

        <div>
          <label htmlFor="seo-description" className={labelClass}>Description</label>
          <textarea
            id="seo-description"
            rows={3}
            maxLength={SEO_LIMITS.description}
            placeholder={draft.description}
            className={`${inputClass} resize-y min-h-[90px]`}
            value={draft.seoDescription}
            disabled={disabled}
            onChange={(e) => update({ seoDescription: e.target.value })}
          />
          <p className={`${hintClass} flex flex-wrap justify-between gap-2`}>
            <span>Apparaît dans les résultats de recherche (150-160 caractères recommandés)</span>
            <span
              className={
                descriptionLength > 160 ? "text-amber-700 dark:text-amber-400 font-semibold" : undefined
              }
            >
              {descriptionLength} / 160
            </span>
          </p>
        </div>

        <div>
          <label htmlFor="seo-keyword" className={labelClass}>Mots-clés</label>
          <div className="flex gap-2">
            <input
              id="seo-keyword"
              type="text"
              maxLength={500}
              placeholder="Ajouter un mot-clé..."
              className={`${inputClass} flex-1 min-w-0`}
              value={keywordInput}
              disabled={disabled}
              onChange={(e) => setKeywordInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addKeywords();
                }
              }}
            />
            <button
              type="button"
              onClick={addKeywords}
              disabled={disabled || !keywordInput.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter</span>
            </button>
          </div>
          {draft.seoKeywords.length > 0 && (
            <ul className="flex flex-wrap gap-2 mt-3" aria-label="Mots-clés enregistrés">
              {draft.seoKeywords.map((keyword) => (
                <li
                  key={keyword}
                  className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold"
                >
                  <span>{keyword}</span>
                  <button
                    type="button"
                    onClick={() => removeKeyword(keyword)}
                    disabled={disabled}
                    className="p-0.5 rounded hover:bg-white/20 transition-colors disabled:cursor-not-allowed"
                    aria-label={`Supprimer le mot-clé ${keyword}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className={hintClass}>
            Mots-clés pertinents pour votre restaurant (produits, spécialités, ville). Ils sont ajoutés aux
            métadonnées du site ; Google ne s&apos;en sert pas pour le classement.
          </p>
        </div>
      </section>

      {/* ==================== RESSOURCES VISUELLES ==================== */}
      <section className="space-y-6">
        <SectionTitle icon={Globe}>Ressources visuelles</SectionTitle>

        <div>
          <ImageField
            label="Favicon"
            hint={`Format recommandé : PNG carré (512 x 512 px), JPG ou SVG. Affiché dans l'onglet du navigateur et utilisé comme icône quand un client installe le site sur son téléphone.${
              draft.faviconUrl ? "" : " Aucun favicon : le logo du restaurant est utilisé."
            }`}
            value={draft.faviconUrl}
            folder="seo"
            disabled={disabled}
            onChange={(url) =>
              void pickImage(url, checkFavicon, (u) => update({ faviconUrl: u }), setFaviconWarning)
            }
          />
          {faviconWarning && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold mt-1.5 px-1">{faviconWarning}</p>
          )}
        </div>

        <div>
          <ImageField
            label="Image de partage social"
            hint={`Image affichée lors du partage sur les réseaux sociaux (1200x630px recommandé). PNG, JPG, WEBP ou GIF.${
              draft.ogImageUrl ? "" : " Aucune image : l'image de couverture du restaurant est utilisée."
            }`}
            value={draft.ogImageUrl}
            folder="seo"
            disabled={disabled}
            onChange={(url) =>
              void pickImage(url, checkShareImage, (u) => update({ ogImageUrl: u }), setShareWarning)
            }
          />
          {shareWarning && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold mt-1.5 px-1">{shareWarning}</p>
          )}
        </div>
      </section>

      {/* ==================== INTÉGRATION SOCIALE ==================== */}
      <section className="space-y-6">
        <SectionTitle icon={Share2}>Intégration sociale</SectionTitle>

        <div>
          <label htmlFor="seo-twitter" className={labelClass}>Twitter Handle</label>
          <div className="relative">
            <span className="absolute inset-y-0 left-3 flex items-center text-muted pointer-events-none">
              <AtSign className="w-4 h-4" />
            </span>
            <input
              id="seo-twitter"
              type="text"
              maxLength={100}
              autoComplete="off"
              placeholder="username"
              className={`${inputClass} pl-10`}
              value={draft.twitterHandle}
              disabled={disabled}
              onChange={(e) => update({ twitterHandle: e.target.value })}
              onBlur={() => update({ twitterHandle: normalizeTwitterHandle(draft.twitterHandle) })}
            />
          </div>
          <p className={hintClass}>Utilisé pour les Twitter Cards</p>
        </div>

        <div>
          <label htmlFor="seo-twitter-card" className={labelClass}>Twitter Card</label>
          <select
            id="seo-twitter-card"
            className={inputClass}
            value={draft.twitterCard}
            disabled={disabled}
            onChange={(e) => update({ twitterCard: e.target.value as TwitterCard })}
          >
            {TWITTER_CARDS.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <p className={hintClass}>Format de l&apos;aperçu affiché quand le lien du site est partagé sur Twitter/X</p>
        </div>

        <div>
          <label htmlFor="seo-google" className={labelClass}>Google Site Verification</label>
          <input
            id="seo-google"
            type="text"
            maxLength={300}
            autoComplete="off"
            spellCheck={false}
            className={`${inputClass} font-mono`}
            value={draft.googleSiteVerification}
            disabled={disabled}
            onChange={(e) => update({ googleSiteVerification: e.target.value })}
            onBlur={() => update({ googleSiteVerification: extractGoogleVerification(draft.googleSiteVerification) })}
          />
          <p className={hintClass}>
            Code de vérification pour Google Search Console (méthode « Balise HTML » : le code seul ou la balise
            complète). Après l&apos;enregistrement, cliquez sur « Valider » dans Search Console : c&apos;est Google
            qui confirme la vérification.
          </p>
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
