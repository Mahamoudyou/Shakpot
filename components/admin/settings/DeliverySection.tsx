"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, MapPin, Pencil, Plus, Store, Trash2, Truck, X } from "lucide-react";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useAdminCurrency } from "@/lib/i18n/useI18n";
import {
  DeliveryZone,
  ZONE_DESCRIPTION_MAX,
  ZONE_NAME_MAX,
  formatMinutes,
  parseTimeInput,
  validateZoneInput,
  zonesForBranch,
} from "@/lib/delivery";
import type { SettingsSectionProps } from "./settingsSections";
import { FreeDeliveryDraft, FreeDeliveryPanel } from "./FreeDeliveryPanel";
import { HomeDeliveryPanel, validateHomeDelivery } from "./HomeDeliveryPanel";
import { HomeDelivery, resolveHomeDelivery } from "@/lib/homeDelivery";
import { formatPhoneDisplay } from "@/lib/siteSettings";
import { getPhoneCountry } from "@/lib/phoneCountries";
import { getDictionary } from "@/lib/i18n";

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";

type ZoneForm = { name: string; description: string; price: string };
type Dialog =
  | { kind: "create" }
  | { kind: "edit"; zone: DeliveryZone }
  | { kind: "delete"; zone: DeliveryZone }
  | null;

/** Fenêtre modale simple (fermeture par Échap, clic sur le fond ou la croix). */
function Modal({
  title,
  onClose,
  children,
  busy,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  busy: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-md rounded-2xl bg-surface text-foreground border border-border shadow-2xl">
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-border">
          <div className="min-w-0">{title}</div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Contenu actuellement affiché sur l'accueil, mis en forme pour le formulaire. */
function homeDeliveryDraftOf(settings: ReturnType<typeof useSiteSettings>["settings"]): HomeDelivery {
  const t = getDictionary(settings.language);
  const resolved = resolveHomeDelivery(
    settings.homeDelivery,
    {
      badge: t.delivery.badge,
      title: t.delivery.title,
      text: t.delivery.text,
      timeNote: t.delivery.inMinutes,
      areaNote: t.delivery.allCity,
      footnote: t.delivery.hours,
      callLabel: t.delivery.callDriver,
      whatsappLabel: t.delivery.orderVia,
      whatsappMessage: t.delivery.whatsappGreeting(settings.name),
    },
    settings.phone
  );
  return {
    ...resolved,
    calls: resolved.calls.map((c) => ({ ...c, number: formatPhoneDisplay(c.number) })),
    whatsapps: resolved.whatsapps.map((w) => ({ ...w, number: formatPhoneDisplay(w.number) })),
  };
}

export function DeliverySection({ canEdit, onNotify }: SettingsSectionProps) {
  const { branches, zones, isLoaded, setBranchDelivery, saveZone, deleteZone, freeDeliveryEnabled, saveFreeDelivery } =
    useDelivery();
  const { settings, saveHomeDelivery } = useSiteSettings();
  const { price, symbol } = useAdminCurrency();

  // Branche affichée : la première par défaut (les branches viennent de la base, en nombre libre)
  const [pickedBranch, setPickedBranch] = useState<string>("");
  const branch = branches.find((b) => b.id === pickedBranch) ?? branches[0] ?? null;

  // Activation de la livraison : brouillon par branche, enregistré avec « Enregistrer les modifications »
  const [enabledDraft, setEnabledDraft] = useState<Record<string, boolean>>({});
  const changedBranches = branches.filter(
    (b) => enabledDraft[b.id] !== undefined && enabledDraft[b.id] !== b.deliveryEnabled
  );
  // Livraison gratuite : brouillon (null = aucune modification), enregistré avec le même bouton
  const savedFree: FreeDeliveryDraft = {
    enabled: freeDeliveryEnabled,
    branches: Object.fromEntries(
      branches.map((b) => [
        b.id,
        {
          enabled: b.freeDeliveryEnabled,
          start: b.freeDeliveryStart !== null ? formatMinutes(b.freeDeliveryStart) : "",
          end: b.freeDeliveryEnd !== null ? formatMinutes(b.freeDeliveryEnd) : "",
        },
      ])
    ),
  };
  const [freeDraft, setFreeDraft] = useState<FreeDeliveryDraft | null>(null);
  const [freeErrors, setFreeErrors] = useState<Record<string, string>>({});
  const currentFree = freeDraft ?? savedFree;
  const freeDirty = freeDraft !== null && JSON.stringify(freeDraft) !== JSON.stringify(savedFree);
  // Bloc « Livraison » de la page d'accueil : brouillon (null = aucune modification)
  const homeBaseline = homeDeliveryDraftOf(settings);
  const [homeDraft, setHomeDraft] = useState<HomeDelivery | null>(null);
  const [homeErrors, setHomeErrors] = useState<Record<string, string>>({});
  const currentHome = homeDraft ?? homeBaseline;
  const homeDirty = homeDraft !== null && JSON.stringify(homeDraft) !== JSON.stringify(homeBaseline);
  const isDirty = changedBranches.length > 0 || freeDirty || homeDirty;

  /** Contrôle du formulaire « livraison gratuite » (le serveur refait les mêmes vérifications). */
  const validateFree = (d: FreeDeliveryDraft): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!d.enabled) return errors;
    const selected = branches.filter((b) => d.branches[b.id]?.enabled);
    if (selected.length === 0) errors._all = "Choisissez au moins une branche, ou désactivez la livraison gratuite.";
    for (const b of selected) {
      const row = d.branches[b.id];
      if (parseTimeInput(row.start) === null || parseTimeInput(row.end) === null) {
        errors[b.id] = `Indiquez l'heure de début et l'heure de fin pour ${b.name}.`;
      }
    }
    return errors;
  };
  const deliveryEnabled = branch ? enabledDraft[branch.id] ?? branch.deliveryEnabled : false;

  const [isSaving, setIsSaving] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [form, setForm] = useState<ZoneForm>({ name: "", description: "", price: "0" });
  const [formError, setFormError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const branchZones = branch ? zonesForBranch(zones, branch.id) : [];
  const disabled = !canEdit || isSaving;

  const openCreate = () => {
    setForm({ name: "", description: "", price: "0" });
    setFormError("");
    setDialog({ kind: "create" });
  };
  const openEdit = (zone: DeliveryZone) => {
    setForm({ name: zone.name, description: zone.description, price: String(zone.price) });
    setFormError("");
    setDialog({ kind: "edit", zone });
  };
  const closeDialog = () => {
    if (!isBusy) setDialog(null);
  };

  const handleSubmitZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch || !dialog || dialog.kind === "delete") return;
    const editingId = dialog.kind === "edit" ? dialog.zone.id : null;
    const check = validateZoneInput(form, branchZones, editingId);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setIsBusy(true);
    const result = await saveZone(branch.id, editingId, {
      name: check.name,
      description: check.description,
      price: check.price,
    });
    setIsBusy(false);
    if (result.ok) {
      setDialog(null);
      onNotify(editingId ? `Zone « ${check.name} » mise à jour.` : `Zone « ${check.name} » ajoutée à ${branch.name}.`);
    } else {
      setFormError(result.error || "L'enregistrement a échoué.");
    }
  };

  const handleDelete = async () => {
    if (!dialog || dialog.kind !== "delete") return;
    setIsBusy(true);
    const result = await deleteZone(dialog.zone.id);
    setIsBusy(false);
    if (result.ok) {
      onNotify(`Zone « ${dialog.zone.name} » supprimée.`);
      setDialog(null);
    } else {
      onNotify(result.error || "La suppression a échoué.", "error");
    }
  };

  const handleSave = async () => {
    const errors = freeDirty && freeDraft ? validateFree(freeDraft) : {};
    setFreeErrors(errors);
    if (Object.keys(errors).length > 0) {
      onNotify("Livraison gratuite : complétez les horaires avant d'enregistrer.", "error");
      return;
    }
    const home = homeDirty && homeDraft ? validateHomeDelivery(homeDraft, settings.phoneCountry) : null;
    setHomeErrors(home?.errors ?? {});
    if (home && Object.keys(home.errors).length > 0) {
      onNotify("Bloc Livraison de la page d'accueil : corrigez les champs signalés en rouge.", "error");
      // Amène le premier champ en erreur à l'écran
      requestAnimationFrame(() =>
        document
          .querySelector("[aria-labelledby='home-delivery-title'] .border-red-500")
          ?.scrollIntoView({ behavior: "smooth", block: "center" })
      );
      return;
    }
    setIsSaving(true);
    for (const b of changedBranches) {
      const result = await setBranchDelivery(b.id, enabledDraft[b.id]);
      if (!result.ok) {
        setIsSaving(false);
        onNotify(result.error || `L'enregistrement a échoué pour ${b.name}.`, "error");
        return;
      }
    }
    if (freeDirty && freeDraft) {
      const result = await saveFreeDelivery(
        freeDraft.enabled,
        branches.map((b) => {
          const row = freeDraft.branches[b.id] ?? { enabled: false, start: "", end: "" };
          return { branchId: b.id, enabled: row.enabled, start: parseTimeInput(row.start), end: parseTimeInput(row.end) };
        })
      );
      if (!result.ok) {
        setIsSaving(false);
        setEnabledDraft({});
        onNotify(result.error || "L'enregistrement de la livraison gratuite a échoué.", "error");
        return;
      }
    }
    if (home) {
      const result = await saveHomeDelivery({ ...settings, homeDelivery: home.clean });
      if (!result.ok) {
        setIsSaving(false);
        setEnabledDraft({});
        setFreeDraft(null);
        onNotify(result.error || "L'enregistrement du bloc Livraison de la page d'accueil a échoué.", "error");
        return;
      }
    }
    setIsSaving(false);
    setEnabledDraft({});
    setFreeDraft(null);
    setHomeDraft(null);
    onNotify("Paramètres de livraison enregistrés : le site est à jour.");
  };

  if (!isLoaded) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted py-10 justify-center">
        <Loader2 className="w-4 h-4 animate-spin" /> Chargement des branches…
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {!canEdit && (
        <p className="text-xs text-muted bg-surface-hover p-3 rounded-xl border border-border">
          Rôle Staff : consultation uniquement. La modification de ces paramètres est réservée aux administrateurs.
        </p>
      )}

      <section className="space-y-6">
        <h2 className="flex items-center gap-3 text-lg font-bold text-foreground">
          <Truck className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
          <span>Livraison</span>
        </h2>

        {!settings.serviceDelivery && (
          <p className="flex items-start gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Le mode « Livraison » est désactivé dans Entreprise → Options de service : aucun client ne peut commander en
            livraison, quelle que soit la branche.
          </p>
        )}

        {branches.length === 0 ? (
          <p className="text-sm text-muted bg-surface-hover p-4 rounded-xl border border-border">
            Aucune branche n&apos;est enregistrée pour ce restaurant.
          </p>
        ) : (
          <>
            {/* Choix de la branche : chaque branche a ses propres zones et sa propre activation */}
            <div>
              <p className={labelClass}>Branche</p>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Branches">
                {branches.map((b) => {
                  const active = branch?.id === b.id;
                  const count = zonesForBranch(zones, b.id).length;
                  const on = enabledDraft[b.id] ?? b.deliveryEnabled;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPickedBranch(b.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${
                        active
                          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-600/20"
                          : "border-border text-foreground hover:bg-surface-hover"
                      }`}
                    >
                      <Store className="w-4 h-4 shrink-0" />
                      <span>{b.name}</span>
                      <span
                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
                          on ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400" : "bg-surface-hover text-muted"
                        }`}
                      >
                        {on ? `${count} zone${count > 1 ? "s" : ""}` : "désactivée"}
                      </span>
                      {!b.isActive && <span className="text-[11px] text-muted">(branche fermée)</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {branch && (
              <div className="space-y-6">
                <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded accent-emerald-700 cursor-pointer disabled:cursor-not-allowed"
                    checked={deliveryEnabled}
                    disabled={disabled}
                    onChange={(e) => setEnabledDraft((prev) => ({ ...prev, [branch.id]: e.target.checked }))}
                  />
                  Activer la livraison
                  <span className="text-xs font-normal text-muted">— branche {branch.name}</span>
                </label>

                {deliveryEnabled ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-base font-bold text-foreground">Zones de Livraison</h3>
                      <button
                        type="button"
                        onClick={openCreate}
                        disabled={disabled}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4" /> Ajouter une zone
                      </button>
                    </div>

                    {branchZones.length === 0 ? (
                      <p className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 rounded-xl p-4">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        Aucune zone pour {branch.name} : la livraison ne sera pas proposée aux clients de cette branche
                        tant qu&apos;aucune zone n&apos;est ajoutée.
                      </p>
                    ) : (
                      <ul className="space-y-3">
                        {branchZones.map((zone) => (
                          <li
                            key={zone.id}
                            className="flex items-center gap-4 p-4 rounded-xl border border-border bg-surface shadow-sm"
                          >
                            <span className="w-9 h-9 rounded-lg bg-emerald-800 text-white flex items-center justify-center shrink-0">
                              <MapPin className="w-4 h-4" />
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-foreground truncate">{zone.name}</p>
                              {zone.description && <p className="text-xs text-muted truncate">{zone.description}</p>}
                            </div>
                            <span className="font-bold text-foreground whitespace-nowrap">
                              {zone.price === 0 ? "Gratuit" : price(zone.price)}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEdit(zone)}
                                disabled={disabled}
                                className="p-2 rounded-lg text-emerald-700 dark:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50 disabled:cursor-not-allowed"
                                aria-label={`Modifier la zone ${zone.name}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDialog({ kind: "delete", zone })}
                                disabled={disabled}
                                className="p-2 rounded-lg text-emerald-700 dark:text-emerald-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 disabled:opacity-50 disabled:cursor-not-allowed"
                                aria-label={`Supprimer la zone ${zone.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    Livraison désactivée pour {branch.name} : les clients de cette branche ne pourront pas choisir la
                    livraison. Les zones déjà configurées sont conservées.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {branches.length > 0 && (
        <div className="pt-6 border-t border-border">
          <FreeDeliveryPanel
            branches={branches}
            draft={currentFree}
            disabled={disabled}
            timeZone={settings.timezone}
            errors={freeErrors}
            onChange={(next) => {
              setFreeDraft(next);
              if (Object.keys(freeErrors).length > 0) setFreeErrors({});
            }}
          />
        </div>
      )}

      <div className="pt-6 border-t border-border">
        <HomeDeliveryPanel
          draft={currentHome}
          isConfigured={settings.homeDelivery !== null}
          phoneCountry={getPhoneCountry(settings.phoneCountry)}
          disabled={disabled}
          errors={homeErrors}
          onChange={(next) => {
            setHomeDraft(next);
            if (Object.keys(homeErrors).length > 0) setHomeErrors({});
          }}
        />
      </div>

      <div className="pt-6 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
        {isDirty && (
          <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 sm:mr-auto">
            Modifications non enregistrées (
            {[...changedBranches.map((b) => b.name), ...(freeDirty ? ["livraison gratuite"] : []), ...(homeDirty ? ["bloc Livraison de l'accueil"] : [])].join(", ")})
          </span>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={!canEdit || !isDirty || isSaving}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-500 hover:from-emerald-700 hover:to-indigo-600 text-white text-sm font-bold shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
          Enregistrer les modifications
        </button>
      </div>

      {/* ---------- Ajout / modification d'une zone ---------- */}
      {dialog && dialog.kind !== "delete" && branch && (
        <Modal
          busy={isBusy}
          onClose={closeDialog}
          title={
            <>
              <h3 className="text-lg font-bold">
                {dialog.kind === "create" ? "Nouvelle zone de livraison" : "Modifier la zone"}
              </h3>
              <p className="text-xs text-muted">Branche {branch.name}</p>
            </>
          }
        >
          <form onSubmit={handleSubmitZone} className="px-6 py-5 space-y-4" noValidate>
            <div>
              <label htmlFor="zone-name" className={labelClass}>Nom de la zone</label>
              <input
                id="zone-name"
                autoFocus
                maxLength={ZONE_NAME_MAX}
                placeholder="Ex: Centre-ville"
                className={inputClass}
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  setFormError("");
                }}
              />
            </div>
            <div>
              <label htmlFor="zone-description" className={labelClass}>Description</label>
              <textarea
                id="zone-description"
                rows={3}
                maxLength={ZONE_DESCRIPTION_MAX}
                placeholder="Description de la zone (optionnel)"
                className={`${inputClass} resize-y`}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="zone-price" className={labelClass}>Prix de livraison</label>
              <div className="relative">
                <input
                  id="zone-price"
                  inputMode="numeric"
                  className={`${inputClass} pr-16`}
                  value={form.price}
                  onChange={(e) => {
                    setForm({ ...form, price: e.target.value });
                    setFormError("");
                  }}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">{symbol}</span>
              </div>
              <p className="text-[11px] text-muted mt-1">Montant entier ; 0 = livraison gratuite.</p>
            </div>
            {formError && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400" role="alert">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeDialog}
                disabled={isBusy}
                className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold hover:bg-surface-hover disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-800 to-indigo-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {dialog.kind === "create" ? "Ajouter" : "Mettre à jour"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------- Confirmation de suppression ---------- */}
      {dialog && dialog.kind === "delete" && (
        <Modal
          busy={isBusy}
          onClose={closeDialog}
          title={
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold">Supprimer la zone</h3>
                <p className="text-sm text-muted">
                  Êtes-vous sûr de vouloir supprimer la zone {dialog.zone.name} ? Cette action est irréversible.
                </p>
              </div>
            </div>
          }
        >
          <div className="flex justify-end gap-3 px-6 py-4">
            <button
              type="button"
              onClick={closeDialog}
              disabled={isBusy}
              className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold hover:bg-surface-hover disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-50"
            >
              {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              Supprimer
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
