// ==============================================================================
// DONNÉES DE DÉMONSTRATION — utilisées UNIQUEMENT quand Supabase n'est pas configuré
// (mode local). En production, les branches et les zones viennent des tables
// `branches` et `delivery_zones` et se gèrent dans Paramètres → Livraison.
// ==============================================================================

import type { Branch, DeliveryZone } from "@/lib/delivery";

export const DEMO_BRANCHES: Branch[] = [
  { id: "einguella", name: "EINGUELLA", whatsappPhone: "25377711448", displayPhone: "+253 77 71 14 48", isActive: true, deliveryEnabled: true, dineInEnabled: true, takeawayEnabled: true, freeDeliveryEnabled: true, freeDeliveryStart: 11 * 60, freeDeliveryEnd: 15 * 60, openingHours: null },
  { id: "balbala_11", name: "BALBALA 11", whatsappPhone: "25377028142", displayPhone: "+253 77 02 81 42", isActive: true, deliveryEnabled: true, dineInEnabled: true, takeawayEnabled: true, freeDeliveryEnabled: false, freeDeliveryStart: null, freeDeliveryEnd: null, openingHours: null },
  { id: "balbala_noc", name: "BALBALA NOC", whatsappPhone: "25377239952", displayPhone: "+253 77 23 99 52", isActive: true, deliveryEnabled: true, dineInEnabled: true, takeawayEnabled: true, freeDeliveryEnabled: false, freeDeliveryStart: null, freeDeliveryEnd: null, openingHours: null },
];

/** Démo : offre de livraison gratuite activée (EINGUELLA 11:00 → 15:00). */
export const DEMO_FREE_DELIVERY_ENABLED = true;

const zone = (slug: string, name: string, branchId: string, estimatedTime: string, i = 0): DeliveryZone => ({
  id: slug,
  slug,
  name,
  description: "",
  branchId,
  price: 200,
  estimatedTime,
  createdAt: String(i).padStart(3, "0"),
});

export const DEMO_ZONES: DeliveryZone[] = [
  ["b11_hayableh", "Hayableh", "balbala_11", "25-35 min"],
  ["b11_barwaqo1", "Barwaqo 1", "balbala_11", "25-35 min"],
  ["b11_hodan", "Hodan", "balbala_11", "20-30 min"],
  ["b11_pk12", "PK12", "balbala_11", "30-40 min"],
  ["b11_pk13", "PK13", "balbala_11", "30-40 min"],
  ["bnoc_ancien", "Balbala Ancien", "balbala_noc", "20-30 min"],
  ["bnoc_barwaqo2", "Barwaqo 2", "balbala_noc", "25-35 min"],
  ["bnoc_vietnam", "Vietnam", "balbala_noc", "25-35 min"],
  ["eng_q1", "Q1", "einguella", "15-25 min"],
  ["eng_q2", "Q2", "einguella", "15-25 min"],
  ["eng_fnp", "FNP", "einguella", "20-30 min"],
].map(([slug, name, branchId, time], i) => zone(slug, name, branchId, time, i));
