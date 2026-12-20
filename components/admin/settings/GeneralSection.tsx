"use client";

import { useState } from "react";
import { Building2, Info, Shield, Share2, Plus, X, Loader2, MessageCircle, Hash } from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import {
  LANGUAGE_OPTIONS,
  LanguageScope,
  SOCIAL_PLATFORMS,
  SiteLanguage,
  SiteSettings,
  validateLanguageScopes,
  SocialLink,
  SocialPlatform,
  digitsOnly,
  splitPhone,
} from "@/lib/siteSettings";
import { PAYMENT_METHODS, usesCustomPayments } from "@/lib/payments";
import { usePayments } from "@/lib/context/PaymentContext";
import { CURRENCIES, formatPrice } from "@/lib/currency";
import { getPhoneCountry } from "@/lib/phoneCountries";
import { examplePhone, validatePhone } from "@/lib/phoneValidation";
import { CountryPhoneSelect } from "./CountryPhoneSelect";
import { generateUUID } from "@/lib/uuid";
import { SocialIcon } from "@/components/shared/SocialIcon";
import { ImageField } from "./ImageField";
import { TranslationsEditor } from "./TranslationFields";
import type { SettingsSectionProps } from "./settingsSections";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";

function SectionTitle({ icon: Icon, children }: { icon: typeof Building2; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-foreground">
      <Icon className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
      <span>{children}</span>
    </h2>
  );
}

/** Icône affichée dans le champ de chaque réseau social (identique aux références). */
function SocialInputIcon({ platform }: { platform: SocialPlatform }) {
  if (platform === "whatsapp") return <MessageCircle className="w-4 h-4" />;
  if (platform === "tiktok") return <Hash className="w-4 h-4" />;
  return <SocialIcon platform={platform} className="w-4 h-4" />;
}

/** Validation côté navigateur (le serveur revalide tout) : renvoie un message d'erreur ou null. */
function validate(s: SiteSettings): string | null {
  if (!s.name.trim()) return "Le nom du restaurant est obligatoire.";
  const languageProblem = validateLanguageScopes(s.language, s.languageScopes);
  if (languageProblem) return languageProblem;
  if (s.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email.trim())) return "Adresse email invalide.";
  if ((s.orderLimitMax === null) !== (s.orderLimitPeriodHours === null)) {
    return "Renseignez à la fois le nombre maximum de commandes et la période (ou laissez les deux vides).";
  }
  if (s.orderLimitMax !== null && (s.orderLimitMax < 1 || s.orderLimitMax > 1000)) {
    return "Le nombre maximum de commandes doit être compris entre 1 et 1000.";
  }
  if (s.orderLimitPeriodHours !== null && (s.orderLimitPeriodHours < 1 || s.orderLimitPeriodHours > 720)) {
    return "La période doit être comprise entre 1 et 720 heures.";
  }
  for (const link of s.socialLinks) {
    const label = SOCIAL_PLATFORMS.find((p) => p.id === link.platform)?.label ?? link.platform;
    if (!link.value.trim()) return `Le profil ${label} est vide : remplissez-le ou supprimez-le.`;
    if (link.platform === "whatsapp") {
      if (!/^\d{8,15}$/.test(digitsOnly(link.value))) {
        return "Numéro WhatsApp invalide (indicatif pays + numéro, ex. 25377123456).";
      }
    } else if (!/^https:\/\/\S+$/.test(link.value.trim())) {
      return `Le lien ${label} doit commencer par https://`;
    }
  }
  return null;
}

function parseLimit(value: string): number | null {
  const digits = value.replace(/\D/g, "");
  return digits ? Math.min(Number(digits), 100000) : null;
}

export function GeneralSection({ canEdit, onNotify }: SettingsSectionProps) {
  const { settings, isLoaded, saveSettings } = useSiteSettings();
  const { methods: paymentMethods } = usePayments();

  // Brouillon modifié par le formulaire ; « baseline » = dernière version connue de la base
  const [baseline, setBaseline] = useState<SiteSettings>(settings);
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(baseline);

  // Mise à jour reçue de la base (temps réel) : appliquée si aucune modification n'est en cours
  if (settings !== baseline) {
    setBaseline(settings);
    if (!isDirty) setDraft(settings);
  }

  const disabled = !canEdit || isSaving;
  const update = (patch: Partial<SiteSettings>) => setDraft((prev) => ({ ...prev, ...patch }));

  // Téléphone : pays choisi + numéro national saisi librement (validé par libphonenumber-js)
  const phoneCountry = getPhoneCountry(draft.phoneCountry);
  const nationalOf = (s: SiteSettings) => (s.phone ? splitPhone(s.phone, s.phoneCountry).national : "");
  const [phoneInput, setPhoneInput] = useState(() => nationalOf(settings));
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [syncedPhone, setSyncedPhone] = useState(settings.phone + settings.phoneCountry);
  // Numéro modifié depuis la base sans saisie en cours : on recale le champ
  if (draft.phone + draft.phoneCountry !== syncedPhone && !isDirty) {
    setSyncedPhone(draft.phone + draft.phoneCountry);
    setPhoneInput(nationalOf(draft));
    setPhoneError(null);
  }
  const changePhone = (countryIso: string, input: string) => {
    setPhoneInput(input);
    setPhoneError(null);
    const country = getPhoneCountry(countryIso);
    const digits = digitsOnly(input);
    // Valeur provisoire (sert à détecter la modification) ; la valeur définitive est validée à l'enregistrement
    update({ phoneCountry: country.iso, phone: digits ? `+${country.dial}${digits}` : "" });
  };

  // Réseaux sociaux
  const updateLink = (id: string, patch: Partial<SocialLink>) =>
    update({ socialLinks: draft.socialLinks.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const removeLink = (id: string) => update({ socialLinks: draft.socialLinks.filter((l) => l.id !== id) });
  const addLink = () =>
    update({
      socialLinks: [...draft.socialLinks, { id: generateUUID(), platform: "whatsapp", value: "", isActive: true }],
    });

  const handleSave = async () => {
    const phoneCheck = validatePhone(draft.phoneCountry, phoneInput);
    if (!phoneCheck.ok) {
      setPhoneError(phoneCheck.error);
      onNotify(phoneCheck.error, "error");
      return;
    }
    const cleaned: SiteSettings = {
      ...draft,
      phone: phoneCheck.e164,
      name: draft.name.trim(),
      description: draft.description.trim(),
      email: draft.email.trim(),
      socialLinks: draft.socialLinks.map((l) => ({ ...l, value: l.value.trim() })),
    };
    const problem = validate(cleaned);
    if (problem) {
      onNotify(problem, "error");
      return;
    }
    setIsSaving(true);
    const result = await saveSettings(cleaned);
    setIsSaving(false);
    if (result.ok) {
      // Le formulaire reprend exactement les valeurs enregistrées (plus de modification en attente)
      const saved = result.saved ?? cleaned;
      setBaseline(saved);
      setDraft(saved);
      setPhoneInput(nationalOf(saved));
      setSyncedPhone(saved.phone + saved.phoneCountry);
      onNotify("Paramètres enregistrés : le site est à jour.");
    } else {
      onNotify(result.error || "L'enregistrement a échoué.", "error");
    }
  };

  return (
    <div className="space-y-10">
      {!canEdit && (
        <p className="text-xs text-muted bg-surface-hover p-3 rounded-xl border border-border">
          Rôle Staff : consultation uniquement. La modification des paramètres est réservée aux administrateurs.
        </p>
      )}

      {/* ==================== INFORMATIONS GÉNÉRALES ==================== */}
      <section className="space-y-6">
        <SectionTitle icon={Building2}>Informations Générales</SectionTitle>

        <div>
          <label htmlFor="settings-name" className={labelClass}>Nom du Restaurant</label>
          <input
            id="settings-name"
            type="text"
            maxLength={80}
            className={inputClass}
            value={draft.name}
            disabled={disabled}
            onChange={(e) => update({ name: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="settings-description" className={labelClass}>Description</label>
          <textarea
            id="settings-description"
            rows={3}
            maxLength={500}
            className={`${inputClass} resize-y min-h-[90px]`}
            value={draft.description}
            disabled={disabled}
            onChange={(e) => update({ description: e.target.value })}
          />
          <p className="text-xs text-muted mt-1.5">Affichée dans le pied de page, sous le nom du restaurant.</p>
          <TranslationsEditor
            id="settings-description-translation"
            settings={draft}
            original={draft.description}
            translations={draft.descriptionTranslations}
            max={500}
            disabled={disabled}
            onChange={(descriptionTranslations) => update({ descriptionTranslations })}
          />
        </div>

        <div>
          <label htmlFor="settings-email" className={labelClass}>Email</label>
          <input
            id="settings-email"
            type="email"
            maxLength={254}
            className={inputClass}
            value={draft.email}
            disabled={disabled}
            onChange={(e) => update({ email: e.target.value })}
          />
        </div>

        <ImageField
          label="Logo du Restaurant"
          hint="Format recommandé : PNG ou SVG avec fond transparent"
          value={draft.logoUrl}
          folder="logos"
          disabled={disabled}
          onChange={(url) => update({ logoUrl: url })}
        />

        <ImageField
          label="Image de Couverture"
          hint="Format recommandé : JPG ou PNG en haute résolution (1920x1080px minimum)"
          value={draft.coverUrl}
          folder="covers"
          disabled={disabled}
          onChange={(url) => update({ coverUrl: url })}
        />

        <div>
          <label htmlFor="settings-currency" className={labelClass}>Devise</label>
          <select
            id="settings-currency"
            className={inputClass}
            value={draft.currency}
            disabled={disabled}
            onChange={(e) => update({ currency: e.target.value })}
          >
            {CURRENCIES.map((c) => (
              <option key={c.value} value={c.value}>{`${c.name.fr} — ${c.iso} (${c.symbol})`}</option>
            ))}
          </select>
          <p className="text-xs text-muted mt-1.5">
            Aperçu : {formatPrice(1500, draft.currency, draft.language)}. Seul le symbole change : les prix
            enregistrés ne sont jamais convertis.
          </p>
        </div>

        <div className="flex items-start gap-3 p-4 rounded-xl border border-amber-400/60 bg-amber-400/10 text-foreground text-sm">
          <Info className="w-5 h-5 shrink-0 text-amber-600" />
          {usesCustomPayments(paymentMethods) ? (
            <p>
              Les moyens de paiement proposés aux clients se gèrent <strong>par branche</strong> dans le menu{" "}
              <strong>Paiements</strong>.
            </p>
          ) : (
            <p>
              Moyens de paiement disponibles :{" "}
              <strong>{PAYMENT_METHODS.map((m) => m.name).join(", ")}</strong>. Pour proposer vos propres
              méthodes (QR code, code marchand) par branche, utilisez le menu <strong>Paiements</strong>.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="settings-language" className={labelClass}>Langue par défaut</label>
          <select
            id="settings-language"
            className={inputClass}
            value={draft.language}
            disabled={disabled}
            onChange={(e) => {
              const code = e.target.value as SiteLanguage;
              const current = draft.languageScopes[code];
              // La langue par défaut est forcément proposée aux clients
              const scope: LanguageScope = current === "admin" || current === "both" ? "both" : "client";
              update({ language: code, languageScopes: { ...draft.languageScopes, [code]: scope } });
            }}
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.value} value={l.value}>{`${l.code} ${l.frLabel}${l.label !== l.frLabel ? ` (${l.label})` : ""}`}</option>
            ))}
          </select>
          <p className="text-xs text-muted mt-1.5">
            Langue affichée tant que le visiteur n&apos;a pas choisi la sienne, et langue des messages WhatsApp
            envoyés au restaurant. Les descriptions de vos plats se traduisent dans Produits → Menu (fiche du plat), les textes
            de la page d&apos;accueil dans Apparence → Personnaliser. Sans traduction, votre texte d&apos;origine est
            affiché.
          </p>
        </div>

        <div>
          <p className={labelClass}>Langues activées</p>
          <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
            {LANGUAGE_OPTIONS.map((l) => {
              const isDefault = l.value === draft.language;
              const scope = draft.languageScopes[l.value] ?? "";
              return (
                <div key={l.value} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 bg-surface">
                  <label htmlFor={`settings-scope-${l.value}`} className="flex items-center gap-2 text-sm text-foreground min-w-0">
                    <span className="text-[11px] font-black text-muted w-7 shrink-0">{l.code}</span>
                    <span className="font-semibold">{l.frLabel}</span>
                    {l.label !== l.frLabel && <span className="text-muted" lang={l.value}>{l.label}</span>}
                    {isDefault && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                        par défaut
                      </span>
                    )}
                  </label>
                  <select
                    id={`settings-scope-${l.value}`}
                    className={`${inputClass} sm:w-56`}
                    value={scope}
                    disabled={disabled}
                    onChange={(e) => {
                      const next = { ...draft.languageScopes };
                      if (e.target.value) next[l.value] = e.target.value as LanguageScope;
                      else delete next[l.value];
                      update({ languageScopes: next });
                    }}
                  >
                    {!isDefault && <option value="">Désactivée</option>}
                    <option value="client">Appliquer aux clients</option>
                    {!isDefault && <option value="admin">Appliquer à l&apos;administration</option>}
                    <option value="both">Appliquer aux deux</option>
                  </select>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted mt-1.5">
            Les langues « clients » sont proposées aux visiteurs : à leur première visite, une fenêtre leur demande
            de choisir leur langue (si au moins deux langues sont activées), puis un bouton dans l&apos;en-tête permet
            d&apos;en changer. L&apos;administration reste pour le moment en français : le choix « administration »
            est enregistré pour sa future traduction.
          </p>
        </div>

        <div>
          <label htmlFor="settings-phone" className={labelClass}>Téléphone</label>
          <div className="flex gap-2 items-stretch">
            <CountryPhoneSelect
              value={phoneCountry.iso}
              disabled={disabled}
              onChange={(iso) => changePhone(iso, phoneInput)}
            />
            <input
              id="settings-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={24}
              placeholder={examplePhone(phoneCountry.iso)}
              aria-invalid={phoneError ? true : undefined}
              aria-describedby="settings-phone-help"
              className={`${inputClass} flex-1 min-w-0 ${phoneError ? "border-red-500 focus:border-red-500 focus:ring-red-500/30" : ""}`}
              value={phoneInput}
              disabled={disabled}
              onChange={(e) => changePhone(phoneCountry.iso, e.target.value)}
              onBlur={() => {
                const check = validatePhone(phoneCountry.iso, phoneInput);
                setPhoneError(check.ok ? null : check.error);
              }}
            />
          </div>
          <p
            id="settings-phone-help"
            className={`text-xs mt-1.5 ${phoneError ? "text-red-600 dark:text-red-400 font-semibold" : "text-muted"}`}
          >
            {phoneError ??
              `${phoneCountry.name.fr} (+${phoneCountry.dial}) : saisissez le numéro sans l'indicatif. Ce pays est aussi proposé par défaut aux clients dans le panier.`}
          </p>
        </div>
      </section>

      {/* ==================== LIMITES DE COMMANDE ==================== */}
      <section className="space-y-6">
        <SectionTitle icon={Shield}>Limites de commande</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label htmlFor="settings-limit-max" className={labelClass}>Nombre maximum de commandes</label>
            <input
              id="settings-limit-max"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              className={inputClass}
              value={draft.orderLimitMax ?? ""}
              disabled={disabled}
              onChange={(e) => update({ orderLimitMax: parseLimit(e.target.value) })}
            />
            <p className="text-xs text-muted mt-1.5">Nombre maximum de commandes par période</p>
          </div>
          <div>
            <label htmlFor="settings-limit-hours" className={labelClass}>Période (en heures)</label>
            <input
              id="settings-limit-hours"
              type="number"
              inputMode="numeric"
              min={1}
              max={720}
              className={inputClass}
              value={draft.orderLimitPeriodHours ?? ""}
              disabled={disabled}
              onChange={(e) => update({ orderLimitPeriodHours: parseLimit(e.target.value) })}
            />
            <p className="text-xs text-muted mt-1.5">Durée de la période de limitation</p>
          </div>
        </div>
      </section>

      {/* ==================== RÉSEAUX SOCIAUX ==================== */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle icon={Share2}>Réseaux Sociaux</SectionTitle>
          <button
            type="button"
            onClick={addLink}
            disabled={disabled || draft.socialLinks.length >= 20}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter un profil</span>
          </button>
        </div>

        {draft.socialLinks.length === 0 ? (
          <p className="text-sm text-muted">Aucun profil : les icônes de réseaux sociaux sont masquées sur le site.</p>
        ) : (
          <div className="space-y-4">
            {draft.socialLinks.map((link) => {
              const platform = SOCIAL_PLATFORMS.find((p) => p.id === link.platform);
              return (
                <div
                  key={link.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl border border-border bg-surface"
                >
                  <select
                    aria-label="Réseau social"
                    className={`${inputClass} sm:w-52 shrink-0`}
                    value={link.platform}
                    disabled={disabled}
                    onChange={(e) => updateLink(link.id, { platform: e.target.value as SocialPlatform })}
                  >
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>

                  <div className="relative flex-1 min-w-0">
                    <span className="absolute inset-y-0 left-3 flex items-center text-muted pointer-events-none">
                      <SocialInputIcon platform={link.platform} />
                    </span>
                    <input
                      type={link.platform === "whatsapp" ? "tel" : "url"}
                      aria-label={`Profil ${platform?.label ?? ""}`}
                      placeholder={platform?.placeholder}
                      maxLength={500}
                      className={`${inputClass} pl-10`}
                      value={link.value}
                      disabled={disabled}
                      onChange={(e) => updateLink(link.id, { value: e.target.value })}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateLink(link.id, { isActive: !link.isActive })}
                      disabled={disabled}
                      aria-pressed={link.isActive}
                      className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors disabled:cursor-not-allowed ${
                        link.isActive
                          ? "bg-emerald-800 hover:bg-emerald-900 text-white"
                          : "bg-surface-hover text-muted border border-border hover:text-foreground"
                      }`}
                    >
                      {link.isActive ? "Actif" : "Inactif"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeLink(link.id)}
                      disabled={disabled}
                      className="p-2 rounded-lg text-emerald-800 dark:text-emerald-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 transition-colors disabled:cursor-not-allowed"
                      aria-label="Supprimer ce profil"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
