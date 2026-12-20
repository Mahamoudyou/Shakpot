// ==============================================================================
// DONNÉES DE DÉMONSTRATION — utilisées UNIQUEMENT quand Supabase n'est pas configuré
// (mode local). Noms et numéros fictifs : en production, les branches se gèrent dans
// Paramètres → Entreprise → Gestion des branches, et les zones dans Paramètres → Livraison.
// ==============================================================================

import type { Branch, DeliveryZone } from "@/lib/delivery";

const branch = (id: string, name: string, whatsappPhone: string, displayPhone: string): Branch => ({
  id,
  name,
  whatsappPhone,
  displayPhone,
  isActive: true,
  deliveryEnabled: true,
  dineInEnabled: true,
  takeawayEnabled: true,
  freeDeliveryEnabled: false,
  freeDeliveryStart: null,
  freeDeliveryEnd: null,
  openingHours: null,
});

export const DEMO_BRANCHES: Branch[] = [
  branch("demo_1", "Branche de démonstration 1", "25377000001", "+253 77 00 00 01"),
  branch("demo_2", "Branche de démonstration 2", "25377000002", "+253 77 00 00 02"),
];

export const DEMO_FREE_DELIVERY_ENABLED = false;

export const DEMO_ZONES: DeliveryZone[] = DEMO_BRANCHES.flatMap((b, i) =>
  ["Zone A", "Zone B"].map((name, j) => ({
    id: `${b.id}_zone_${j + 1}`,
    slug: `${b.id}_zone_${j + 1}`,
    name: `${name} (démo)`,
    description: "",
    branchId: b.id,
    price: 200,
    estimatedTime: "20-30 min",
    createdAt: String(i * 10 + j).padStart(3, "0"),
  }))
);
