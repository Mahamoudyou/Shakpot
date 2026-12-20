"use client";

import { useState, useSyncExternalStore } from "react";
import {
  CalendarDays,
  Clock,
  Globe,
  Loader2,
  MapPin,
  Phone,
  Plus,
  X,
} from "lucide-react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { CompanyPhone, SiteSettings } from "@/lib/siteSettings";
import { getPhoneCountry } from "@/lib/phoneCountries";
import { examplePhone, validatePhone } from "@/lib/phoneValidation";
import { TIMEZONE_OPTIONS, timezoneLabel } from "@/lib/timezones";
import {
  formatLocalDate,
  getRestaurantStatus,
  isValidDate,
  isValidTime,
} from "@/lib/businessHours";
import { generateUUID } from "@/lib/uuid";
import type { SettingsSectionProps } from "./settingsSections";
import { BranchesPanel } from "./BranchesPanel";
import { BranchServicesPanel } from "./BranchServicesPanel";
import { BranchHoursDraft, BranchHoursPanel } from "./BranchHoursPanel";
import { WeeklyHoursEditor } from "./WeeklyHoursEditor";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { OrderAlertsPanel } from "./OrderAlertsPanel";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";
const checkboxClass = "w-4 h-4 rounded accent-emerald-700 cursor-pointer disabled:cursor-not-allowed";

const MAX_ADDRESSES = 10;
const MAX_PHONES = 10;

type Company = Pick<
  SiteSettings,
  | "addresses"
  | "phones"
  | "closureEnabled"
  | "closureStart"
  | "closureEnd"
  | "closureReason"
  | "timezone"
  | "hoursEnabled"
  | "openingHours"
>;

/** Adresse en cours d'édition (identifiant local pour la liste). */
interface AddressRow {
  id: string;
  value: string;
}

interface Draft extends Omit<Company, "addresses"> {
  addresses: AddressRow[];
}

const pickCompany = (s: SiteSettings): Company => ({
  addresses: s.addresses,
  phones: s.phones,
  closureEnabled: s.closureEnabled,
  closureStart: s.closureStart,
  closureEnd: s.closureEnd,
  closureReason: s.closureReason,
  timezone: s.timezone,
  hoursEnabled: s.hoursEnabled,
  openingHours: s.openingHours,
});

const toDraft = (c: Company): Draft => ({
  ...c,
  addresses: c.addresses.map((value, i) => ({ id: `address-${i}`, value })),
  phones: c.phones.map((p) => ({ ...p })),
  openingHours: c.openingHours.map((d) => ({ ...d })),
});

/** Comparaison sans les identifiants locaux (détection des modifications non enregistrées). */
const signature = (c: Company | Draft) =>
  JSON.stringify({
    ...c,
    addresses: c.addresses.map((a) => (typeof a === "string" ? a : a.value)),
    phones: c.phones.map((p) => ({ label: p.label, number: p.number })),
  });

function SectionTitle({ icon: Icon, children }: { icon: typeof Globe; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-foreground">
      <Icon className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
      <span>{children}</span>
    </h2>
  );
}

// Horloge (une mise à jour par minute) pour afficher l'heure locale du restaurant
const subscribeMinute = (cb: () => void) => {
  const id = window.setInterval(cb, 30_000);
  return () => window.clearInterval(id);
};
const minuteSnapshot = () => Math.floor(Date.now() / 60_000);
const noSnapshot = () => null;

export function CompanySection({ canEdit, onNotify }: SettingsSectionProps) {
  const { settings, isLoaded, saveCompany } = useSiteSettings();

  const [baseline, setBaseline] = useState<Company>(() => pickCompany(settings));
  const [draft, setDraft] = useState<Draft>(() => toDraft(pickCompany(settings)));
  const [isSaving, setIsSaving] = useState(false);
  const [phoneErrors, setPhoneErrors] = useState<Record<string, string>>({});
  const companyDirty = signature(draft) !== signature(baseline);

  // V5.15 : horaires par branche. Brouillons (null / absent = aucune modification), enregistrés avec le
  // même bouton ; seules les branches réellement modifiées sont envoyées.
  const { branches, activeBranches, branchHoursEnabled, saveBranchHours } = useDelivery();
  const [branchModeDraft, setBranchModeDraft] = useState<boolean | null>(null);
  const [branchHoursDraft, setBranchHoursDraft] = useState<BranchHoursDraft>({});
  const branchMode = branchModeDraft ?? branchHoursEnabled;
  const branchHours: BranchHoursDraft = Object.fromEntries(
    branches.map((b) => [b.id, b.id in branchHoursDraft ? branchHoursDraft[b.id] : b.openingHours])
  );
  const changedBranchHours = branches.filter(
    (b) => JSON.stringify(branchHours[b.id]) !== JSON.stringify(b.openingHours)
  );
  const branchHoursDirty = branchMode !== branchHoursEnabled || changedBranchHours.length > 0;
  const isDirty = companyDirty || branchHoursDirty;

  // Mise à jour reçue de la base (temps réel) : appliquée si aucune modification n'est en cours
  const current = pickCompany(settings);
  if (signature(current) !== signature(baseline)) {
    setBaseline(current);
    if (!companyDirty) setDraft(toDraft(current));
  }

  const disabled = !canEdit || isSaving;
  const update = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));
  const phoneCountry = getPhoneCountry(settings.phoneCountry);

  // Heure actuelle dans le fuseau choisi (aide à vérifier le bon réglage)
  const minute = useSyncExternalStore(subscribeMinute, minuteSnapshot, noSnapshot);
  const localTime =
    minute === null
      ? null
      : new Intl.DateTimeFormat("fr-FR", {
          timeZone: draft.timezone,
          weekday: "long",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(minute * 60_000));

  // ---------- Adresses ----------
  const updateAddress = (id: string, value: string) =>
    update({ addresses: draft.addresses.map((a) => (a.id === id ? { ...a, value } : a)) });
  const removeAddress = (id: string) => update({ addresses: draft.addresses.filter((a) => a.id !== id) });
  const addAddress = () => update({ addresses: [...draft.addresses, { id: generateUUID(), value: "" }] });

  // ---------- Téléphones ----------
  const updatePhone = (id: string, patch: Partial<CompanyPhone>) => {
    update({ phones: draft.phones.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
    if (patch.number !== undefined) setPhoneErrors((prev) => ({ ...prev, [id]: "" }));
  };
  const removePhone = (id: string) => update({ phones: draft.phones.filter((p) => p.id !== id) });
  const addPhone = () => update({ phones: [...draft.phones, { id: generateUUID(), label: "", number: "" }] });

  // Aperçu de l'état qu'aura le site avec ces réglages (à l'instant présent)
  const previewStatus =
    minute === null
      ? null
      : getRestaurantStatus(
          draft,
          new Date(minute * 60_000),
          branchMode ? activeBranches.map((b) => branchHours[b.id]) : null
        );

  const handleSave = async () => {
    // 1. Adresses : lignes vides ignorées
    const addresses = draft.addresses.map((a) => a.value.trim()).filter(Boolean);
    if (addresses.some((a) => a.length > 200)) {
      onNotify("Une adresse dépasse 200 caractères.", "error");
      return;
    }

    // 2. Téléphones : chaque numéro est validé pour le pays du restaurant (Paramètres → Général)
    const errors: Record<string, string> = {};
    const phones: CompanyPhone[] = [];
    for (const p of draft.phones) {
      if (!p.number.trim() && !p.label.trim()) continue; // ligne vide ignorée
      const check = validatePhone(phoneCountry.iso, p.number);
      if (!check.ok || !check.e164) {
        errors[p.id] = check.ok ? "Numéro obligatoire." : check.error;
        continue;
      }
      if (p.label.trim().length > 40) {
        errors[p.id] = "Libellé trop long (40 caractères maximum).";
        continue;
      }
      phones.push({ id: p.id, label: p.label.trim(), number: check.e164 });
    }
    setPhoneErrors(errors);
    if (Object.keys(errors).length > 0) {
      onNotify("Vérifiez les numéros de téléphone signalés en rouge.", "error");
      return;
    }

    // 3. Fermeture exceptionnelle
    if (draft.closureEnabled) {
      if (!isValidDate(draft.closureStart) || !isValidDate(draft.closureEnd)) {
        onNotify("Renseignez la date de début et la date de fin de la fermeture exceptionnelle.", "error");
        return;
      }
      if (draft.closureEnd < draft.closureStart) {
        onNotify("La date de fin doit être identique ou postérieure à la date de début.", "error");
        return;
      }
    }
    if (draft.closureReason.trim().length > 150) {
      onNotify("La raison de la fermeture ne doit pas dépasser 150 caractères.", "error");
      return;
    }

    // 4. Horaires
    if (draft.openingHours.some((d) => !isValidTime(d.open) || !isValidTime(d.close))) {
      onNotify("Chaque horaire doit être au format HH:MM.", "error");
      return;
    }
    if (branchMode && branchHoursDirty && activeBranches.length > 0 && activeBranches.every((b) => !branchHours[b.id])) {
      onNotify("Horaires par branche : configurez au moins une branche, sinon toutes seraient fermées.", "error");
      return;
    }

    const cleaned: SiteSettings = {
      ...settings,
      ...draft,
      addresses,
      phones,
      closureReason: draft.closureReason.trim(),
      // Dates conservées uniquement si la fermeture est renseignée correctement
      closureStart: isValidDate(draft.closureStart) ? draft.closureStart : "",
      closureEnd: isValidDate(draft.closureEnd) ? draft.closureEnd : "",
    };

    setIsSaving(true);
    if (companyDirty) {
      const result = await saveCompany(cleaned);
      if (!result.ok) {
        setIsSaving(false);
        onNotify(result.error || "L'enregistrement a échoué.", "error");
        return;
      }
      const saved = pickCompany(result.saved ?? cleaned);
      setBaseline(saved);
      setDraft(toDraft(saved));
      setPhoneErrors({});
    }
    if (branchHoursDirty) {
      const result = await saveBranchHours(
        branchMode,
        changedBranchHours.map((b) => ({ branchId: b.id, hours: branchHours[b.id] }))
      );
      if (!result.ok) {
        setIsSaving(false);
        onNotify(result.error || "L'enregistrement des horaires par branche a échoué.", "error");
        return;
      }
      setBranchModeDraft(null);
      setBranchHoursDraft({});
    }
    setIsSaving(false);
    onNotify("Paramètres de l'entreprise enregistrés : le site est à jour.");
  };

  return (
    <div className="space-y-10">
      {!canEdit && (
        <p className="text-xs text-muted bg-surface-hover p-3 rounded-xl border border-border">
          Rôle Staff : consultation uniquement. La modification de ces paramètres est réservée aux administrateurs.
        </p>
      )}

      {/* ==================== CONTACT, EMPLACEMENT ET BRANCHES ==================== */}
      <section className="space-y-5">
        <SectionTitle icon={Globe}>Contact, emplacement et branches</SectionTitle>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Adresses */}
          <div className="space-y-3">
            <p className={labelClass}>Adresse</p>
            {draft.addresses.length === 0 && (
              <p className="text-xs text-muted">Aucune adresse : rien n&apos;est affiché dans le pied de page.</p>
            )}
            {draft.addresses.map((address, i) => (
              <div key={address.id} className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-muted shrink-0" />
                <input
                  type="text"
                  aria-label={`Adresse ${i + 1}`}
                  maxLength={200}
                  placeholder="Ex. Branche de Balbala, avenue…"
                  className={inputClass}
                  value={address.value}
                  disabled={disabled}
                  onChange={(e) => updateAddress(address.id, e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => removeAddress(address.id)}
                  disabled={disabled}
                  className="p-2 rounded-lg text-emerald-800 dark:text-emerald-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 transition-colors disabled:cursor-not-allowed shrink-0"
                  aria-label={`Supprimer l'adresse ${i + 1}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addAddress}
              disabled={disabled || draft.addresses.length >= MAX_ADDRESSES}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-700/40 text-emerald-800 dark:text-emerald-400 text-sm font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" /> Ajouter une adresse
            </button>
          </div>

          {/* Téléphones */}
          <div className="space-y-3">
            <p className={labelClass}>Téléphone</p>
            {draft.phones.length === 0 && (
              <p className="text-xs text-muted">
                Aucun numéro : le pied de page affiche le téléphone principal de l&apos;onglet Général.
              </p>
            )}
            {draft.phones.map((p, i) => (
              <div key={p.id}>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-muted shrink-0" />
                  <input
                    type="text"
                    aria-label={`Libellé du numéro ${i + 1}`}
                    maxLength={40}
                    placeholder="Libellé (facultatif)"
                    className={`${inputClass.replace("w-full ", "")} w-2/5 shrink-0`}
                    value={p.label}
                    disabled={disabled}
                    onChange={(e) => updatePhone(p.id, { label: e.target.value })}
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    aria-label={`Numéro ${i + 1}`}
                    aria-invalid={phoneErrors[p.id] ? true : undefined}
                    maxLength={24}
                    placeholder={examplePhone(phoneCountry.iso)}
                    className={`${inputClass.replace("w-full ", "")} flex-1 min-w-0 ${phoneErrors[p.id] ? "border-red-500 focus:border-red-500 focus:ring-red-500/30" : ""}`}
                    value={p.number}
                    disabled={disabled}
                    onChange={(e) => updatePhone(p.id, { number: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => removePhone(p.id)}
                    disabled={disabled}
                    className="p-2 rounded-lg text-emerald-800 dark:text-emerald-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 transition-colors disabled:cursor-not-allowed shrink-0"
                    aria-label={`Supprimer le numéro ${i + 1}`}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {phoneErrors[p.id] && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1 ml-6">{phoneErrors[p.id]}</p>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={addPhone}
              disabled={disabled || draft.phones.length >= MAX_PHONES}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-700/40 text-emerald-800 dark:text-emerald-400 text-sm font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" /> Ajouter un numéro
            </button>
            <p className="text-xs text-muted">
              Numéros de {phoneCountry.name.fr} (+{phoneCountry.dial}), pays défini dans l&apos;onglet Général.
            </p>
          </div>
        </div>

        {/* V5.17 : source unique des branches du restaurant (enregistrement séparé) */}
        <BranchesPanel canEdit={canEdit} onNotify={onNotify} />
      </section>

      {/* ==================== FERMETURE EXCEPTIONNELLE ==================== */}
      <section className="space-y-5">
        <SectionTitle icon={CalendarDays}>Fermeture exceptionnelle</SectionTitle>
        <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-foreground cursor-pointer">
          <input
            type="checkbox"
            className={checkboxClass}
            checked={draft.closureEnabled}
            disabled={disabled}
            onChange={(e) => update({ closureEnabled: e.target.checked })}
          />
          Activer la fermeture exceptionnelle
        </label>

        {draft.closureEnabled && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label htmlFor="closure-start" className={labelClass}>Date de début</label>
                <input
                  id="closure-start"
                  type="date"
                  className={inputClass}
                  value={draft.closureStart}
                  disabled={disabled}
                  onChange={(e) => update({ closureStart: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="closure-end" className={labelClass}>Date de fin</label>
                <input
                  id="closure-end"
                  type="date"
                  className={inputClass}
                  min={draft.closureStart || undefined}
                  value={draft.closureEnd}
                  disabled={disabled}
                  onChange={(e) => update({ closureEnd: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label htmlFor="closure-reason" className={labelClass}>Raison (optionnel)</label>
              <input
                id="closure-reason"
                type="text"
                maxLength={150}
                placeholder="Ex. les fêtes de Pâques"
                className={inputClass}
                value={draft.closureReason}
                disabled={disabled}
                onChange={(e) => update({ closureReason: e.target.value })}
              />
            </div>
            {isValidDate(draft.closureStart) && isValidDate(draft.closureEnd) && draft.closureEnd >= draft.closureStart && (
              <div className="p-4 rounded-xl border border-border bg-surface-hover/60 text-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-muted mb-1.5">Message affiché aux clients</p>
                <p className="text-foreground">
                  Nous sommes désolés ! Notre restaurant est exceptionnellement fermé{" "}
                  {draft.closureStart === draft.closureEnd
                    ? `le ${formatLocalDate(draft.closureStart, "fr")}`
                    : `du ${formatLocalDate(draft.closureStart, "fr")} au ${formatLocalDate(draft.closureEnd, "fr")}`}
                  {draft.closureReason.trim() ? ` pour ${draft.closureReason.trim()}` : ""}. Nous vous prions de nous
                  excuser pour ce désagrément et serons ravis de vous retrouver dès notre réouverture.
                </p>
                <p className="text-xs text-muted mt-2">
                  Fermeture du début du premier jour à la fin du dernier jour (heure du restaurant), puis réouverture
                  automatique.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Fuseau horaire */}
        <div>
          <label htmlFor="company-timezone" className={labelClass}>
            Fuseau horaire <span className="text-red-500">*</span>
          </label>
          <select
            id="company-timezone"
            className={inputClass}
            value={draft.timezone}
            disabled={disabled}
            onChange={(e) => update({ timezone: e.target.value })}
          >
            {TIMEZONE_OPTIONS.map((option) => (
              <option key={option.zone} value={option.zone}>
                {timezoneLabel(option, "fr")}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted mt-1.5">
            Ce fuseau horaire sera utilisé pour tous les horaires d&apos;ouverture
            {localTime && (
              <>
                {" "}— heure actuelle du restaurant : <strong className="text-foreground">{localTime}</strong>
              </>
            )}
          </p>
        </div>
      </section>

      {/* ==================== HORAIRES D'OUVERTURE ==================== */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <SectionTitle icon={Clock}>Horaires d&apos;Ouverture</SectionTitle>
            {/* V5.15 : horaires indépendants par branche */}
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                className={checkboxClass}
                checked={branchMode}
                disabled={disabled}
                onChange={(e) => setBranchModeDraft(e.target.checked)}
              />
              Horaires par branche
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              className={checkboxClass}
              checked={draft.hoursEnabled}
              disabled={disabled}
              onChange={(e) => update({ hoursEnabled: e.target.checked })}
            />
            {draft.hoursEnabled ? "(Actif)" : "(Inactif)"}
          </label>
        </div>

        {draft.hoursEnabled ? (
          <>
            <WeeklyHoursEditor
              hours={draft.openingHours}
              disabled={disabled}
              onChange={(openingHours) => update({ openingHours })}
            />
            <p className="text-xs text-muted">
              « 00:00 » en fermeture = minuit. Une heure de fermeture plus tôt que l&apos;ouverture (ex. 18:00 à 02:00)
              prolonge l&apos;ouverture après minuit ; une ouverture égale à la fermeture = ouvert 24 h/24. En dehors de
              ces horaires, le site affiche un écran « Nous sommes fermés » et les commandes sont bloquées.
            </p>
          </>
        ) : (
          <p className="text-xs text-muted">
            Horaires désactivés : le site reste ouvert aux commandes à toute heure (hors fermeture exceptionnelle) et
            les horaires ne sont pas affichés dans le pied de page.
          </p>
        )}

        {branchMode && (
          <BranchHoursPanel
            branches={branches}
            draft={branchHours}
            generalHours={draft.openingHours}
            timezone={draft.timezone}
            now={minute === null ? null : new Date(minute * 60_000)}
            disabled={disabled}
            onChange={(branchId, hours) => setBranchHoursDraft((prev) => ({ ...prev, [branchId]: hours }))}
          />
        )}

        {previewStatus && (
          <p
            className={`text-xs font-semibold ${
              previewStatus.open ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
            }`}
          >
            Avec ces réglages, le site est actuellement{" "}
            {previewStatus.open
              ? "OUVERT aux commandes."
              : previewStatus.reason === "exceptional"
                ? "FERMÉ (fermeture exceptionnelle)."
                : branchMode
                  ? "FERMÉ (aucune branche ouverte)."
                  : "FERMÉ (hors horaires d'ouverture)."}
          </p>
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

      {/* ==================== OPTIONS DE SERVICE (par branche, enregistrement séparé) ==================== */}
      <BranchServicesPanel canEdit={canEdit} onNotify={onNotify} />

      {/* V5.14 : sonnerie et notifications des nouvelles commandes (tout en bas) */}
      <OrderAlertsPanel canEdit={canEdit} onNotify={onNotify} />
    </div>
  );
}
