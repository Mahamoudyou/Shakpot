export type BranchId = "einguella" | "balbala_11" | "balbala_noc";

export interface DeliveryZone {
  id: string;
  name: string;
  branchId: BranchId;
  price: number; // Frais de livraison en FDJ (de base)
  estimatedTime: string;
}

export interface Branch {
  id: BranchId;
  name: string;
  whatsappPhone: string;
  displayPhone: string;
}

// Normalisation d'un identifiant de branche (assure la compatibilité avec toute ancienne valeur en cache)
export function normalizeBranchId(branchId: string | null | undefined): BranchId | "" {
  if (!branchId) return "";
  const cleanId = branchId.toLowerCase().trim();
  if (cleanId.includes("11")) return "balbala_11";
  if (cleanId.includes("noc")) return "balbala_noc";
  if (cleanId.includes("einguell") || cleanId.includes("enguell")) return "einguella";
  return "";
}

// Normalisation complète d'un objet branche { id, name }
export function normalizeBranch(branch: { id: string; name: string }): { id: BranchId; name: string } {
  const normId = normalizeBranchId(branch.id) || normalizeBranchId(branch.name);
  const found = BRANCHES.find((b) => b.id === normId);
  if (found) {
    return { id: found.id, name: found.name };
  }
  return { id: "balbala_11", name: "BALBALA 11" };
}

// Les 3 branches officielles de Naan Stop
export const BRANCHES: Branch[] = [
  {
    id: "einguella",
    name: "EINGUELLA",
    whatsappPhone: "25377711448",
    displayPhone: "+253 77 71 14 48",
  },
  {
    id: "balbala_11",
    name: "BALBALA 11",
    whatsappPhone: "25377028142",
    displayPhone: "+253 77 02 81 42",
  },
  {
    id: "balbala_noc",
    name: "BALBALA NOC",
    whatsappPhone: "25377239952",
    displayPhone: "+253 77 23 99 52",
  },
];

// Créneau de livraison gratuite EINGUELLA (heures locales de Djibouti, fin exclue).
// Doit rester identique aux colonnes free_hour_start / free_hour_end de supabase.sql.
export const EINGUELLA_FREE_DELIVERY_HOURS = { start: 11, end: 15 } as const;

// Heure courante à Djibouti (UTC+3), quel que soit le fuseau du téléphone du client
export function getDjiboutiHour(date: Date = new Date()): number {
  try {
    const hour = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Africa/Djibouti",
      hour: "numeric",
      hourCycle: "h23",
    }).format(date);
    return parseInt(hour, 10);
  } catch {
    return (date.getUTCHours() + 3) % 24;
  }
}

// Vérifie si la livraison est actuellement gratuite pour EINGUELLA (de 11h00 à 15h00, heure de Djibouti)
export function isEinguellaFreeDeliveryTime(): boolean {
  const hours = getDjiboutiHour();
  return hours >= EINGUELLA_FREE_DELIVERY_HOURS.start && hours < EINGUELLA_FREE_DELIVERY_HOURS.end;
}

// Calcul dynamique des frais de livraison pour une zone et une branche données
export function getCalculatedDeliveryFee(zone: DeliveryZone | undefined): number {
  if (!zone) return 0;
  if (zone.branchId === "einguella" && isEinguellaFreeDeliveryTime()) {
    return 0; // Gratuit de 11h00 à 15h00 pour EINGUELLA
  }
  return zone.price;
}

// Liste exhaustive des zones desservies par restaurant
export const DELIVERY_ZONES: DeliveryZone[] = [
  // ================= 1. BALBALA 11 =================
  {
    id: "b11_hayableh",
    name: "Hayableh",
    branchId: "balbala_11",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "b11_barwaqo1",
    name: "Barwaqo 1",
    branchId: "balbala_11",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "b11_hodan",
    name: "Hodan",
    branchId: "balbala_11",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "b11_pk12",
    name: "PK12",
    branchId: "balbala_11",
    price: 200,
    estimatedTime: "30-40 min",
  },
  {
    id: "b11_pk13",
    name: "PK13",
    branchId: "balbala_11",
    price: 200,
    estimatedTime: "30-40 min",
  },

  // ================= 2. BALBALA NOC =================
  {
    id: "bnoc_ancien",
    name: "Balbala Ancien",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "bnoc_barwaqo2",
    name: "Barwaqo 2",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "bnoc_cheikh_moussa",
    name: "Cheikh Moussa",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "bnoc_cheikh_osman",
    name: "Cité Cheikh Osman",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "bnoc_vietnam",
    name: "Vietnam",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "bnoc_ambouli",
    name: "Ambouli",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "bnoc_stade",
    name: "Cité du Stade",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "bnoc_aviation",
    name: "Aviation",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "25-35 min",
  },
  {
    id: "bnoc_haramous",
    name: "Haramous",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "30-40 min",
  },
  {
    id: "bnoc_gabode",
    name: "Gabode",
    branchId: "balbala_noc",
    price: 200,
    estimatedTime: "25-35 min",
  },

  // ================= 3. EINGUELLA =================
  {
    id: "eng_saoudite",
    name: "Cité Saoudite",
    branchId: "einguella",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "eng_rassdika",
    name: "Commune Rassdika",
    branchId: "einguella",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "eng_boulaos",
    name: "Commune Boulaos",
    branchId: "einguella",
    price: 200,
    estimatedTime: "20-30 min",
  },
  {
    id: "eng_q1",
    name: "Q1",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q2",
    name: "Q2",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q3",
    name: "Q3",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q4",
    name: "Q4",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q5",
    name: "Q5",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q6",
    name: "Q6",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q7",
    name: "Q7",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_q7bis",
    name: "Q7 bis",
    branchId: "einguella",
    price: 200,
    estimatedTime: "15-25 min",
  },
  {
    id: "eng_fnp",
    name: "FNP",
    branchId: "einguella",
    price: 200,
    estimatedTime: "20-30 min",
  },
];

// Récupérer les zones desservies pour une branche donnée
export function getDeliveryZonesByBranch(branchId: string | null | undefined): DeliveryZone[] {
  const matchedBranch = normalizeBranchId(branchId);
  if (!matchedBranch) return [];
  return DELIVERY_ZONES.filter((zone) => zone.branchId === matchedBranch);
}
