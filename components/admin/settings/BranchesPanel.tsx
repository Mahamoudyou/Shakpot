"use client";

import { useState } from "react";
import { AlertCircle, AlertTriangle, Loader2, MessageCircle, Pencil, Plus, Store, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID } from "@/lib/config";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { usePayments } from "@/lib/context/PaymentContext";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { BRANCH_NAME_MAX, Branch, BranchUsage, branchUsageFromJson, zonesForBranch } from "@/lib/delivery";
import { examplePhone, formatInternationalPhone, splitPhone, validatePhone } from "@/lib/phoneValidation";
import { methodsForBranch, usesCustomPayments } from "@/lib/payments";
import { Modal } from "@/components/admin/Modal";
import { CountryPhoneSelect } from "./CountryPhoneSelect";
import type { SettingsSectionProps } from "./settingsSections";

/**
 * Paramètres → Entreprise → Gestion des branches (V5.17).
 * Source unique des branches : fiches produits, panier, WhatsApp, personnel, horaires, zones, options de
 * service, paiements et alertes lisent tous cette liste (Supabase, mise à jour en temps réel).
 */

const inputClass =
  "w-full px-3 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";
const cancelClass =
  "px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50";

interface FormState {
  /** null = nouvelle branche */
  branchId: string | null;
  name: string;
  country: string;
  phone: string;
}

type Dialog = { kind: "form" } | { kind: "delete"; branch: Branch; usage: BranchUsage | null };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Conséquences de la suppression, en phrases simples (uniquement ce qui concerne cette branche). */
function deletionEffects(u: BranchUsage): string[] {
  return [
    u.zones > 0 && `${plural(u.zones, "zone de livraison sera supprimée", "zones de livraison seront supprimées")}.`,
    u.payments > 0 && `${plural(u.payments, "moyen de paiement sera supprimé", "moyens de paiement seront supprimés")}.`,
    u.productsOnly > 0 &&
      `${plural(u.productsOnly, "produit vendu uniquement ici ne pourra plus être commandé", "produits vendus uniquement ici ne pourront plus être commandés")} tant qu'une autre branche n'est pas choisie.`,
    u.staffOnly > 0 &&
      `${plural(u.staffOnly, "membre Staff affecté uniquement ici ne recevra plus", "membres Staff affectés uniquement ici ne recevront plus")} de commandes tant qu'une autre branche n'est pas choisie.`,
  ].filter((x): x is string => Boolean(x));
}

export function BranchesPanel({ canEdit, onNotify }: SettingsSectionProps) {
  const { branches, zones, branchHoursEnabled, isLoaded, saveBranch, deleteBranch } = useDelivery();
  const { methods, isLoaded: paymentsLoaded, reload: reloadPayments } = usePayments();
  const { settings } = useSiteSettings();

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [form, setForm] = useState<FormState>({ branchId: null, name: "", country: "", phone: "" });
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);

  const closeDialog = () => {
    setDialog(null);
    setErrors({});
    setServerError("");
  };

  const openForm = (branch: Branch | null) => {
    const phone = branch ? splitPhone(branch.whatsappPhone) : { country: settings.phoneCountry, national: "" };
    setForm({ branchId: branch?.id ?? null, name: branch?.name ?? "", country: phone.country, phone: phone.national });
    setErrors({});
    setServerError("");
    setDialog({ kind: "form" });
  };

  const updateForm = (patch: Partial<FormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => ({
      name: patch.name !== undefined ? undefined : prev.name,
      phone: patch.phone !== undefined || patch.country !== undefined ? undefined : prev.phone,
    }));
    setServerError("");
  };

  const handleSave = async () => {
    const name = form.name.trim().replace(/\s+/g, " ");
    const next: typeof errors = {};
    if (!name) next.name = "Le nom de la branche est obligatoire.";
    else if (branches.some((b) => b.id !== form.branchId && b.name.trim().toLowerCase() === name.toLowerCase())) {
      next.name = `Une branche porte déjà le nom « ${name} ».`;
    }
    const check = validatePhone(form.country, form.phone);
    if (!check.ok) next.phone = check.error;
    else if (!check.e164) next.phone = "Le numéro WhatsApp est obligatoire.";
    setErrors(next);
    if (next.name || next.phone || !check.ok) return;

    const displayPhone = formatInternationalPhone(check.e164);
    setBusy(true);
    const result = await saveBranch(form.branchId, { name, whatsappPhone: check.e164, displayPhone });
    setBusy(false);
    if (!result.ok) {
      setServerError(result.error || "L'enregistrement a échoué.");
      return;
    }
    closeDialog();
    onNotify(
      form.branchId
        ? `Branche « ${name} » mise à jour partout : ses commandes arrivent au ${displayPhone}.`
        : `Branche « ${name} » ajoutée : elle est déjà proposée aux clients.`
    );
  };

  const openDelete = async (branch: Branch) => {
    setServerError("");
    setDialog({ kind: "delete", branch, usage: null });
    const { data, error } = await createClient().rpc("admin_branch_usage", {
      p_restaurant_id: RESTAURANT_ID,
      p_branch_slug: branch.id,
    });
    if (error) {
      setServerError(error.message);
      return;
    }
    setDialog((prev) =>
      prev?.kind === "delete" && prev.branch.id === branch.id ? { ...prev, usage: branchUsageFromJson(data) } : prev
    );
  };

  const handleDelete = async (branch: Branch) => {
    setBusy(true);
    const result = await deleteBranch(branch.id);
    setBusy(false);
    if (!result.ok) {
      setServerError(result.error || "La suppression a échoué.");
      return;
    }
    void reloadPayments();
    closeDialog();
    onNotify(`Branche « ${branch.name} » supprimée. L'historique de ses commandes est conservé.`);
  };

  /** Réglages manquants qui empêcheraient les clients de commander normalement dans cette branche. */
  const missing = (b: Branch): string[] => {
    const list: string[] = [];
    if (paymentsLoaded && usesCustomPayments(methods) && methodsForBranch(methods, b.id).length === 0) {
      list.push("aucun moyen de paiement (page Paiements) : les clients ne peuvent pas terminer leur commande");
    }
    if (b.deliveryEnabled && zonesForBranch(zones, b.id).length === 0) {
      list.push("aucune zone de livraison (onglet Livraison) : la livraison n'est pas proposée");
    }
    if (branchHoursEnabled && !b.openingHours) {
      list.push("horaires non configurés (plus bas) : la branche est affichée fermée");
    }
    return list;
  };

  const isLast = branches.length <= 1;
  const usage = dialog?.kind === "delete" ? dialog.usage : null;

  return (
    <div className="@container pt-6 border-t border-border space-y-4">
      <div className="flex flex-col @xl:flex-row @xl:items-start @xl:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground">Gestion des branches</h3>
          <p className="text-xs text-muted mt-1">
            Cette liste est utilisée partout : fiches produits, panier, WhatsApp, personnel, horaires, livraison et
            paiements. Chaque modification est enregistrée immédiatement.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => openForm(null)}
            disabled={!isLoaded}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Ajouter une branche
          </button>
        )}
      </div>

      {!isLoaded ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement des branches…
        </p>
      ) : branches.length === 0 ? (
        <p className="text-sm text-muted bg-surface-hover p-4 rounded-xl border border-dashed border-border">
          Aucune branche pour le moment. Ajoutez votre première branche pour recevoir des commandes.
        </p>
      ) : (
        <ul className="rounded-2xl border border-border divide-y divide-border overflow-hidden">
          {branches.map((b) => (
            <li key={b.id} className="p-4 flex items-start gap-3 bg-surface">
              <span className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground break-words">
                  {b.name}
                  {!b.isActive && <span className="ml-1.5 text-xs font-normal text-muted">(fermée)</span>}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-muted mt-0.5">
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">{formatInternationalPhone(b.whatsappPhone)}</span>
                </p>
                {missing(b).map((text) => (
                  <p key={text} className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400 mt-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>À configurer : {text}.</span>
                  </p>
                ))}
              </div>
              {canEdit && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openForm(b)}
                    className="p-2.5 rounded-xl border border-border text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                    aria-label={`Modifier la branche ${b.name}`}
                    title="Modifier"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void openDelete(b)}
                    disabled={isLast}
                    className="p-2.5 rounded-xl border border-rose-500/30 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label={`Supprimer la branche ${b.name}`}
                    title={isLast ? "La dernière branche ne peut pas être supprimée." : "Supprimer"}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Ajouter / modifier */}
      {dialog?.kind === "form" && (
        <Modal
          title={form.branchId ? "Modifier la branche" : "Ajouter une branche"}
          busy={busy}
          onClose={closeDialog}
          footer={
            <>
              <button type="button" onClick={closeDialog} disabled={busy} className={cancelClass}>
                Annuler
              </button>
              <button
                type="submit"
                form="branch-form"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {form.branchId ? "Enregistrer" : "Ajouter la branche"}
              </button>
            </>
          }
        >
          {/* min-h : place pour la liste des pays, qui s'ouvre sous le champ */}
          <form
            id="branch-form"
            noValidate
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void handleSave();
            }}
            className="space-y-5 min-h-80"
          >
            <div>
              <label htmlFor="branch-name" className={labelClass}>
                Nom de la branche <span className="text-red-500">*</span>
              </label>
              <input
                id="branch-name"
                type="text"
                maxLength={BRANCH_NAME_MAX}
                placeholder="Ex. Centre-ville"
                className={`${inputClass} ${errors.name ? "border-red-500" : "border-border"}`}
                value={form.name}
                disabled={busy}
                aria-invalid={errors.name ? true : undefined}
                onChange={(e) => updateForm({ name: e.target.value })}
              />
              {errors.name && <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="branch-phone" className={labelClass}>
                Numéro WhatsApp <span className="text-red-500">*</span>
              </label>
              <div className="flex items-stretch gap-2">
                <CountryPhoneSelect value={form.country} disabled={busy} onChange={(country) => updateForm({ country })} />
                <input
                  id="branch-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={24}
                  placeholder={examplePhone(form.country)}
                  className={`${inputClass} flex-1 min-w-0 ${errors.phone ? "border-red-500" : "border-border"}`}
                  value={form.phone}
                  disabled={busy}
                  aria-invalid={errors.phone ? true : undefined}
                  onChange={(e) => updateForm({ phone: e.target.value })}
                />
              </div>
              {errors.phone ? (
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors.phone}</p>
              ) : (
                <p className="text-xs text-muted mt-1">Les commandes de cette branche sont envoyées à ce numéro.</p>
              )}
            </div>
            {serverError && <ErrorBox text={serverError} />}
          </form>
        </Modal>
      )}

      {/* Supprimer */}
      {dialog?.kind === "delete" && (
        <Modal
          title={`Supprimer « ${dialog.branch.name} » ?`}
          busy={busy}
          onClose={closeDialog}
          footer={
            <>
              <button type="button" onClick={closeDialog} disabled={busy} className={cancelClass}>
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(dialog.branch)}
                disabled={busy || !usage}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Supprimer définitivement
              </button>
            </>
          }
        >
          {!usage && !serverError && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="w-4 h-4 animate-spin" /> Vérification des données liées…
            </p>
          )}
          {usage && (
            <>
              {usage.openOrders > 0 && (
                <p className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-sm font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {plural(usage.openOrders, "commande est encore en cours", "commandes sont encore en cours")} dans cette
                    branche. Terminez-les d&apos;abord si possible.
                  </span>
                </p>
              )}
              <p className="text-sm text-foreground">
                Les clients ne pourront plus commander dans cette branche. Cette action est irréversible.
              </p>
              {deletionEffects(usage).length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-sm text-foreground">
                  {deletionEffects(usage).map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              )}
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                {usage.orders > 0
                  ? `L'historique est conservé (${plural(usage.orders, "commande", "commandes")}).`
                  : "Aucune commande n'a été passée dans cette branche."}
              </p>
            </>
          )}
          {serverError && <ErrorBox text={serverError} />}
        </Modal>
      )}
    </div>
  );
}

function ErrorBox({ text }: { text: string }) {
  return (
    <p
      role="alert"
      className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{text}</span>
    </p>
  );
}
