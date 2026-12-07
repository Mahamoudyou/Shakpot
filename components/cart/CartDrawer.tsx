"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  ArrowRight,
  ArrowLeft,
  Utensils,
  Bike,
  Package,
  Phone,
  User,
  MapPin,
  Clock,
  FileText,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Wallet,
  Check,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useCart, ORDER_SENT_KEY } from "@/lib/context/CartContext";
import { OrderMode } from "@/types";
import type { Json } from "@/types/database.types";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import {
  BRANCHES,
  getDeliveryZonesByBranch,
  getCalculatedDeliveryFee,
  isEinguellaFreeDeliveryTime,
  normalizeBranchId,
} from "@/data/deliveryZones";

// Moyens de paiement locaux officiels à Djibouti
const PAYMENT_METHODS = [
  { id: "waafi", name: "Waafi", desc: "Telesom / Waafi Mobile", badge: "WAAFI" },
  { id: "dmoney", name: "D-Money", desc: "Djibouti Telecom", badge: "D-MONEY" },
  { id: "exipay", name: "Exipay", desc: "Paiement sécurisé", badge: "EXIPAY" },
  { id: "sabapay", name: "SabaPay", desc: "Banque Saba Islamique", badge: "SABA" },
  { id: "kakpay", name: "KakPay", desc: "Portefeuille mobile", badge: "KAKPAY" },
  { id: "cacpay", name: "CacPay", desc: "CAC Bank Mobile", badge: "CACPAY" },
];

// Résultat certifié renvoyé par la fonction serveur create_order_with_items
interface ServerOrder {
  orderId: string;
  reference: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  itemTotals: number[];
}

function parseServerOrder(data: Json): ServerOrder | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const orderId = data.order_id;
  if (typeof orderId !== "string") return null;
  const num = (v: Json | undefined) => (typeof v === "number" ? v : Number(v) || 0);
  const items = Array.isArray(data.items) ? data.items : [];
  return {
    orderId,
    reference: orderId.slice(0, 8).toUpperCase(),
    subtotal: num(data.subtotal),
    deliveryFee: num(data.delivery_fee),
    total: num(data.total),
    itemTotals: items.map((it) =>
      it && typeof it === "object" && !Array.isArray(it) ? num(it.total_price) : 0
    ),
  };
}

// Petit point rouge indiquant qu'un champ est requis
function RequiredDot() {
  return (
    <span
      className="inline-block w-2 h-2 rounded-full bg-red-500 shrink-0"
      title="Champ requis"
      aria-label="Requis"
    />
  );
}

export function CartDrawer() {
  const {
    items,
    isCartOpen,
    setIsCartOpen,
    removeItem,
    updateQuantity,
    clearCart,
    subtotal,
    totalItemsCount,
  } = useCart();

  // Référence pour le conteneur de défilement afin de repositionner en haut à chaque étape
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Étapes de la commande : cart -> mode -> summary
  const [step, setStep] = useState<"cart" | "mode" | "summary">("cart");

  // Mode de commande : AUCUNE présélection au départ (null)
  const [orderMode, setOrderMode] = useState<OrderMode | null>(null);

  // Informations client (toujours vierges au démarrage d'une nouvelle commande)
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [tableNumber, setTableNumber] = useState("");

  // Zone de livraison : AUCUNE présélection
  const [deliveryZoneId, setDeliveryZoneId] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  // Heure de retrait : AUCUNE présélection
  const [pickupTime, setPickupTime] = useState("");
  const [instructions, setInstructions] = useState("");

  // Mode de paiement sélectionné : AUCUNE présélection par défaut
  const [selectedPayment, setSelectedPayment] = useState("");

  // Gestion des erreurs de validation
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [paymentError, setPaymentError] = useState("");
  const [whatsappBranchError, setWhatsappBranchError] = useState("");
  const [isOrderSubmitted, setIsOrderSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [serverOrder, setServerOrder] = useState<ServerOrder | null>(null);

  // Réinitialisation complète du parcours de commande
  const resetCheckoutForm = useCallback(() => {
    setStep("cart");
    setOrderMode(null);
    setCustomerName("");
    setCustomerPhone("");
    setTableNumber("");
    setDeliveryZoneId("");
    setDeliveryAddress("");
    setPickupTime("");
    setInstructions("");
    setSelectedPayment("");
    setFormErrors({});
    setPaymentError("");
    setWhatsappBranchError("");
    setIsOrderSubmitted(false);
    setIsSubmitting(false);
    setSubmitError("");
    setServerOrder(null);
  }, []);

  // Déterminer la branche principale de commande depuis les articles du panier
  const primaryBranchId = normalizeBranchId(items[0]?.branch?.id || items[0]?.branch?.name) || "balbala_11";
  const primaryBranch =
    BRANCHES.find((b) => b.id === primaryBranchId) || BRANCHES[1]; // BALBALA 11 par défaut

  // Vérifier si le panier contient des articles de branches différentes
  const uniqueBranches = Array.from(
    new Set(
      items
        .map((it) => normalizeBranchId(it.branch?.id || it.branch?.name))
        .filter(Boolean)
    )
  );
  const hasMixedBranches = uniqueBranches.length > 1;

  // Zones de livraison disponibles filtrées par la branche du panier
  const availableDeliveryZones = getDeliveryZonesByBranch(primaryBranchId);

  // Zone sélectionnée actuelle
  const selectedZone = availableDeliveryZones.find((z) => z.id === deliveryZoneId);

  // Frais de livraison calculés (avec gratuité de 11h à 15h pour EINGUELLA)
  const deliveryFee =
    orderMode === "livraison" && selectedZone ? getCalculatedDeliveryFee(selectedZone) : 0;
  const isEinguellaFreeNow =
    primaryBranchId === "einguella" && isEinguellaFreeDeliveryTime();
  const finalTotal = subtotal + deliveryFee;

  // Repositionner automatiquement le défilement tout en haut à chaque changement d'étape
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [step]);

  // Si le panier est vidé (à 0 article), réinitialiser tout le parcours pour la prochaine commande.
  // (Ajustement d'état pendant le rendu, recommandé par React plutôt qu'un effet.)
  // Remarque : une zone qui n'appartient pas à la branche du panier est simplement ignorée
  // (selectedZone vaut alors undefined), sans effet de réinitialisation.
  const [prevItemCount, setPrevItemCount] = useState(items.length);
  if (prevItemCount !== items.length) {
    setPrevItemCount(items.length);
    if (items.length === 0) {
      resetCheckoutForm();
    }
  }

  // Fermeture contrôlée du tiroir : si la commande vient d'être envoyée, vider et tout réinitialiser
  const handleCloseDrawer = useCallback(() => {
    if (isOrderSubmitted) {
      if (typeof window !== "undefined") {
        sessionStorage.removeItem(ORDER_SENT_KEY);
      }
      clearCart();
      resetCheckoutForm();
    } else {
      setStep("cart");
      setFormErrors({});
      setPaymentError("");
      setWhatsappBranchError("");
    }
    setIsCartOpen(false);
  }, [isOrderSubmitted, clearCart, resetCheckoutForm, setIsCartOpen]);

  // Bloquer le scroll de la page lorsque le panier est ouvert
  useEffect(() => {
    if (isCartOpen) {
      document.body.style.overflow = "hidden";
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: "instant" });
      }
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isCartOpen]);

  if (!isCartOpen) return null;

  // Navigation contrôlée avec réinitialisation du défilement
  const navigateToStep = (newStep: "cart" | "mode" | "summary") => {
    setStep(newStep);
    setFormErrors({});
    setPaymentError("");
    setWhatsappBranchError("");
    setSubmitError("");
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  // Validation stricte du formulaire de mode de commande
  const validateModeForm = () => {
    const errors: Record<string, string> = {};

    if (!orderMode) {
      errors.orderMode = "Veuillez choisir un mode de commande ci-dessus";
      setFormErrors(errors);
      return false;
    }

    // Validation stricte du téléphone : exactement 8 chiffres, commençant impérativement par 77
    const cleanPhone = customerPhone.replace(/\s+/g, "").trim();
    if (!cleanPhone) {
      errors.phone = "Veuillez saisir votre numéro de téléphone";
    } else if (!/^77\d{6}$/.test(cleanPhone)) {
      errors.phone = "Le numéro doit comporter exactement 8 chiffres et commencer par 77 (ex: 77123456)";
    }

    // Validation par mode
    if (orderMode === "sur_place") {
      const cleanTable = tableNumber.trim();
      if (!cleanTable) {
        errors.tableNumber = "Veuillez indiquer votre numéro de table";
      } else if (!/^\d+$/.test(cleanTable)) {
        errors.tableNumber = "Le numéro de table doit contenir uniquement des chiffres";
      }
    } else if (orderMode === "livraison") {
      if (!selectedZone) {
        errors.deliveryZone = "Veuillez sélectionner votre zone de livraison";
      }
      if (!deliveryAddress.trim()) {
        errors.deliveryAddress = "Veuillez préciser votre adresse exacte ou repère de livraison";
      }
    } else if (orderMode === "en_route") {
      if (!pickupTime) {
        errors.pickupTime = "Veuillez sélectionner une heure de récupération";
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Passer à l'étape récapitulatif
  const handleProceedToSummary = () => {
    if (validateModeForm()) {
      navigateToStep("summary");
    }
  };

  // Confirmation finale : enregistrement de la commande (prix certifiés par le serveur),
  // puis envoi par WhatsApp vers la bonne branche
  const handleConfirmAndSendWhatsApp = async () => {
    if (items.length === 0 || isSubmitting) return;
    setSubmitError("");

    // 1. Vérification finale anti-mélange de branches avant d'ouvrir WhatsApp
    const branchIds = Array.from(
      new Set(
        items
          .map((it) => normalizeBranchId(it.branch?.id || it.branch?.name))
          .filter(Boolean)
      )
    );
    if (branchIds.length > 1) {
      setWhatsappBranchError(
        "La commande ne peut pas contenir des articles de restaurants différents. Veuillez supprimer la commande d'une autre branche dans votre panier avant d'envoyer."
      );
      return;
    }
    setWhatsappBranchError("");

    // 2. Validation stricte du moyen de paiement
    if (!selectedPayment) {
      setPaymentError("Veuillez sélectionner un moyen de paiement avant d'envoyer votre commande.");
      return;
    }
    setPaymentError("");

    const paymentObj = PAYMENT_METHODS.find((p) => p.id === selectedPayment);
    if (!paymentObj) {
      setPaymentError("Moyen de paiement invalide.");
      return;
    }

    // Déterminer le numéro WhatsApp officiel de la branche concernée
    const targetPhone = primaryBranch.whatsappPhone;
    const cleanPhone = customerPhone.replace(/\s+/g, "").trim();

    // La fenêtre est ouverte immédiatement (pendant le clic) pour ne pas être bloquée
    // par le navigateur, puis redirigée vers WhatsApp une fois la commande enregistrée.
    const waWindow = window.open("", "_blank");
    if (waWindow) waWindow.opener = null;

    setIsSubmitting(true);

    // 1 bis. Enregistrement de la commande en base : le serveur recalcule tous les prix
    let certified: ServerOrder | null = null;
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await createClient().rpc("create_order_with_items", {
          p_restaurant_id: RESTAURANT_ID,
          p_customer_name: customerName.trim(),
          p_customer_phone: cleanPhone,
          p_mode: orderMode ?? "sur_place",
          p_items: items.map((item) => ({
            product_id: item.product.id,
            quantity: item.quantity,
            selected_options: item.selectedOptions.map((opt) => ({
              optionId: opt.optionId,
              name: opt.name,
              quantity: opt.quantity,
            })),
          })),
          p_table_number: orderMode === "sur_place" ? tableNumber.trim() : null,
          p_delivery_zone: orderMode === "livraison" ? selectedZone?.id ?? null : null,
          p_delivery_address: orderMode === "livraison" ? deliveryAddress.trim() : null,
          p_pickup_time: orderMode === "en_route" ? pickupTime : null,
          p_payment_method: selectedPayment,
          p_instructions: instructions.trim() || null,
          p_branch: primaryBranch.id,
        });

        if (error) {
          // P0001 = refus métier explicite du serveur (produit épuisé, option invalide, zone non desservie…)
          if (error.code === "P0001") {
            waWindow?.close();
            setSubmitError(error.message);
            setIsSubmitting(false);
            return;
          }
          // Panne technique : la commande part quand même par WhatsApp (canal principal)
          console.warn("Enregistrement de la commande impossible, envoi WhatsApp seul :", error.message);
        } else {
          certified = parseServerOrder(data);
          setServerOrder(certified);
        }
      } catch (err) {
        console.warn("Enregistrement de la commande impossible, envoi WhatsApp seul :", err);
      }
    }

    const finalSubtotal = certified?.subtotal ?? subtotal;
    const finalDeliveryFee = certified?.deliveryFee ?? deliveryFee;
    const totalToPay = certified?.total ?? finalTotal;

    let message = "🍔 *NAAN STOP DJIBOUTI - NOUVELLE COMMANDE*\n";
    message += "═══════════════════════════\n";
    if (certified) {
      message += `🧾 *RÉFÉRENCE :* #${certified.reference}\n`;
    }
    message += `📍 *BRANCHE DE COMMANDE :* *${primaryBranch.name}*\n`;
    message += `📞 *WhatsApp Branche :* ${primaryBranch.displayPhone}\n`;
    message += "═══════════════════════════\n\n";

    // Informations Client
    message += "👤 *INFORMATIONS CLIENT*\n";
    message += `• *Nom :* ${customerName.trim() ? customerName.trim() : "Non précisé"}\n`;
    message += `• *Téléphone :* +253 ${cleanPhone}\n\n`;

    // Mode de commande
    message += "📍 *MODE DE COMMANDE*\n";
    if (orderMode === "sur_place") {
      message += "• *Mode :* Sur place 🍽️\n";
      message += `• *Numéro de table :* Table N° ${tableNumber.trim()}\n`;
    } else if (orderMode === "livraison") {
      message += "• *Mode :* Livraison 🛵\n";
      message += `• *Zone de livraison :* ${selectedZone?.name || "Non précisée"}\n`;
      message += `• *Adresse exacte :* ${deliveryAddress.trim()}\n`;
      if (finalDeliveryFee === 0) {
        message += `• *Frais de livraison :* GRATUIT (Offre spéciale EINGUELLA 11h-15h) 🎉\n`;
      } else {
        message += `• *Frais de livraison :* ${finalDeliveryFee.toLocaleString("fr-FR")} FDJ\n`;
      }
    } else {
      message += "• *Mode :* À emporter 🥡\n";
      message += `• *Heure de retrait souhaitée :* ${pickupTime}\n`;
    }
    message += "\n";

    // Liste complète des produits commandés & personnalisations (sans prix entre parenthèses à côté des variantes)
    message += "🛍️ *DÉTAIL DES ARTICLES COMMANDÉS*\n";
    message += "───────────────────────────\n";
    items.forEach((item, index) => {
      message += `${index + 1}. *${item.product.name}* (Quantité : ${item.quantity})\n`;
      message += `   📍 *Préparation :* ${item.branch.name}\n`;

      if (item.selectedOptions && item.selectedOptions.length > 0) {
        const groupedOptions = item.selectedOptions.reduce((acc, opt) => {
          const group = opt.groupTitle || "Options / Suppléments";
          if (!acc[group]) acc[group] = [];
          const optStr = `${opt.name}${opt.quantity > 1 ? ` x${opt.quantity}` : ""}`;
          acc[group].push(optStr);
          return acc;
        }, {} as Record<string, string[]>);

        Object.entries(groupedOptions).forEach(([groupTitle, opts]) => {
          message += `   ▫️ *${groupTitle} :* ${opts.join(", ")}\n`;
        });
      }

      const itemTotal = certified?.itemTotals[index] ?? item.totalPrice;
      message += `   💰 *Sous-total article :* ${itemTotal.toLocaleString("fr-FR")} FDJ\n\n`;
    });

    // Instructions particulières & allergies
    if (instructions.trim()) {
      message += "📝 *INSTRUCTIONS PARTICULIÈRES & ALLERGIES*\n";
      message += `• ${instructions.trim()}\n\n`;
    }

    // Récapitulatif financier & paiement
    message += "💳 *PAIEMENT & MONTANT TOTAL*\n";
    message += "───────────────────────────\n";
    message += `• *Sous-total des produits :* ${finalSubtotal.toLocaleString("fr-FR")} FDJ\n`;
    if (orderMode === "livraison") {
      if (finalDeliveryFee === 0) {
        message += `• *Frais de livraison (${selectedZone?.name}) :* 0 FDJ (GRATUIT)\n`;
      } else {
        message += `• *Frais de livraison (${selectedZone?.name}) :* ${finalDeliveryFee.toLocaleString("fr-FR")} FDJ\n`;
      }
    }
    message += `• *MONTANT TOTAL À RÉGLER :* *${totalToPay.toLocaleString("fr-FR")} FDJ*\n`;
    message += `• *Moyen de paiement choisi :* *${paymentObj.name}* (${paymentObj.desc})\n\n`;

    message += "═══════════════════════════\n";
    message += "Merci de bien vouloir confirmer la prise en charge de ma commande ! 🙏";

    // Marquer la commande comme envoyée pour garantir un redémarrage propre si la page se recharge au retour de WhatsApp
    sessionStorage.setItem(ORDER_SENT_KEY, "1");

    const whatsappUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(message)}`;
    if (waWindow && !waWindow.closed) {
      waWindow.location.href = whatsappUrl;
    } else {
      // Fenêtre bloquée par le navigateur : ouverture dans l'onglet courant
      window.location.assign(whatsappUrl);
    }

    setIsSubmitting(false);
    setIsOrderSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-200">
      {/* Fond sombre */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={handleCloseDrawer}
      />

      {/* Panneau latéral coulissant */}
      <div className="relative w-full max-w-lg bg-surface text-foreground shadow-2xl border-l border-border h-[100dvh] flex flex-col z-10 animate-in slide-in-from-right duration-300">
        
        {/* ===================== EN-TÊTE DU TIROIR ===================== */}
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-surface-hover/30 shrink-0">
          <div className="flex items-center gap-3">
            {step !== "cart" && !isOrderSubmitted && (
              <button
                type="button"
                onClick={() => navigateToStep(step === "summary" ? "mode" : "cart")}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center p-1.5 rounded-xl hover:bg-surface-hover text-muted hover:text-foreground transition-colors mr-1 cursor-pointer touch-manipulation select-none"
                aria-label="Retour"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}

            <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-950/60 text-primary-600 flex items-center justify-center font-bold shrink-0">
              {step === "cart" ? (
                <ShoppingBag className="w-5 h-5" />
              ) : step === "mode" ? (
                <Utensils className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>

            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                {step === "cart"
                  ? "Mon Panier"
                  : step === "mode"
                  ? "Mode de commande"
                  : "Récapitulatif"}
              </h2>
              <p className="text-xs text-muted">
                {step === "cart"
                  ? `${totalItemsCount} ${totalItemsCount > 1 ? "articles" : "article"}`
                  : step === "mode"
                  ? "Choisissez comment recevoir votre commande"
                  : "Vérifiez vos choix et moyen de paiement"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {step === "cart" && items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearCart();
                  resetCheckoutForm();
                }}
                className="text-xs text-muted hover:text-red-500 transition-colors px-2 py-1 cursor-pointer"
                title="Vider le panier"
              >
                Vider
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseDrawer}
              className="p-2 rounded-full hover:bg-surface-hover transition-colors text-muted hover:text-foreground cursor-pointer"
              aria-label="Fermer le panier"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ===================== CONTENU PRINCIPAL (DÉFILEMENT GÉRÉ AVEC REF) ===================== */}
        <div 
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4"
        >
          
          {/* Avertissement branches multiples si détecté */}
          {hasMixedBranches && items.length > 0 && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                La commande ne peut pas contenir des articles de restaurants différents. Veuillez supprimer les articles d&apos;une autre branche dans votre panier.
              </span>
            </div>
          )}

          {/* ---------------- ÉTAPE 1 : LISTE DES ARTICLES ---------------- */}
          {step === "cart" && (
            <>
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                  <div className="w-20 h-20 rounded-full bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center shadow-inner">
                    <ShoppingBag className="w-10 h-10" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">
                      Votre panier est vide
                    </h3>
                    <p className="text-sm text-muted mt-1 max-w-xs">
                      Ajoutez de savoureux burgers, tacos et boissons depuis notre menu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseDrawer();
                      const menuEl = document.getElementById("menu");
                      if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm shadow-md transition-all cursor-pointer"
                  >
                    <span>Découvrir le menu</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className="bg-surface-hover/50 border border-border rounded-2xl p-3.5 flex flex-col gap-3 transition-all hover:border-primary-500/30"
                  >
                    <div className="flex items-start gap-3">
                      {/* Image du Produit */}
                      <div className="relative w-16 h-16 rounded-xl bg-muted/20 overflow-hidden shrink-0 border border-border pointer-events-none select-none">
                        {item.product.image_url ? (
                          <Image
                            src={item.product.image_url}
                            alt={item.product.name}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-2xl">
                            🍔
                          </div>
                        )}
                      </div>

                      {/* Infos Produit */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-foreground text-sm truncate">
                            {item.product.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="text-muted hover:text-red-500 transition-colors p-1 cursor-pointer"
                            aria-label="Supprimer l'article"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-[11px] text-primary-600 font-bold">
                          📍 {item.branch.name}
                        </p>

                        <p className="text-xs font-bold text-foreground mt-1">
                          {item.unitPrice.toLocaleString("fr-FR")} FDJ
                        </p>
                      </div>
                    </div>

                    {/* Options sélectionnées (SANS prix individuels entre parenthèses) */}
                    {item.selectedOptions && item.selectedOptions.length > 0 && (
                      <div className="bg-surface rounded-xl p-2.5 border border-border/60 text-[11px] space-y-1">
                        <div className="flex flex-wrap gap-1.5">
                          {item.selectedOptions.map((opt, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 bg-surface-hover px-2 py-0.5 rounded-md border border-border text-foreground"
                            >
                              <span>{opt.name}</span>
                              {opt.quantity > 1 && (
                                <span className="font-bold text-primary-600">
                                  x{opt.quantity}
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Sélecteur de Quantité & Sous-total */}
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <div className="flex items-center gap-2 bg-surface border border-border rounded-full p-1 shadow-sm">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, -1)}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer touch-manipulation select-none"
                          aria-label="Diminuer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-5 text-center font-bold text-xs text-foreground select-none">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer touch-manipulation select-none"
                          aria-label="Augmenter"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <span className="text-sm font-black text-primary-600">
                          {item.totalPrice.toLocaleString("fr-FR")} FDJ
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {/* ---------------- ÉTAPE 2 : CHOIX DU MODE & FORMULAIRE DYNAMIQUE ---------------- */}
          {step === "mode" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              
              {/* Sélecteur des 3 modes : AUCUNE présélection initiale */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5 mb-3">
                  <span>Choisissez votre mode de commande :</span>
                  <RequiredDot />
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  
                  {/* Option 1 : Sur place */}
                  <button
                    type="button"
                    onClick={() => {
                      setOrderMode("sur_place");
                      setFormErrors({});
                    }}
                    className={`p-3.5 rounded-2xl border text-center transition-all flex flex-col items-center gap-2 cursor-pointer ${
                      orderMode === "sur_place"
                        ? "border-primary-600 bg-primary-50 dark:bg-primary-950/40 text-primary-600 font-bold shadow-sm ring-2 ring-primary-500/20"
                        : "border-border bg-surface hover:bg-surface-hover text-muted hover:text-foreground"
                    }`}
                  >
                    <Utensils className="w-5 h-5" />
                    <span className="text-xs sm:text-sm font-semibold">Sur place</span>
                  </button>

                  {/* Option 2 : Livraison */}
                  <button
                    type="button"
                    onClick={() => {
                      setOrderMode("livraison");
                      setFormErrors({});
                    }}
                    className={`p-3.5 rounded-2xl border text-center transition-all flex flex-col items-center gap-2 cursor-pointer ${
                      orderMode === "livraison"
                        ? "border-primary-600 bg-primary-50 dark:bg-primary-950/40 text-primary-600 font-bold shadow-sm ring-2 ring-primary-500/20"
                        : "border-border bg-surface hover:bg-surface-hover text-muted hover:text-foreground"
                    }`}
                  >
                    <Bike className="w-5 h-5" />
                    <span className="text-xs sm:text-sm font-semibold">Livraison</span>
                  </button>

                  {/* Option 3 : À emporter */}
                  <button
                    type="button"
                    onClick={() => {
                      setOrderMode("en_route");
                      setFormErrors({});
                    }}
                    className={`p-3.5 rounded-2xl border text-center transition-all flex flex-col items-center gap-2 cursor-pointer ${
                      orderMode === "en_route"
                        ? "border-primary-600 bg-primary-50 dark:bg-primary-950/40 text-primary-600 font-bold shadow-sm ring-2 ring-primary-500/20"
                        : "border-border bg-surface hover:bg-surface-hover text-muted hover:text-foreground"
                    }`}
                  >
                    <Package className="w-5 h-5" />
                    <span className="text-xs sm:text-sm font-semibold">À emporter</span>
                  </button>

                </div>

                {formErrors.orderMode && (
                  <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{formErrors.orderMode}</span>
                  </p>
                )}
              </div>

              {/* Si aucun mode n'est sélectionné : message d'invite clair, AUCUN champ affiché */}
              {!orderMode && (
                <div className="bg-surface-hover/50 border border-dashed border-border rounded-2xl p-6 text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center mx-auto">
                    <Utensils className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground">
                    Sélectionnez comment recevoir vos plats
                  </h4>
                  <p className="text-xs text-muted max-w-xs mx-auto">
                    Cliquez sur <strong>Sur place</strong>, <strong>Livraison</strong> ou <strong>À emporter</strong> ci-dessus pour afficher le formulaire correspondant.
                  </p>
                </div>
              )}

              {/* Formulaire dynamique affiché UNIQUEMENT après sélection d'un mode */}
              {orderMode && (
                <div className="bg-surface-hover/40 border border-border rounded-2xl p-4 sm:p-5 space-y-4 animate-in fade-in duration-200">
                  
                  {/* ================= 1. FORMULAIRE SUR PLACE ================= */}
                  {orderMode === "sur_place" && (
                    <>
                      <div className="flex items-center gap-2 pb-2 border-b border-border text-primary-600 font-bold text-sm">
                        <Utensils className="w-4 h-4" />
                        <span>Commande à table — Restaurant {primaryBranch.name}</span>
                      </div>

                      {/* Nom du client (facultatif) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>Votre nom (facultatif)</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder="Ex: Mohamed"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>

                      {/* Numéro de téléphone (8 chiffres commençant par 77) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-muted" />
                            <span>Numéro de téléphone</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(77XXXXXX)</span>
                        </label>
                        <input
                          type="tel"
                          autoComplete="off"
                          placeholder="Ex: 77 12 34 56"
                          maxLength={12}
                          value={customerPhone}
                          onChange={(e) => {
                            setCustomerPhone(e.target.value);
                            if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                            formErrors.phone ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        />
                        {formErrors.phone && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.phone}</span>
                          </p>
                        )}
                      </div>

                      {/* Numéro de table (chiffres uniquement) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="flex items-center gap-1.5">
                            <span>Numéro de table</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(chiffres)</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          inputMode="numeric"
                          placeholder="Ex: 4"
                          value={tableNumber}
                          onChange={(e) => {
                            setTableNumber(e.target.value);
                            if (formErrors.tableNumber) setFormErrors((prev) => ({ ...prev, tableNumber: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                            formErrors.tableNumber ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        />
                        {formErrors.tableNumber && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.tableNumber}</span>
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* ================= 2. FORMULAIRE LIVRAISON ================= */}
                  {orderMode === "livraison" && (
                    <>
                      <div className="flex items-center justify-between pb-2 border-b border-border text-primary-600 font-bold text-sm">
                        <div className="flex items-center gap-2">
                          <Bike className="w-4 h-4" />
                          <span>Livraison à domicile — Branche {primaryBranch.name}</span>
                        </div>
                        {isEinguellaFreeNow && (
                          <span className="text-[10px] bg-emerald-600 text-white font-black px-2 py-0.5 rounded-full animate-pulse">
                            OFFRE MIDI : LIVRAISON GRATUITE !
                          </span>
                        )}
                      </div>

                      {/* Nom (facultatif) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>Votre nom (facultatif)</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder="Ex: Ahmed"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>

                      {/* Numéro de téléphone (8 chiffres commençant par 77) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-muted" />
                            <span>Numéro de téléphone</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(77XXXXXX)</span>
                        </label>
                        <input
                          type="tel"
                          autoComplete="off"
                          placeholder="Ex: 77 00 00 00"
                          maxLength={12}
                          value={customerPhone}
                          onChange={(e) => {
                            setCustomerPhone(e.target.value);
                            if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                            formErrors.phone ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        />
                        {formErrors.phone && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.phone}</span>
                          </p>
                        )}
                      </div>

                      {/* Zone de livraison (AUCUNE présélection automatique) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-primary-600" />
                            <span>Zone de livraison desservie</span>
                            <RequiredDot />
                          </span>
                          {selectedZone && (
                            <span className="text-[11px] text-primary-600 font-bold">
                              {isEinguellaFreeNow
                                ? "GRATUIT (11h-15h)"
                                : `+${selectedZone.price} FDJ`}
                            </span>
                          )}
                        </label>
                        <select
                          value={deliveryZoneId}
                          onChange={(e) => {
                            setDeliveryZoneId(e.target.value);
                            if (formErrors.deliveryZone) setFormErrors((prev) => ({ ...prev, deliveryZone: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer ${
                            formErrors.deliveryZone ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        >
                          <option value="">-- Sélectionnez votre zone de livraison --</option>
                          {availableDeliveryZones.map((zone) => {
                            const fee = getCalculatedDeliveryFee(zone);
                            return (
                              <option key={zone.id} value={zone.id}>
                                {zone.name} — {fee === 0 ? "GRATUIT" : `${fee} FDJ`} ({zone.estimatedTime})
                              </option>
                            );
                          })}
                        </select>
                        {formErrors.deliveryZone && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.deliveryZone}</span>
                          </p>
                        )}
                        <p className="text-[11px] text-muted mt-1">
                          📍 Zones desservies par la branche <strong>{primaryBranch.name}</strong>.
                        </p>
                      </div>

                      {/* Adresse de livraison précise */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <span>Adresse ou repère précis</span>
                          <RequiredDot />
                        </label>
                        <textarea
                          rows={2}
                          autoComplete="off"
                          placeholder="Précisez l'avenue, le quartier, le bâtiment ou un repère (ex: Avenue 13, face à la pharmacie)"
                          value={deliveryAddress}
                          onChange={(e) => {
                            setDeliveryAddress(e.target.value);
                            if (formErrors.deliveryAddress) setFormErrors((prev) => ({ ...prev, deliveryAddress: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none ${
                            formErrors.deliveryAddress ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        />
                        {formErrors.deliveryAddress && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.deliveryAddress}</span>
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* ================= 3. FORMULAIRE À EMPORTER ================= */}
                  {orderMode === "en_route" && (
                    <>
                      <div className="flex items-center gap-2 pb-2 border-b border-border text-primary-600 font-bold text-sm">
                        <Package className="w-4 h-4" />
                        <span>Commande à emporter — Comptoir {primaryBranch.name}</span>
                      </div>

                      {/* Nom (facultatif) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>Votre nom (facultatif)</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder="Ex: Youssouf"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>

                      {/* Numéro de téléphone (8 chiffres commençant par 77) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-muted" />
                            <span>Numéro de téléphone</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(77XXXXXX)</span>
                        </label>
                        <input
                          type="tel"
                          autoComplete="off"
                          placeholder="Ex: 77 88 99 00"
                          maxLength={12}
                          value={customerPhone}
                          onChange={(e) => {
                            setCustomerPhone(e.target.value);
                            if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                            formErrors.phone ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        />
                        {formErrors.phone && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.phone}</span>
                          </p>
                        )}
                      </div>

                      {/* Heure de récupération souhaitée (AUCUNE présélection) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <Clock className="w-3.5 h-3.5 text-muted" />
                          <span>Heure de récupération souhaitée</span>
                          <RequiredDot />
                        </label>
                        <select
                          value={pickupTime}
                          onChange={(e) => {
                            setPickupTime(e.target.value);
                            if (formErrors.pickupTime) setFormErrors((prev) => ({ ...prev, pickupTime: "" }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer ${
                            formErrors.pickupTime ? "border-red-500 ring-1 ring-red-500" : "border-border"
                          }`}
                        >
                          <option value="">-- Sélectionnez l&apos;heure de retrait --</option>
                          <option value="Au plus vite (~15-20 min)">Au plus vite (~15-20 min)</option>
                          <option value="Dans 30 minutes">Dans 30 minutes</option>
                          <option value="Dans 45 minutes">Dans 45 minutes</option>
                          <option value="Dans 1 heure">Dans 1 heure</option>
                          <option value="Heure spécifique (préciser en note)">Heure spécifique (préciser en note)</option>
                        </select>
                        {formErrors.pickupTime && (
                          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{formErrors.pickupTime}</span>
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* Instructions pour le restaurant */}
                  <div className="pt-2 border-t border-border/60">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                      <FileText className="w-3.5 h-3.5 text-muted" />
                      <span>Instructions pour le restaurant (facultatif)</span>
                    </label>
                    <textarea
                      rows={2}
                      autoComplete="off"
                      placeholder="Préférences alimentaires, sans piment, allergies, sauces à part..."
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                    />
                  </div>

                </div>
              )}

            </div>
          )}

          {/* ---------------- ÉTAPE 3 : RÉCAPITULATIF, MODE DE PAIEMENT & CONFIRMATION ---------------- */}
          {step === "summary" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              
              {/* Carte Récapitulative du Mode & Branche */}
              <div className="bg-primary-50/70 dark:bg-primary-950/40 border border-primary-500/30 rounded-2xl p-4">
                <div className="flex items-center justify-between text-primary-600 font-bold text-sm">
                  <div className="flex items-center gap-2">
                    {orderMode === "sur_place" ? (
                      <Utensils className="w-4 h-4" />
                    ) : orderMode === "livraison" ? (
                      <Bike className="w-4 h-4" />
                    ) : (
                      <Package className="w-4 h-4" />
                    )}
                    <span>
                      {orderMode === "sur_place"
                        ? "Commande Sur place"
                        : orderMode === "livraison"
                        ? "Commande en Livraison"
                        : "Commande À emporter"}
                    </span>
                  </div>
                  <span className="text-xs bg-primary-600 text-white font-bold px-2.5 py-0.5 rounded-full">
                    Branche {primaryBranch.name}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs text-foreground/90">
                  {orderMode === "sur_place" && (
                    <p>
                      <strong>Table :</strong> Table N° {tableNumber}
                    </p>
                  )}
                  {orderMode === "livraison" && (
                    <>
                      <p>
                        <strong>Zone :</strong> {selectedZone?.name}{" "}
                        {isEinguellaFreeNow ? "(GRATUIT)" : `(+${deliveryFee} FDJ)`}
                      </p>
                      <p>
                        <strong>Adresse :</strong> {deliveryAddress}
                      </p>
                    </>
                  )}
                  {orderMode === "en_route" && (
                    <p>
                      <strong>Heure de retrait :</strong> {pickupTime}
                    </p>
                  )}
                  <p>
                    <strong>Téléphone :</strong> +253 {customerPhone.replace(/\s+/g, "").trim()}
                  </p>
                  {customerName && (
                    <p>
                      <strong>Nom :</strong> {customerName}
                    </p>
                  )}
                  <p>
                    <strong>Destination WhatsApp :</strong> {primaryBranch.displayPhone}
                  </p>
                  {instructions && (
                    <p className="text-muted pt-1 border-t border-border/40 mt-1">
                      <em>Note :</em> {instructions}
                    </p>
                  )}
                </div>
              </div>

              {/* Liste des Plats Commandés */}
              <div className="bg-surface-hover/40 border border-border rounded-2xl p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  Plats commandés ({totalItemsCount}) :
                </p>
                <div className="divide-y divide-border/60">
                  {items.map((item) => (
                    <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex justify-between gap-3 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-foreground">
                          {item.quantity} × {item.product.name}
                        </p>
                        {item.selectedOptions && item.selectedOptions.length > 0 && (
                          <p className="text-muted text-[11px] truncate">
                            {item.selectedOptions
                              .map((o) => `${o.name}${o.quantity > 1 ? ` x${o.quantity}` : ""}`)
                              .join(", ")}
                          </p>
                        )}
                        <p className="text-primary-600 text-[10px] font-semibold">📍 {item.branch.name}</p>
                      </div>
                      <span className="font-bold text-foreground shrink-0">
                        {item.totalPrice.toLocaleString("fr-FR")} FDJ
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* ===================== SECTION MODE DE PAIEMENT (AUCUNE PRÉSÉLECTION) ===================== */}
              <div className="bg-surface-hover/40 border border-border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-primary-600" />
                    <span>Mode de paiement</span>
                    <RequiredDot />
                  </label>
                  {selectedPayment && (
                    <span className="text-xs font-bold text-primary-600">
                      {PAYMENT_METHODS.find((p) => p.id === selectedPayment)?.name}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-muted">
                  Sélectionnez le moyen de paiement local que vous utiliserez :
                </p>

                {/* Message d'erreur si l'utilisateur essaie d'envoyer sans choisir un moyen de paiement */}
                {paymentError && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2 animate-in shake">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{paymentError}</span>
                  </div>
                )}

                {/* Grille responsive : 2 colonnes de carrés cliquables */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {PAYMENT_METHODS.map((method) => {
                    const isSelected = selectedPayment === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => {
                          setSelectedPayment(method.id);
                          setPaymentError("");
                        }}
                        className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between min-h-[82px] relative cursor-pointer group ${
                          isSelected
                            ? "border-primary-600 bg-primary-50/80 dark:bg-primary-950/50 shadow-md ring-2 ring-primary-500/20 text-primary-600"
                            : "border-border bg-surface hover:bg-surface-hover hover:border-primary-500/40 text-foreground"
                        }`}
                      >
                        {/* En-tête du carré avec badge et coche de sélection */}
                        <div className="flex items-center justify-between w-full">
                          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                            isSelected
                              ? "bg-primary-600 text-white"
                              : "bg-surface-hover border border-border text-muted"
                          }`}>
                            {method.badge}
                          </span>

                          <div className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                            isSelected
                              ? "bg-primary-600 border-primary-600 text-white"
                              : "border-border bg-surface group-hover:border-primary-400"
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>

                        {/* Nom du moyen de paiement */}
                        <div className="mt-2">
                          <p className={`font-black text-sm sm:text-base leading-tight ${
                            isSelected ? "text-primary-600" : "text-foreground"
                          }`}>
                            {method.name}
                          </p>
                          <p className="text-[10px] text-muted truncate mt-0.5">
                            {method.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Note explicative */}
                <p className="text-[11px] text-muted pt-1">
                  ℹ️ Le règlement s&apos;effectuera via votre application mobile habituelle lors de la livraison ou au comptoir.
                </p>
              </div>

              {/* Erreur bloquante anti-mélange de branches sur WhatsApp */}
              {whatsappBranchError && (
                <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold flex items-start gap-2 animate-in zoom-in-95">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{whatsappBranchError}</span>
                </div>
              )}

              {/* Refus du serveur (produit épuisé, option invalide, zone non desservie…) */}
              {submitError && (
                <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold flex items-start gap-2 animate-in zoom-in-95">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {submitError}
                    <span className="block font-normal mt-1">
                      Modifiez votre panier puis réessayez.
                    </span>
                  </span>
                </div>
              )}

              {/* Message de succès après confirmation */}
              {isOrderSubmitted && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm space-y-2 animate-in zoom-in-95">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Commande transmise vers WhatsApp ({primaryBranch.name}) !</span>
                  </div>
                  {serverOrder && (
                    <p className="text-xs font-bold">
                      Référence de commande : #{serverOrder.reference}
                    </p>
                  )}
                  <p className="text-xs text-muted">
                    L&apos;équipe NAAN STOP {primaryBranch.name} va valider votre commande dans les plus brefs délais.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        sessionStorage.removeItem(ORDER_SENT_KEY);
                      }
                      clearCart();
                      resetCheckoutForm();
                      setIsCartOpen(false);
                    }}
                    className="w-full mt-2 py-2 px-4 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    Vider le panier et terminer
                  </button>
                </div>
              )}

            </div>
          )}

        </div>

        {/* ===================== PIED DU TIROIR ===================== */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-border bg-surface-hover/50 space-y-3 shrink-0">
            
            {/* Décomposition Financière */}
            <div className="space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between text-muted">
                <span>Sous-total des produits</span>
                <span className="font-semibold text-foreground">
                  {subtotal.toLocaleString("fr-FR")} FDJ
                </span>
              </div>

              {/* Affichage des frais de livraison si mode Livraison */}
              {step !== "cart" && orderMode === "livraison" && (
                <div className="flex justify-between text-muted">
                  <span>
                    Frais de livraison {selectedZone ? `(${selectedZone.name})` : ""}
                  </span>
                  <span className="font-semibold text-primary-600">
                    {selectedZone
                      ? isEinguellaFreeNow
                        ? "0 FDJ (GRATUIT)"
                        : `+${deliveryFee.toLocaleString("fr-FR")} FDJ`
                      : "À sélectionner"}
                  </span>
                </div>
              )}

              {/* Total final */}
              <div className="flex justify-between text-base font-black text-foreground pt-2 border-t border-border">
                <span>Total à régler</span>
                <span className="text-xl text-primary-600">
                  {(step === "cart"
                    ? subtotal
                    : serverOrder?.total ?? finalTotal
                  ).toLocaleString("fr-FR")} FDJ
                </span>
              </div>
            </div>

            {/* Boutons d'action selon l'étape */}
            {step === "cart" && (
              <button
                type="button"
                onClick={() => navigateToStep("mode")}
                className="w-full py-3.5 px-6 rounded-2xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-primary-600/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                <span>PASSER LA COMMANDE</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {step === "mode" && (
              <button
                type="button"
                onClick={handleProceedToSummary}
                className="w-full py-3.5 px-6 rounded-2xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-primary-600/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                <span>VOIR LE RÉCAPITULATIF</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {step === "summary" && !isOrderSubmitted && (
              <button
                type="button"
                onClick={() => void handleConfirmAndSendWhatsApp()}
                disabled={isSubmitting}
                className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-70 disabled:cursor-wait text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-600/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <MessageCircle className="w-5 h-5 fill-current" />
                )}
                <span>
                  {isSubmitting
                    ? "Enregistrement de la commande…"
                    : `Envoyer sur WhatsApp (${primaryBranch.name})`}
                </span>
              </button>
            )}

          </div>
        )}

      </div>
    </div>
  );
}
