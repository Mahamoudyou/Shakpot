"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { Modal } from "@/components/admin/Modal";
import { StaffBranchPicker } from "@/components/admin/StaffBranchPicker";
import {
  MANAGED_ROLES,
  ManagedRole,
  STAFF_NAME_MAX,
  STAFF_PASSWORD_MIN,
  StaffBranchChoice,
  StaffFormErrors,
  StaffFormInput,
  StaffMember,
  staffBranchError,
  staffBranchesToSave,
  staffFromRow,
  staffInitials,
  validateStaffForm,
} from "@/lib/staff";

const inputClass =
  "w-full pl-10 pr-3 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-shadow disabled:opacity-60";
const labelClass = "block text-sm font-bold text-foreground mb-1.5";

const EMPTY_FORM: StaffFormInput = { name: "", email: "", password: "", role: "", allBranches: false, branchSlugs: [] };

type RoleFilter = "all" | ManagedRole;

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

function RoleBadge({ role }: { role: ManagedRole }) {
  return role === "admin" ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border border-emerald-600/30">
      <ShieldCheck className="w-3 h-3" /> Admin
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
      <User className="w-3 h-3" /> Staff
    </span>
  );
}

/**
 * Administration → Personnel (V5.12) : comptes Admin et Staff du restaurant.
 * Réservé aux owners / admins. Les comptes owner n'apparaissent jamais ici.
 * Toutes les opérations passent par des RPC sécurisées (contrôle des droits côté serveur).
 */
export function StaffTab({ onNotify }: { onNotify: (message: string, kind?: "success" | "error") => void }) {
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<RoleFilter>("all");

  const [dialog, setDialog] = useState<null | { kind: "create" } | { kind: "delete" | "branches"; member: StaffMember }>(null);
  const [form, setForm] = useState<StaffFormInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<StaffFormErrors>({});
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  // V5.17 : branches du restaurant (Paramètres → Entreprise), synchronisées en temps réel
  const { branches } = useDelivery();
  const [branchChoice, setBranchChoice] = useState<StaffBranchChoice>({ allBranches: false, branchSlugs: [] });

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setStatus("error");
      setLoadError("Supabase n'est pas configuré.");
      return;
    }
    const { data, error } = await createClient().rpc("admin_list_staff", { p_restaurant_id: RESTAURANT_ID });
    if (error) {
      setStatus("error");
      setLoadError(error.message);
      return;
    }
    setMembers((data ?? []).map(staffFromRow).filter((m): m is StaffMember => m !== null));
    setStatus("ready");
    setLoadError("");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement depuis une source externe (Supabase)
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: members.length,
      admin: members.filter((m) => m.role === "admin").length,
      staff: members.filter((m) => m.role === "staff").length,
    }),
    [members]
  );
  const visible = filter === "all" ? members : members.filter((m) => m.role === filter);

  const closeDialog = useCallback(() => {
    setDialog(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setServerError("");
    setShowPassword(false);
  }, []);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setServerError("");
    setShowPassword(false);
    setDialog({ kind: "create" });
  };

  const updateForm = (patch: Partial<StaffFormInput>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as (keyof StaffFormInput)[]) delete next[key];
      return next;
    });
    setServerError("");
  };

  const handleCreate = async () => {
    const check = validateStaffForm(form, branches.map((b) => b.id));
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setBusy(true);
    const { error } = await createClient().rpc("admin_create_staff_account", {
      p_restaurant_id: RESTAURANT_ID,
      p_name: check.value.name,
      p_email: check.value.email,
      p_password: check.value.password,
      p_role: check.value.role,
      p_branch_slugs: check.value.branchSlugs,
    });
    setBusy(false);
    if (error) {
      setServerError(error.message);
      return;
    }
    const roleLabel = check.value.role === "admin" ? "Admin" : "Staff";
    closeDialog();
    onNotify(`Compte ${roleLabel} créé pour ${check.value.name} : il peut se connecter dès maintenant.`);
    await load();
  };

  const openBranches = (member: StaffMember) => {
    setServerError("");
    setErrors({});
    setBranchChoice({ allBranches: member.branchSlugs === null, branchSlugs: member.branchSlugs ?? [] });
    setDialog({ kind: "branches", member });
  };

  const handleSaveBranches = async (member: StaffMember) => {
    const branchIds = branches.map((b) => b.id);
    const problem = staffBranchError(branchChoice, branchIds);
    if (problem) {
      setErrors({ branchSlugs: problem });
      return;
    }
    setBusy(true);
    const { error } = await createClient().rpc("admin_set_staff_branches", {
      p_restaurant_id: RESTAURANT_ID,
      p_user_id: member.userId,
      p_branch_slugs: staffBranchesToSave(branchChoice, branchIds),
    });
    setBusy(false);
    if (error) {
      setServerError(error.message);
      return;
    }
    closeDialog();
    onNotify(`Branches de ${member.name} mises à jour : le changement est immédiat.`);
    await load();
  };

  /** « Toutes les branches », la liste des noms, ou null (aucune branche : accès à réattribuer). */
  const branchesLabel = (member: StaffMember): string | null => {
    if (member.branchSlugs === null) return "Toutes les branches";
    const names = branches.filter((b) => member.branchSlugs!.includes(b.id)).map((b) => b.name);
    return names.length > 0 ? names.join(", ") : null;
  };

  const handleDelete = async (member: StaffMember) => {
    setBusy(true);
    const { error } = await createClient().rpc("admin_delete_staff_account", {
      p_restaurant_id: RESTAURANT_ID,
      p_user_id: member.userId,
    });
    setBusy(false);
    if (error) {
      setServerError(error.message);
      return;
    }
    closeDialog();
    onNotify(`Compte de ${member.name} supprimé : il n'a plus accès à l'administration.`);
    await load();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* En-tête */}
      <div className="@container bg-surface p-5 sm:p-6 rounded-2xl border border-border">
       <div className="flex flex-col @xl:flex-row @xl:items-center @xl:justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">Gestion du personnel</h1>
            <p className="text-sm text-muted mt-0.5">Gérez les comptes de vos administrateurs et employés et leurs accès.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="p-2.5 rounded-xl border border-border text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            aria-label="Actualiser la liste"
            title="Actualiser"
          >
            <RefreshCw className={`w-4 h-4 ${status === "loading" ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="flex-1 @xl:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" /> Ajouter un membre
          </button>
        </div>
       </div>
      </div>

      {/* Filtres par rôle */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer par rôle">
        {(
          [
            { id: "all", label: "Tous" },
            { id: "admin", label: "Admins" },
            { id: "staff", label: "Staff" },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${
              filter === f.id
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-border bg-surface text-foreground hover:bg-surface-hover"
            }`}
          >
            {f.label}
            <span
              className={`text-xs px-1.5 py-0.5 rounded-md ${filter === f.id ? "bg-white/25" : "bg-surface-hover text-muted"}`}
            >
              {counts[f.id]}
            </span>
          </button>
        ))}
      </div>

      {/* Liste */}
      {status === "loading" && members.length === 0 ? (
        <div className="bg-surface p-8 rounded-2xl border border-border flex items-center justify-center gap-2 text-sm text-muted">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement du personnel…
        </div>
      ) : status === "error" ? (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>Impossible de charger le personnel : {loadError}</span>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-surface p-8 rounded-2xl border border-dashed border-border text-center space-y-2">
          <Users className="w-8 h-8 text-muted mx-auto" />
          <p className="text-sm font-bold text-foreground">
            {members.length === 0 ? "Aucun membre du personnel pour le moment." : "Aucun membre pour ce filtre."}
          </p>
          {members.length === 0 && (
            <p className="text-xs text-muted">Cliquez sur « Ajouter un membre » pour créer un compte Admin ou Staff.</p>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((m) => (
            <li
              key={m.userId}
              className="bg-surface p-4 rounded-2xl border border-border flex items-center gap-3 sm:gap-4"
            >
              <span
                className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-black shrink-0 ${
                  m.role === "admin"
                    ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                }`}
                aria-hidden
              >
                {staffInitials(m.name)}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-foreground truncate">{m.name}</p>
                  <RoleBadge role={m.role} />
                  {m.isSelf && (
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-surface-hover text-muted border border-border">
                      Vous
                    </span>
                  )}
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted mt-1 min-w-0">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{m.email}</span>
                </p>
                {m.role === "staff" &&
                  (branchesLabel(m) ? (
                    <p className="flex items-start gap-1.5 text-xs font-semibold text-foreground mt-1 min-w-0">
                      <Store className="w-3.5 h-3.5 shrink-0 mt-px text-emerald-700 dark:text-emerald-400" />
                      <span className="break-words min-w-0">{branchesLabel(m)}</span>
                    </p>
                  ) : (
                    <p className="flex items-start gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 mt-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
                      Aucune branche : ne reçoit aucune commande. Choisissez ses branches.
                    </p>
                  ))}
                <p className="text-[11px] text-muted mt-0.5">
                  Ajouté{m.createdAt ? ` le ${formatDate(m.createdAt)}` : ""}
                  {m.createdByName ? ` par ${m.createdByName}` : ""}
                </p>
              </div>
              {m.role === "staff" && (
                <button
                  type="button"
                  onClick={() => openBranches(m)}
                  className="p-2.5 rounded-xl border border-border text-muted hover:text-foreground hover:bg-surface-hover transition-colors shrink-0"
                  aria-label={`Modifier les branches de ${m.name}`}
                  title="Modifier les branches"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              {m.canDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    setServerError("");
                    setDialog({ kind: "delete", member: m });
                  }}
                  className="p-2.5 rounded-xl border border-rose-500/30 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0"
                  aria-label={`Supprimer le compte de ${m.name}`}
                  title="Supprimer ce compte"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <span
                  className="p-2.5 rounded-xl text-muted shrink-0"
                  title={
                    m.isSelf
                      ? "Vous ne pouvez pas supprimer votre propre compte."
                      : "Vous ne pouvez supprimer que les comptes que vous avez créés."
                  }
                  aria-label="Suppression non autorisée"
                >
                  <Lock className="w-4 h-4" />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Règles */}
      <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-sm flex items-start gap-3">
        <Info className="w-5 h-5 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Important</p>
          <ul className="list-disc pl-4 space-y-0.5 text-xs sm:text-sm">
            <li>
              <strong>Admin</strong> : accès complet à l&apos;administration et à la gestion du personnel.{" "}
              <strong>Staff</strong> : accès uniquement à la page Commandes, pour les
              branches qui lui sont affectées.
            </li>
            <li>Un administrateur ne peut supprimer que les comptes qu&apos;il a lui-même créés (icône cadenas sinon).</li>
            <li>Le compte du propriétaire de la plateforme n&apos;apparaît pas ici et ne peut pas être supprimé.</li>
          </ul>
        </div>
      </div>

      {/* Ajouter un membre */}
      {dialog?.kind === "create" && (
        <Modal
          title="Nouveau membre du personnel"
          busy={busy}
          onClose={closeDialog}
          footer={
            <>
              <button
                type="button"
                onClick={closeDialog}
                disabled={busy}
                className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="staff-create-form"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {busy ? "Création…" : "Créer le compte"}
              </button>
            </>
          }
        >
          <form
            id="staff-create-form"
            noValidate
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void handleCreate();
            }}
            className="space-y-5"
          >
            <div>
              <label htmlFor="staff-name" className={labelClass}>
                Nom complet <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="staff-name"
                  name="staff-new-name"
                  type="text"
                  maxLength={STAFF_NAME_MAX}
                  autoComplete="off"
                  placeholder="Ex. Anas"
                  className={`${inputClass} ${errors.name ? "border-red-500" : "border-border"}`}
                  value={form.name}
                  disabled={busy}
                  aria-invalid={errors.name ? true : undefined}
                  onChange={(e) => updateForm({ name: e.target.value })}
                />
              </div>
              {errors.name ? (
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors.name}</p>
              ) : (
                <p className="text-xs text-muted mt-1">Un seul prénom ou nom suffit.</p>
              )}
            </div>

            <div>
              <label htmlFor="staff-email" className={labelClass}>
                Adresse e-mail <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="staff-email"
                  name="staff-new-email"
                  type="email"
                  inputMode="email"
                  maxLength={254}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="nom@gmail.com"
                  className={`${inputClass} ${errors.email ? "border-red-500" : "border-border"}`}
                  value={form.email}
                  disabled={busy}
                  aria-invalid={errors.email ? true : undefined}
                  onChange={(e) => updateForm({ email: e.target.value })}
                />
              </div>
              {errors.email ? (
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors.email}</p>
              ) : (
                <p className="text-xs text-muted mt-1">
                  Sert d&apos;identifiant de connexion. Seul le format est vérifié : aucun e-mail n&apos;est envoyé.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="staff-password" className={labelClass}>
                Mot de passe <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="staff-password"
                  name="staff-new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={72}
                  placeholder={`${STAFF_PASSWORD_MIN} caractères minimum`}
                  className={`${inputClass} pr-11 ${errors.password ? "border-red-500" : "border-border"}`}
                  value={form.password}
                  disabled={busy}
                  aria-invalid={errors.password ? true : undefined}
                  onChange={(e) => updateForm({ password: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-foreground"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password ? (
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors.password}</p>
              ) : (
                <p className="text-xs text-muted mt-1">
                  Lettres, chiffres et caractères spéciaux acceptés. Communiquez-le à la personne de façon privée.
                </p>
              )}
            </div>

            <fieldset>
              <legend className={labelClass}>
                Rôle <span className="text-red-500">*</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MANAGED_ROLES.map((r) => {
                  const selected = form.role === r.value;
                  return (
                    <label
                      key={r.value}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                        selected
                          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 ring-2 ring-emerald-600/20"
                          : errors.role
                            ? "border-red-500"
                            : "border-border hover:bg-surface-hover"
                      }`}
                    >
                      <input
                        type="radio"
                        name="staff-role"
                        value={r.value}
                        checked={selected}
                        disabled={busy}
                        onChange={() => updateForm({ role: r.value })}
                        className="mt-1 accent-emerald-700"
                      />
                      <span>
                        <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                          {r.value === "admin" ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
                          {r.label}
                        </span>
                        <span className="block text-xs text-muted mt-0.5">{r.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {errors.role && <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1">{errors.role}</p>}
            </fieldset>

            {form.role === "staff" && (
              <StaffBranchPicker
                branches={branches}
                value={form}
                error={errors.branchSlugs}
                disabled={busy}
                onChange={(choice) => updateForm(choice)}
              />
            )}

            {serverError && (
              <p role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </p>
            )}
          </form>
        </Modal>
      )}

      {/* V5.17 : modifier les branches d'un membre Staff */}
      {dialog?.kind === "branches" && (
        <Modal
          title={`Branches de ${dialog.member.name}`}
          busy={busy}
          onClose={closeDialog}
          footer={
            <>
              <button
                type="button"
                onClick={closeDialog}
                disabled={busy}
                className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleSaveBranches(dialog.member)}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Enregistrer
              </button>
            </>
          }
        >
          <StaffBranchPicker
            branches={branches}
            value={branchChoice}
            error={errors.branchSlugs}
            disabled={busy}
            onChange={(choice) => {
              setBranchChoice(choice);
              setErrors({});
              setServerError("");
            }}
          />
          {serverError && (
            <p role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </p>
          )}
        </Modal>
      )}

      {/* Confirmation de suppression */}
      {dialog?.kind === "delete" && (
        <Modal
          title="Supprimer ce compte ?"
          size="sm"
          busy={busy}
          onClose={closeDialog}
          footer={
            <>
              <button
                type="button"
                onClick={closeDialog}
                disabled={busy}
                className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(dialog.member)}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Supprimer définitivement
              </button>
            </>
          }
        >
          <p className="text-sm text-foreground">
            Le compte <strong>{dialog.member.name}</strong> ({dialog.member.email}) sera supprimé. Cette personne ne
            pourra plus se connecter à l&apos;administration. Cette action est irréversible.
          </p>
          {serverError && (
            <p role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
