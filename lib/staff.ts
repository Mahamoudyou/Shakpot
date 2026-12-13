// ==============================================================================
// PERSONNEL (Administration → Personnel, V5.12)
// Comptes Admin et Staff d'un restaurant. Logique pure, partagée par l'interface et les tests.
// Les mêmes contrôles sont refaits par la base (admin_create_staff_account), qui fait foi :
// création du compte Supabase Auth (mot de passe haché, jamais stocké en clair), rattachement au
// restaurant, règle de suppression (un admin ne supprime que les comptes qu'il a créés).
// ==============================================================================

import type { StaffRole } from "@/types/database.types";

/** Rôles gérables depuis la page Personnel (jamais « owner »). */
export type ManagedRole = Exclude<StaffRole, "owner">;

export const MANAGED_ROLES: { value: ManagedRole; label: string; description: string }[] = [
  {
    value: "admin",
    label: "Admin",
    description: "Accès complet à l'administration du restaurant, y compris la gestion du personnel.",
  },
  {
    value: "staff",
    label: "Staff",
    description: "Accès uniquement à la page Commandes, pour consulter et traiter les commandes.",
  },
];

export const STAFF_NAME_MAX = 80;
export const STAFF_EMAIL_MAX = 254;
export const STAFF_PASSWORD_MIN = 8;
/** Limite de l'algorithme bcrypt (en octets). */
export const STAFF_PASSWORD_MAX_BYTES = 72;

export interface StaffMember {
  userId: string;
  name: string;
  email: string;
  role: ManagedRole;
  createdBy: string | null;
  /** Nom du créateur (« Propriétaire » si le compte a été créé par le propriétaire). */
  createdByName: string | null;
  createdAt: string;
  /** Le compte connecté peut-il supprimer ce membre ? (calculé par le serveur) */
  canDelete: boolean;
  /** S'agit-il du compte connecté ? */
  isSelf: boolean;
}

export interface StaffFormInput {
  name: string;
  email: string;
  password: string;
  role: ManagedRole | "";
}

export type StaffFormErrors = Partial<Record<keyof StaffFormInput, string>>;

export interface StaffFormClean {
  name: string;
  email: string;
  password: string;
  role: ManagedRole;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export function normalizeStaffName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeStaffEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Format de l'adresse uniquement (nom@exemple.com) : aucune vérification de réception d'e-mails. */
export function isValidStaffEmail(value: string): boolean {
  const email = normalizeStaffEmail(value);
  return email.length > 0 && email.length <= STAFF_EMAIL_MAX && EMAIL_PATTERN.test(email);
}

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

/**
 * Validation du formulaire « Ajouter un membre ».
 * Nom : un seul mot suffit. Mot de passe : 8 caractères minimum, lettres, chiffres et caractères
 * spéciaux acceptés.
 */
export function validateStaffForm(
  input: StaffFormInput
): { ok: true; value: StaffFormClean } | { ok: false; errors: StaffFormErrors } {
  const errors: StaffFormErrors = {};
  const name = normalizeStaffName(input.name);
  const email = normalizeStaffEmail(input.email);

  if (!name) errors.name = "Le nom est obligatoire.";
  else if (name.length > STAFF_NAME_MAX || /[\u0000-\u001f\u007f]/.test(name)) {
    errors.name = `Nom invalide (${STAFF_NAME_MAX} caractères maximum).`;
  }

  if (!email) errors.email = "L'adresse e-mail est obligatoire.";
  else if (!isValidStaffEmail(email)) errors.email = "Adresse e-mail invalide (format attendu : nom@gmail.com).";

  if (!input.password) errors.password = "Le mot de passe est obligatoire.";
  else if (input.password.length < STAFF_PASSWORD_MIN) {
    errors.password = `Le mot de passe doit contenir au moins ${STAFF_PASSWORD_MIN} caractères.`;
  } else if (utf8Length(input.password) > STAFF_PASSWORD_MAX_BYTES) {
    errors.password = "Le mot de passe est trop long (72 caractères maximum).";
  }

  if (input.role !== "admin" && input.role !== "staff") errors.role = "Choisissez un rôle : Admin ou Staff.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, email, password: input.password, role: input.role as ManagedRole } };
}

/** Ligne renvoyée par la RPC admin_list_staff → membre affiché (les comptes owner sont exclus). */
export function staffFromRow(row: {
  user_id: string;
  display_name: string | null;
  email: string;
  role: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  can_delete: boolean;
  is_self: boolean;
}): StaffMember | null {
  if (row.role !== "admin" && row.role !== "staff") return null;
  return {
    userId: row.user_id,
    name: row.display_name?.trim() || row.email.split("@")[0],
    email: row.email,
    role: row.role,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    canDelete: row.can_delete === true,
    isSelf: row.is_self === true,
  };
}

/** Initiales affichées dans l'avatar (« Anas Ali » → « AA », « anas » → « A »). */
export function staffInitials(name: string): string {
  const parts = normalizeStaffName(name).split(" ").filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => Array.from(p)[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}
