// Moyens de paiement locaux officiels à Djibouti (proposés au client lors de la commande).
// La liste autorisée côté serveur se trouve dans create_order_with_items (supabase.sql).
export const PAYMENT_METHODS = [
  { id: "waafi", name: "Waafi", desc: "Telesom / Waafi Mobile", badge: "WAAFI" },
  { id: "dmoney", name: "D-Money", desc: "Djibouti Telecom", badge: "D-MONEY" },
  { id: "exipay", name: "Exipay", desc: "Paiement sécurisé", badge: "EXIPAY" },
  { id: "sabapay", name: "SabaPay", desc: "Banque Saba Islamique", badge: "SABA" },
  { id: "kakpay", name: "KakPay", desc: "Portefeuille mobile", badge: "KAKPAY" },
  { id: "cacpay", name: "CacPay", desc: "CAC Bank Mobile", badge: "CACPAY" },
] as const;
