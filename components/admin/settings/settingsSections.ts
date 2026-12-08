import type { ComponentType } from "react";
import { GeneralSection } from "./GeneralSection";
import { AppearanceSection } from "./AppearanceSection";
import { CompanySection } from "./CompanySection";
import { DeliverySection } from "./DeliverySection";
import { SeoSection } from "./SeoSection";

/** Propriétés communes reçues par chaque section des paramètres. */
export interface SettingsSectionProps {
  /** Owner / admin : modification autorisée ; staff : consultation uniquement. */
  canEdit: boolean;
  onNotify: (message: string, kind?: "success" | "error") => void;
}

export interface SettingsSectionDefinition {
  id: string;
  label: string;
  /** Composant de la section ; null tant que la section n'est pas encore développée. */
  component: ComponentType<SettingsSectionProps> | null;
}

/**
 * Registre des onglets de Paramètres (ordre d'affichage).
 * Pour développer une section : créer son composant dans ce dossier et le déclarer ici.
 */
export const SETTINGS_SECTIONS = [
  { id: "general", label: "Général", component: GeneralSection },
  { id: "appearance", label: "Apparence", component: AppearanceSection },
  { id: "company", label: "Entreprise", component: CompanySection },
  { id: "taxes", label: "Taxes & Pourboires", component: null },
  { id: "delivery", label: "Livraison", component: DeliverySection },
  { id: "seo", label: "SEO", component: SeoSection },
  { id: "legal", label: "Légal", component: null },
  { id: "data", label: "Données", component: null },
] as const satisfies readonly SettingsSectionDefinition[];

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];
