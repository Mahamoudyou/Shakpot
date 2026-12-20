"use client";

import { createContext, useContext } from "react";
import type { StaffRole } from "@/types/database.types";

export interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  role: StaffRole;
  /** Staff : branches affectées ; null = toutes (toujours null pour owner / admin) (V5.17). */
  branchSlugs: string[] | null;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  staff: "Staff",
};

/** Owner et admin peuvent modifier le menu ; le staff gère les commandes et la disponibilité. */
export function canManageMenu(role: StaffRole | undefined): boolean {
  return role === "owner" || role === "admin";
}

const AdminSessionContext = createContext<AdminUser | null>(null);

export const AdminSessionProvider = AdminSessionContext.Provider;

export function useAdminSession(): AdminUser | null {
  return useContext(AdminSessionContext);
}
