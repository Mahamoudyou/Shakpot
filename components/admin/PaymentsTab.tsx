"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CreditCard, Loader2, Pencil, Plus, Store, Trash2, X } from "lucide-react";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { usePayments } from "@/lib/context/PaymentContext";
import {
  PAYMENT_LIMITS,
  PAYMENT_METHOD_TYPES,
  PaymentMethod,
  PaymentMethodInput,
  PaymentMethodType,
  methodsForBranch,
  paymentTypeLabel,
  usesCustomPayments,
  validatePaymentMethod,
} from "@/lib/payments";
import { ImageField } from "./settings/ImageField";

const inputClass =
  "w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed";
const errorInput = "border-red-500 focus:border-red-500 focus:ring-red-500/30";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";

type Dialog = { kind: "edit"; method: PaymentMethod | null } | { kind: "delete"; method: PaymentMethod } | null;

const emptyForm = (branchSlug: string): PaymentMethodInput => ({
  branchSlug,
  type: "other",
  name: "",
  merchantCode: "",
  qrCodeUrl: null,
  logoUrl: null,
  instructions: "",
  isActive: true,
});

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{message}</p> : null;
}

/** Fenêtre modale (fermeture par Échap, clic sur le fond ou la croix). */
function Modal({
  title,
  busy,
  onClose,
  children,
  footer,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-surface text-foreground border border-border shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-border">
          <h3 className="text-lg sm:text-xl font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">{children}</div>
        <div className="flex items-center justify-end gap-3 px-5 sm:px-6 py-4 border-t border-border">{footer}</div>
      </div>
    </div>
  );
}

/**
 * Administration → Paiements : méthodes de paiement PAR BRANCHE (QR code, code marchand, logo, consigne).
 * Le client ne voit que les méthodes de la branche qui prépare sa commande.
 */
export function PaymentsTab({
  canEdit,
  onNotify,
}: {
  canEdit: boolean;
  onNotify: (message: string, kind?: "success" | "error") => void;
}) {
  const { branches, isLoaded: branchesLoaded } = useDelivery();
  const { methods, isLoaded, saveMethod, deleteMethod } = usePayments();

  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [form, setForm] = useState<PaymentMethodInput>(emptyForm(""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const branchName = (slug: string) => branches.find((b) => b.id === slug)?.name ?? slug;
  const visible = branchFilter === "all" ? methods : methods.filter((m) => m.branchSlug === branchFilter);
  const custom = usesCustomPayments(methods);
  const branchesWithout = branches.filter((b) => b.isActive && methodsForBranch(methods, b.id).length === 0);

  const update = (patch: Partial<PaymentMethodInput>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    if (Object.keys(errors).length > 0) setErrors({});
  };

  const openCreate = () => {
    const preset = branchFilter !== "all" ? branchFilter : branches.length === 1 ? branches[0].id : "";
    setForm(emptyForm(preset));
    setErrors({});
    setDialog({ kind: "edit", method: null });
  };

  const openEdit = (m: PaymentMethod) => {
    setForm({
      branchSlug: m.branchSlug,
      type: m.type,
      name: m.name,
      merchantCode: m.merchantCode,
      qrCodeUrl: m.qrCodeUrl,
      logoUrl: m.logoUrl,
      instructions: m.instructions,
      isActive: m.isActive,
    });
    setErrors({});
    setDialog({ kind: "edit", method: m });
  };

  const close = () => {
    if (!busy) setDialog(null);
  };

  const handleSave = async () => {
    if (!dialog || dialog.kind !== "edit") return;
    const found = validatePaymentMethod(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    const result = await saveMethod(dialog.method?.id ?? null, {
      ...form,
      name: form.name.replace(/\s+/g, " ").trim(),
      merchantCode: form.merchantCode.replace(/\s+/g, " ").trim(),
      instructions: form.instructions.trim(),
    });
    setBusy(false);
    if (result.ok) {
      setDialog(null);
      onNotify(
        dialog.method
          ? `Méthode « ${form.name.trim()} » mise à jour.`
          : `Méthode « ${form.name.trim()} » ajoutée à ${branchName(form.branchSlug)}.`
      );
    } else {
      setErrors({ _form: result.error || "L'enregistrement a échoué." });
    }
  };

  const handleDelete = async () => {
    if (!dialog || dialog.kind !== "delete") return;
    setBusy(true);
    const result = await deleteMethod(dialog.method.id);
    setBusy(false);
    if (result.ok) {
      onNotify(`Méthode « ${dialog.method.name} » supprimée.`);
      setDialog(null);
    } else {
      onNotify(result.error || "La suppression a échoué.", "error");
    }
  };

  if (!isLoaded || !branchesLoaded) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted py-16 justify-center bg-surface rounded-2xl border border-border">
        <Loader2 className="w-4 h-4 animate-spin" /> Chargement des méthodes de paiement…
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* En-tête (comme sur la maquette) */}
      <div className="bg-surface p-5 sm:p-6 rounded-2xl border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">Mode de paiement</h1>
          <p className="text-sm text-muted mt-0.5">Gérez les méthodes de paiement disponibles, branche par branche</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            disabled={branches.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-50 shrink-0"
          >
            <Plus className="w-4 h-4" /> Ajouter une méthode
          </button>
        )}
      </div>

      {!canEdit && (
        <p className="text-xs text-muted bg-surface p-3 rounded-xl border border-border">
          Rôle Staff : consultation uniquement. La gestion des méthodes de paiement est réservée aux administrateurs.
        </p>
      )}

      {/* Branches sans méthode : les clients ne pourraient pas commander */}
      {custom && branchesWithout.length > 0 && (
        <p className="flex items-start gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 rounded-xl p-3">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Aucune méthode de paiement pour : {branchesWithout.map((b) => b.name).join(", ")}. Les clients ne peuvent pas
            finaliser une commande dans {branchesWithout.length > 1 ? "ces branches" : "cette branche"} tant qu&apos;une
            méthode n&apos;y est pas ajoutée.
          </span>
        </p>
      )}
      {!custom && (
        <p className="text-xs text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/30 border border-sky-500/30 rounded-xl p-3">
          Aucune méthode configurée : le panier propose encore la liste de paiement d&apos;origine. Dès que vous ajoutez
          une méthode, seules vos méthodes sont proposées aux clients, et uniquement dans leur branche.
        </p>
      )}

      {/* Filtre par branche */}
      {branches.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {[{ id: "all", name: "Toutes les branches" }, ...branches].map((b) => {
            const count = b.id === "all" ? methods.length : methods.filter((m) => m.branchSlug === b.id).length;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setBranchFilter(b.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${
                  branchFilter === b.id
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-surface text-muted border-border hover:text-foreground"
                }`}
              >
                {b.name}
                <span className={`text-xs px-1.5 rounded-full ${branchFilter === b.id ? "bg-white/25" : "bg-muted/15"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Liste des méthodes */}
      <div className="space-y-3">
        {visible.length === 0 ? (
          <div className="text-center py-14 bg-surface rounded-2xl border border-dashed border-border">
            <CreditCard className="w-10 h-10 mx-auto text-muted/60 mb-3" />
            <p className="font-bold text-foreground">Aucune méthode de paiement</p>
            <p className="text-xs text-muted mt-1">
              {branches.length === 0
                ? "Aucune branche n'existe encore pour ce restaurant."
                : "Cliquez sur « Ajouter une méthode » pour commencer."}
            </p>
          </div>
        ) : (
          visible.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4 bg-surface rounded-2xl border border-border"
            >
              <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-xl bg-surface-hover border border-border flex items-center justify-center overflow-hidden">
                {m.logoUrl || m.qrCodeUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={(m.logoUrl || m.qrCodeUrl) as string} alt={m.name} className="w-full h-full object-contain p-1" />
                ) : (
                  <CreditCard className="w-6 h-6 text-muted" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-foreground text-base sm:text-lg truncate">{m.name}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Store className="w-3.5 h-3.5" /> {branchName(m.branchSlug)}
                  </span>
                  <span>{paymentTypeLabel(m.type)}</span>
                  {m.merchantCode && <span className="font-mono">Code : {m.merchantCode}</span>}
                  {!m.isActive && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold">
                      Désactivée
                    </span>
                  )}
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="w-10 h-10 rounded-xl border border-border bg-surface hover:bg-surface-hover text-foreground flex items-center justify-center"
                    aria-label={`Modifier ${m.name}`}
                    title="Modifier"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialog({ kind: "delete", method: m })}
                    className="w-10 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center"
                    aria-label={`Supprimer ${m.name}`}
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* ---------- Création / modification ---------- */}
      {dialog?.kind === "edit" && (
        <Modal
          title={dialog.method ? "Modifier la méthode de paiement" : "Nouvelle méthode de paiement"}
          busy={busy}
          onClose={close}
          footer={
            <>
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="px-5 py-2.5 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {dialog.method ? "Enregistrer" : "Ajouter"}
              </button>
            </>
          }
        >
          {errors._form && (
            <p className="text-sm font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-500/30 rounded-xl p-3">
              {errors._form}
            </p>
          )}

          <div>
            <label htmlFor="pm-branch" className={labelClass}>Branche *</label>
            <select
              id="pm-branch"
              className={`${inputClass} cursor-pointer ${errors.branch ? errorInput : ""}`}
              value={form.branchSlug}
              disabled={busy}
              onChange={(e) => update({ branchSlug: e.target.value })}
            >
              <option value="">-- Choisissez la branche --</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.isActive ? "" : " (fermée)"}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted mt-1">
              Seuls les clients qui commandent dans cette branche verront cette méthode.
            </p>
            <FieldError message={errors.branch} />
          </div>

          <div>
            <label htmlFor="pm-type" className={labelClass}>Type de méthode</label>
            <select
              id="pm-type"
              className={`${inputClass} cursor-pointer`}
              value={form.type}
              disabled={busy}
              onChange={(e) => update({ type: e.target.value as PaymentMethodType })}
            >
              {PAYMENT_METHOD_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pm-name" className={labelClass}>Nom de la méthode *</label>
            <input
              id="pm-name"
              type="text"
              maxLength={PAYMENT_LIMITS.name + 10}
              placeholder="Ex : WAAFI EINGUELA"
              className={`${inputClass} ${errors.name ? errorInput : ""}`}
              value={form.name}
              disabled={busy}
              onChange={(e) => update({ name: e.target.value })}
            />
            <FieldError message={errors.name} />
          </div>

          <div>
            <label htmlFor="pm-code" className={labelClass}>
              Code marchand{form.type === "cash_on_delivery" ? " (facultatif)" : ""}
            </label>
            <input
              id="pm-code"
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={PAYMENT_LIMITS.merchantCode + 10}
              placeholder="Ex : 123456"
              className={`${inputClass} font-mono ${errors.merchantCode ? errorInput : ""}`}
              value={form.merchantCode}
              disabled={busy}
              onChange={(e) => update({ merchantCode: e.target.value })}
            />
            <p className="text-xs text-muted mt-1">
              Affiché au client avec un bouton « Copier » : il le colle dans son application de paiement.
            </p>
            <FieldError message={errors.merchantCode} />
          </div>

          <ImageField
            label="QR Code de paiement"
            hint="Le client peut scanner ce QR code pour payer. Format conseillé : PNG ou JPG net, fond blanc."
            value={form.qrCodeUrl}
            folder="payments"
            disabled={busy}
            onChange={(url) => update({ qrCodeUrl: url })}
          />

          <ImageField
            label="Logo"
            hint="Format recommandé: PNG avec fond transparent"
            value={form.logoUrl}
            folder="payments"
            disabled={busy}
            onChange={(url) => update({ logoUrl: url })}
          />

          <div>
            <label htmlFor="pm-instructions" className={labelClass}>
              Consigne à l&apos;utilisateur pour ce type de paiement
            </label>
            <textarea
              id="pm-instructions"
              rows={3}
              maxLength={PAYMENT_LIMITS.instructions + 50}
              placeholder="Consigne ou instruction à partager pendant le paiement..."
              className={`${inputClass} resize-y ${errors.instructions ? errorInput : ""}`}
              value={form.instructions}
              disabled={busy}
              onChange={(e) => update({ instructions: e.target.value })}
            />
            <FieldError message={errors.instructions} />
          </div>

          <label className="flex items-center gap-3 text-sm font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 accent-emerald-700"
              checked={form.isActive}
              disabled={busy}
              onChange={(e) => update({ isActive: e.target.checked })}
            />
            Méthode active (proposée aux clients)
          </label>
        </Modal>
      )}

      {/* ---------- Suppression ---------- */}
      {dialog?.kind === "delete" && (
        <Modal
          title="Supprimer la méthode de paiement"
          busy={busy}
          onClose={close}
          footer={
            <>
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="px-5 py-2.5 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Supprimer
              </button>
            </>
          }
        >
          <p className="text-sm text-foreground">
            Supprimer définitivement « <strong>{dialog.method.name}</strong> » ({branchName(dialog.method.branchSlug)}) ?
            Les commandes déjà passées avec cette méthode sont conservées.
          </p>
        </Modal>
      )}
    </div>
  );
}
