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
import { OrderMode, productAvailableInBranch } from "@/types";
import { useRestaurantData } from "@/lib/context/RestaurantContext";
import type { Json } from "@/types/database.types";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import {
  branchFreeWindow,
  branchServices,
  deliverableZones,
  formatMinutes,
  isFreeDeliveryNow,
  normalizeBranchSlug,
  zoneFee,
} from "@/lib/delivery";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { PAYMENT_METHODS, methodsForBranch, usesCustomPayments } from "@/lib/payments";
import { usePayments } from "@/lib/context/PaymentContext";
import { BranchPaymentGrid, PaymentMethodCard } from "@/components/cart/BranchPayments";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useI18n } from "@/lib/i18n/useI18n";
import { getDictionary, translateServerError } from "@/lib/i18n";
import { useBranchOpening } from "@/lib/useRestaurantStatus";
import { useProductSchedule } from "@/lib/useProductSchedule";
import { formatPrice } from "@/lib/currency";
import { requestInstallAfterOrder } from "@/lib/installPrompt";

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
  const { t } = useI18n();
  return (
    <span
      className="inline-block w-2 h-2 rounded-full bg-red-500 shrink-0"
      title={t.common.requiredField}
      aria-label={t.common.required}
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
  const [chosenMode, setOrderMode] = useState<OrderMode | null>(null);

  // Informations client (toujours vierges au démarrage d'une nouvelle commande)
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [tableNumber, setTableNumber] = useState("");

  // Zone de livraison : AUCUNE présélection
  const [deliveryZoneId, setDeliveryZoneId] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  // Heure de retrait : AUCUNE présélection. Valeur = numéro du choix (0, 1, 2…) : le texte est
  // affiché dans la langue du visiteur et envoyé au restaurant dans la sienne.
  const [pickupTime, setPickupTime] = useState("");
  const [instructions, setInstructions] = useState("");

  // Mode de paiement sélectionné : AUCUNE présélection par défaut
  const [selectedPayment, setSelectedPayment] = useState("");
  // V5.14 : incrémenté à chaque choix d'une méthode → la carte d'informations défile à l'écran
  const [paymentScrollSignal, setPaymentScrollSignal] = useState(0);

  // Gestion des erreurs de validation
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [paymentError, setPaymentError] = useState("");
  const [whatsappBranchError, setWhatsappBranchError] = useState("");
  const [isOrderSubmitted, setIsOrderSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [serverOrder, setServerOrder] = useState<ServerOrder | null>(null);
  const { settings: siteSettings } = useSiteSettings();
  const { t, price, language } = useI18n();
  // Message WhatsApp envoyé au restaurant : toujours dans la langue par défaut du restaurant,
  // quelle que soit la langue choisie par le visiteur.
  const restaurantT = getDictionary(siteSettings.language);
  const w = restaurantT.whatsapp;
  const wPrice = (amount: number) => formatPrice(amount, siteSettings.currency, siteSettings.language);
  const restaurantPickupTime = pickupTime === "" ? "" : restaurantT.cart.pickupOptions[Number(pickupTime)] ?? "";
  const { branches, zones, freeDeliveryEnabled } = useDelivery();

  // Branche de la commande (celle du premier article ; un panier ne contient qu'une seule branche).
  // Branches et zones viennent de Paramètres → Livraison (Supabase), jamais d'une liste codée en dur.
  const cartBranchId = normalizeBranchSlug(items[0]?.branch?.id || items[0]?.branch?.name);
  const liveBranch = branches.find((b) => b.id === cartBranchId && b.isActive) ?? null;
  const branchUnavailable = items.length > 0 && !liveBranch;
  const primaryBranch = liveBranch ?? {
    id: cartBranchId,
    name: items[0]?.branch?.name ?? "",
    whatsappPhone: "",
    displayPhone: "",
  };

  // Vérifier si le panier contient des articles de branches différentes
  const uniqueBranches = Array.from(
    new Set(items.map((it) => normalizeBranchSlug(it.branch?.id || it.branch?.name)).filter(Boolean))
  );
  const hasMixedBranches = uniqueBranches.length > 1;

  // V5.14 : articles dont le produit n'est (plus) disponible dans la branche du panier
  // (contrôlé avec le menu à jour ; le serveur refuse de toute façon la commande)
  const { products: liveProducts } = useRestaurantData();
  const branchBlockedNames = Array.from(
    new Set(
      items
        .filter((it) => {
          const live = liveProducts.find((p) => p.id === it.product.id);
          return Boolean(live && cartBranchId && !productAvailableInBranch(live, cartBranchId));
        })
        .map((it) => it.product.name)
    )
  );
  // V5.15 : branche du panier fermée (horaires par branche) → commande bloquée jusqu'à sa réouverture
  // (recalculé automatiquement ; le serveur refait le même contrôle)
  const branchOpening = useBranchOpening();
  const branchClosedNow = items.length > 0 && liveBranch !== null && !branchOpening(liveBranch.id).open;
  // V5.16 : articles hors de leurs horaires de disponibilité (même contrôle côté serveur)
  const productSchedule = useProductSchedule();
  const outsideScheduleNames = Array.from(
    new Set(
      items.flatMap((it) => {
        const live = liveProducts.find((p) => p.id === it.product.id);
        if (!live || productSchedule.openingIn(live, cartBranchId).open) return [];
        return [`${live.name} (${productSchedule.labelIn(live, cartBranchId)})`];
      })
    )
  );
  const branchBlockedMessage = branchClosedNow
    ? t.cart.branchClosed(primaryBranch.name)
    : branchBlockedNames.length > 0
      ? t.cart.itemsUnavailableInBranch(branchBlockedNames.join(", "), primaryBranch.name)
      : outsideScheduleNames.length > 0
        ? t.cart.itemsOutsideSchedule(outsideScheduleNames.join(", "))
        : "";

  // Moyens de paiement : dès que le restaurant a configuré ses méthodes (Administration → Paiements),
  // seules celles de la branche du panier sont proposées ; jamais celles d'une autre branche.
  const { methods: paymentMethods } = usePayments();
  const customPayments = usesCustomPayments(paymentMethods);
  const branchPayments = customPayments ? methodsForBranch(paymentMethods, liveBranch?.id) : [];
  const selectedCustomPayment = branchPayments.find((m) => m.id === selectedPayment) ?? null;
  const selectedPaymentLabel = customPayments
    ? selectedCustomPayment?.name
    : PAYMENT_METHODS.find((p) => p.id === selectedPayment)?.name;

  // Zones proposées : uniquement celles de la branche du panier, si sa livraison est activée
  const availableDeliveryZones = deliverableZones(liveBranch, zones);
  const branchDeliveryAvailable = availableDeliveryZones.length > 0;

  // Zone sélectionnée actuelle (une zone d'une autre branche n'est jamais retenue)
  const selectedZone = availableDeliveryZones.find((z) => z.id === deliveryZoneId);

  // Modes de commande de LA branche du panier (Paramètres → Entreprise → Options de service, V5.12).
  // Un mode désactivé pour cette branche n'est ni affiché ni utilisable (le serveur le refuse aussi).
  // La livraison exige en plus au moins une zone pour cette branche (Paramètres → Livraison).
  const services = branchServices(liveBranch);
  const enabledModes: OrderMode[] = [
    ...(services.dineIn ? (["sur_place"] as const) : []),
    ...(services.delivery && branchDeliveryAvailable ? (["livraison"] as const) : []),
    ...(services.takeaway ? (["en_route"] as const) : []),
  ];
  const orderMode = chosenMode && enabledModes.includes(chosenMode) ? chosenMode : null;
  const noModeAvailable = enabledModes.length === 0;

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

  // Livraison gratuite de la branche du panier (Paramètres → Livraison → Livraison gratuite),
  // évaluée à l'heure du restaurant. Le serveur refait le même calcul et fait foi.
  const freeWindow = branchFreeWindow(liveBranch, freeDeliveryEnabled);
  const branchHasFreeOfferNow = branchDeliveryAvailable && isFreeDeliveryNow(freeWindow, siteSettings.timezone);
  const freeStart = freeWindow ? formatMinutes(freeWindow.start) : "";
  const freeEnd = freeWindow ? formatMinutes(freeWindow.end) : "";
  const deliveryFee =
    orderMode === "livraison" && selectedZone ? zoneFee(selectedZone, freeWindow, siteSettings.timezone) : 0;
  const selectedZoneFreeNow = !!selectedZone && branchHasFreeOfferNow;
  const finalTotal = subtotal + deliveryFee;

  // Recalcul périodique pendant que le panier est ouvert (début / fin du créneau de gratuité)
  const [, setClockTick] = useState(0);
  useEffect(() => {
    if (!isCartOpen || !freeStart) return;
    const id = window.setInterval(() => setClockTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, [isCartOpen, freeStart, freeEnd]);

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
      requestInstallAfterOrder();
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
    setPaymentScrollSignal(0);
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

    if (branchUnavailable) {
      errors.orderMode = t.cart.branchUnavailable(primaryBranch.name);
      setFormErrors(errors);
      return false;
    }

    if (branchBlockedMessage) {
      setWhatsappBranchError(branchBlockedMessage);
      return false;
    }

    if (!orderMode) {
      errors.orderMode = noModeAvailable ? t.cart.noModesBranch(primaryBranch.name) : t.cart.errorMode;
      setFormErrors(errors);
      return false;
    }

    // Validation stricte du téléphone : exactement 8 chiffres, commençant impérativement par 77
    const cleanPhone = customerPhone.replace(/\s+/g, "").trim();
    if (!cleanPhone) {
      errors.phone = t.cart.errorPhoneEmpty;
    } else if (!/^77\d{6}$/.test(cleanPhone)) {
      errors.phone = t.cart.errorPhoneFormat;
    }

    // Validation par mode
    if (orderMode === "sur_place") {
      const cleanTable = tableNumber.trim();
      if (!cleanTable) {
        errors.tableNumber = t.cart.errorTableEmpty;
      } else if (!/^\d+$/.test(cleanTable)) {
        errors.tableNumber = t.cart.errorTableDigits;
      }
    } else if (orderMode === "livraison") {
      if (!selectedZone) {
        errors.deliveryZone = t.cart.errorZone;
      }
      // V5.13 : l'adresse ou le repère précis est facultatif (seule la zone est obligatoire)
    } else if (orderMode === "en_route") {
      if (!pickupTime) {
        errors.pickupTime = t.cart.errorPickup;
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
      new Set(items.map((it) => normalizeBranchSlug(it.branch?.id || it.branch?.name)).filter(Boolean))
    );
    if (branchIds.length > 1) {
      setWhatsappBranchError(t.cart.errorMixedSend);
      return;
    }
    if (branchUnavailable || !liveBranch) {
      setWhatsappBranchError(t.cart.branchUnavailable(primaryBranch.name));
      return;
    }
    if (branchBlockedMessage) {
      setWhatsappBranchError(branchBlockedMessage);
      return;
    }
    if (orderMode === "livraison" && !selectedZone) {
      setWhatsappBranchError(t.cart.errorZone);
      return;
    }
    setWhatsappBranchError("");

    // 2. Validation stricte du moyen de paiement
    if (!selectedPayment) {
      setPaymentError(t.cart.errorPayment);
      return;
    }
    setPaymentError("");

    // Méthode du restaurant (de cette branche uniquement) ou, à défaut, liste historique
    const legacyPayment = customPayments ? null : PAYMENT_METHODS.find((p) => p.id === selectedPayment);
    if (customPayments ? !selectedCustomPayment : !legacyPayment) {
      setPaymentError(t.cart.errorPaymentInvalid);
      return;
    }
    const paymentLine = selectedCustomPayment
      ? `*${selectedCustomPayment.name}*${
          selectedCustomPayment.merchantCode ? ` (${w.merchantCode} : ${selectedCustomPayment.merchantCode})` : ""
        }`
      : `*${legacyPayment?.name}* (${legacyPayment ? restaurantT.payments[legacyPayment.id] ?? legacyPayment.desc : ""})`;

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
          p_delivery_address: orderMode === "livraison" ? deliveryAddress.trim() || null : null,
          p_pickup_time: orderMode === "en_route" ? restaurantPickupTime : null,
          p_payment_method: selectedPayment,
          p_instructions: instructions.trim() || null,
          p_branch: primaryBranch.id,
        });

        if (error) {
          // P0001 = refus métier explicite du serveur (produit épuisé, option invalide, zone non desservie…)
          if (error.code === "P0001") {
            waWindow?.close();
            setSubmitError(translateServerError(error.message, language));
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

    // Message WhatsApp dans la langue du restaurant ; montants dans sa devise (sans conversion)
    let message = `🍔 *${w.newOrder(siteSettings.name.toUpperCase())}*\n`;
    message += "═══════════════════════════\n";
    if (certified) {
      message += `🧾 *${w.reference} :* #${certified.reference}\n`;
    }
    message += `📍 *${w.branch} :* *${primaryBranch.name}*\n`;
    message += `📞 *${w.branchWhatsapp} :* ${primaryBranch.displayPhone || primaryBranch.whatsappPhone}\n`;
    message += "═══════════════════════════\n\n";

    // Informations Client
    message += `👤 *${w.customerInfo}*\n`;
    message += `• *${w.name} :* ${customerName.trim() ? customerName.trim() : w.notSpecified}\n`;
    message += `• *${w.phone} :* +253 ${cleanPhone}\n\n`;

    // Mode de commande
    message += `📍 *${w.orderMode}*\n`;
    if (orderMode === "sur_place") {
      message += `• *${w.mode} :* ${w.dineIn}\n`;
      message += `• *${w.tableNumber} :* ${w.tableNo(tableNumber.trim())}\n`;
    } else if (orderMode === "livraison") {
      message += `• *${w.mode} :* ${w.delivery}\n`;
      message += `• *${w.deliveryZone} :* ${selectedZone?.name || w.notSpecifiedF}\n`;
      message += `• *${w.exactAddress} :* ${deliveryAddress.trim() || w.notSpecifiedF}\n`;
      if (finalDeliveryFee === 0) {
        message += `• *${w.deliveryFee} :* ${
          selectedZoneFreeNow && freeStart
            ? w.freeOffer(primaryBranch.name, freeStart, freeEnd)
            : `${wPrice(0)} ${w.freeShort}`
        }\n`;
      } else {
        message += `• *${w.deliveryFee} :* ${wPrice(finalDeliveryFee)}\n`;
      }
    } else {
      message += `• *${w.mode} :* ${w.takeaway}\n`;
      message += `• *${w.pickupTime} :* ${restaurantPickupTime}\n`;
    }
    message += "\n";

    // Liste complète des produits commandés & personnalisations (sans prix entre parenthèses à côté des variantes)
    message += `🛍️ *${w.itemsDetail}*\n`;
    message += "───────────────────────────\n";
    items.forEach((item, index) => {
      message += `${index + 1}. *${item.product.name}* (${w.quantity} : ${item.quantity})\n`;
      message += `   📍 *${w.preparation} :* ${primaryBranch.name}\n`;

      if (item.selectedOptions && item.selectedOptions.length > 0) {
        const groupedOptions = item.selectedOptions.reduce((acc, opt) => {
          const group = opt.groupTitle || w.optionsFallback;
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
      message += `   💰 *${w.itemSubtotal} :* ${wPrice(itemTotal)}\n\n`;
    });

    // Instructions particulières & allergies
    if (instructions.trim()) {
      message += `📝 *${w.instructions}*\n`;
      message += `• ${instructions.trim()}\n\n`;
    }

    // Récapitulatif financier & paiement
    message += `💳 *${w.paymentTotal}*\n`;
    message += "───────────────────────────\n";
    message += `• *${w.productsSubtotal} :* ${wPrice(finalSubtotal)}\n`;
    if (orderMode === "livraison") {
      if (finalDeliveryFee === 0) {
        message += `• *${w.deliveryFee} (${selectedZone?.name}) :* ${wPrice(0)} ${w.freeShort}\n`;
      } else {
        message += `• *${w.deliveryFee} (${selectedZone?.name}) :* ${wPrice(finalDeliveryFee)}\n`;
      }
    }
    message += `• *${w.totalToPay} :* *${wPrice(totalToPay)}*\n`;
    message += `• *${w.paymentMethod} :* ${paymentLine}\n\n`;

    message += "═══════════════════════════\n";
    message += w.thanks;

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
                aria-label={t.cart.back}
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
                  ? t.cart.titleCart
                  : step === "mode"
                  ? t.cart.titleMode
                  : t.cart.titleSummary}
              </h2>
              <p className="text-xs text-muted">
                {step === "cart"
                  ? t.common.items(totalItemsCount)
                  : step === "mode"
                  ? t.cart.subtitleMode
                  : t.cart.subtitleSummary}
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
                title={t.cart.clearTitle}
              >
                {t.cart.clear}
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseDrawer}
              className="p-2 rounded-full hover:bg-surface-hover transition-colors text-muted hover:text-foreground cursor-pointer"
              aria-label={t.cart.closeCart}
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
                {t.cart.mixedBranches}
              </span>
            </div>
          )}

          {/* V5.14 : produit non disponible dans la branche du panier */}
          {branchBlockedMessage && items.length > 0 && !isOrderSubmitted && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{branchBlockedMessage}</span>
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
                      {t.cart.emptyTitle}
                    </h3>
                    <p className="text-sm text-muted mt-1 max-w-xs">
                      {t.cart.emptyText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseDrawer();
                      const menuEl = document.getElementById("menu");
                      if (menuEl) menuEl.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary-600 hover:bg-primary-700 text-on-primary font-semibold text-sm shadow-md transition-all cursor-pointer"
                  >
                    <span>{t.cart.discoverMenu}</span>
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
                            aria-label={t.cart.removeItem}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-[11px] text-primary-600 font-bold">
                          📍 {branches.find((b) => b.id === normalizeBranchSlug(item.branch.id || item.branch.name))?.name ?? item.branch.name}
                        </p>

                        <p className="text-xs font-bold text-foreground mt-1">
                          {price(item.unitPrice)}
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
                          aria-label={t.cart.decrease}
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
                          aria-label={t.cart.increase}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <span className="text-sm font-black text-primary-600">
                          {price(item.totalPrice)}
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
                  <span>{t.cart.chooseMode}</span>
                  <RequiredDot />
                </label>
                {noModeAvailable && !branchUnavailable && (
                  <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t.cart.noModesBranch(primaryBranch.name)}</span>
                  </div>
                )}
                <div
                  className={`grid gap-2.5 ${
                    enabledModes.length === 1 ? "grid-cols-1" : enabledModes.length === 2 ? "grid-cols-2" : "grid-cols-3"
                  }`}
                >
                  
                  {/* Option 1 : Sur place */}
                  {enabledModes.includes("sur_place") && (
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
                    <span className="text-xs sm:text-sm font-semibold">{t.cart.dineIn}</span>
                  </button>
                  )}

                  {/* Option 2 : Livraison */}
                  {enabledModes.includes("livraison") && (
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
                    <span className="text-xs sm:text-sm font-semibold">{t.cart.delivery}</span>
                  </button>
                  )}

                  {/* Option 3 : À emporter */}
                  {enabledModes.includes("en_route") && (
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
                    <span className="text-xs sm:text-sm font-semibold">{t.cart.takeaway}</span>
                  </button>
                  )}

                </div>

                {branchUnavailable && (
                  <div className="mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{t.cart.branchUnavailable(primaryBranch.name)}</span>
                  </div>
                )}
                {!branchUnavailable && services.delivery && !branchDeliveryAvailable && (
                  <p className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-start gap-2">
                    <Bike className="w-4 h-4 shrink-0" />
                    <span>{t.cart.deliveryUnavailable(primaryBranch.name)}</span>
                  </p>
                )}
                {formErrors.orderMode && !noModeAvailable && !branchUnavailable && (
                  <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{formErrors.orderMode}</span>
                  </p>
                )}
              </div>

              {/* Si aucun mode n'est sélectionné : message d'invite clair, AUCUN champ affiché */}
              {!orderMode && !noModeAvailable && (
                <div className="bg-surface-hover/50 border border-dashed border-border rounded-2xl p-6 text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center mx-auto">
                    <Utensils className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground">
                    {t.cart.selectModeTitle}
                  </h4>
                  <p className="text-xs text-muted max-w-xs mx-auto">
                    {t.cart.selectModeText(
                      enabledModes.map((m) => (m === "sur_place" ? t.cart.dineIn : m === "livraison" ? t.cart.delivery : t.cart.takeaway))
                    )}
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
                        <span>{t.cart.dineInHeader(primaryBranch.name)}</span>
                      </div>

                      {/* Nom du client (facultatif) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>{t.cart.yourName}</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder={`${t.cart.eg} Mohamed`}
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
                            <span>{t.cart.phone}</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(77XXXXXX)</span>
                        </label>
                        <input
                          type="tel"
                          autoComplete="off"
                          placeholder={`${t.cart.eg} 77 12 34 56`}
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
                            <span>{t.cart.tableNumber}</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">{t.cart.digits}</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          inputMode="numeric"
                          placeholder={`${t.cart.eg} 4`}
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
                          <span>{t.cart.deliveryHeader(primaryBranch.name)}</span>
                        </div>
                        {branchHasFreeOfferNow && (
                          <span className="text-[10px] bg-emerald-600 text-white font-black px-2 py-0.5 rounded-full animate-pulse">
                            {t.cart.freeDeliveryNow}
                          </span>
                        )}
                      </div>

                      {/* Nom (facultatif) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>{t.cart.yourName}</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder={`${t.cart.eg} Ahmed`}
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
                            <span>{t.cart.phone}</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(77XXXXXX)</span>
                        </label>
                        <input
                          type="tel"
                          autoComplete="off"
                          placeholder={`${t.cart.eg} 77 00 00 00`}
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
                            <span>{t.cart.deliveryZone}</span>
                            <RequiredDot />
                          </span>
                          {selectedZone && (
                            <span className="text-[11px] text-primary-600 font-bold">
                              {deliveryFee === 0
                                ? selectedZoneFreeNow && freeStart
                                  ? t.cart.freeHours(freeStart, freeEnd)
                                  : t.common.free
                                : `+${price(deliveryFee)}`}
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
                          <option value="">{t.cart.selectZone}</option>
                          {availableDeliveryZones.map((zone) => {
                            const fee = zoneFee(zone, freeWindow, siteSettings.timezone);
                            return (
                              <option key={zone.id} value={zone.id}>
                                {zone.name} — {fee === 0 ? t.common.free : price(fee)}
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
                          📍 {t.cart.zonesServedBy} <strong>{primaryBranch.name}</strong>.
                        </p>
                      </div>

                      {/* Adresse de livraison précise */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <span>{t.cart.address}</span>
                          <span className="font-normal text-muted">{t.common.optional}</span>
                        </label>
                        <textarea
                          rows={2}
                          autoComplete="off"
                          placeholder={t.cart.addressPlaceholder}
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
                        <span>{t.cart.takeawayHeader(primaryBranch.name)}</span>
                      </div>

                      {/* Nom (facultatif) */}
                      <div>
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>{t.cart.yourName}</span>
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder={`${t.cart.eg} Youssouf`}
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
                            <span>{t.cart.phone}</span>
                            <RequiredDot />
                          </span>
                          <span className="text-[10px] text-muted font-medium">(77XXXXXX)</span>
                        </label>
                        <input
                          type="tel"
                          autoComplete="off"
                          placeholder={`${t.cart.eg} 77 88 99 00`}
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
                          <span>{t.cart.pickupTime}</span>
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
                          <option value="">{t.cart.selectPickup}</option>
                          {t.cart.pickupOptions.map((option, index) => (
                            <option key={option} value={String(index)}>
                              {option}
                            </option>
                          ))}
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
                      <span>{t.cart.instructions}</span>
                    </label>
                    <textarea
                      rows={2}
                      autoComplete="off"
                      placeholder={t.cart.instructionsPlaceholder}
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
                        ? t.cart.orderDineIn
                        : orderMode === "livraison"
                        ? t.cart.orderDelivery
                        : t.cart.orderTakeaway}
                    </span>
                  </div>
                  <span className="text-xs bg-primary-600 text-on-primary font-bold px-2.5 py-0.5 rounded-full">
                    {t.cart.branch(primaryBranch.name)}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs text-foreground/90">
                  {orderMode === "sur_place" && (
                    <p>
                      <strong>{t.cart.table}</strong> {t.cart.tableNo(tableNumber)}
                    </p>
                  )}
                  {orderMode === "livraison" && (
                    <>
                      <p>
                        <strong>{t.cart.zone}</strong> {selectedZone?.name}{" "}
                        {deliveryFee === 0 ? `(${t.common.free})` : `(+${price(deliveryFee)})`}
                      </p>
                      {deliveryAddress.trim() && (
                        <p>
                          <strong>{t.cart.addressLabel}</strong> {deliveryAddress.trim()}
                        </p>
                      )}
                    </>
                  )}
                  {orderMode === "en_route" && (
                    <p>
                      <strong>{t.cart.pickupLabel}</strong> {pickupTime === "" ? "" : t.cart.pickupOptions[Number(pickupTime)] ?? ""}
                    </p>
                  )}
                  <p>
                    <strong>{t.cart.phoneLabel}</strong> +253 {customerPhone.replace(/\s+/g, "").trim()}
                  </p>
                  {customerName && (
                    <p>
                      <strong>{t.cart.nameLabel}</strong> {customerName}
                    </p>
                  )}
                  <p>
                    <strong>{t.cart.whatsappDestination}</strong> {primaryBranch.displayPhone || primaryBranch.whatsappPhone}
                  </p>
                  {instructions && (
                    <p className="text-muted pt-1 border-t border-border/40 mt-1">
                      <em>{t.cart.note}</em> {instructions}
                    </p>
                  )}
                </div>
              </div>

              {/* Liste des Plats Commandés */}
              <div className="bg-surface-hover/40 border border-border rounded-2xl p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  {t.cart.orderedItems(totalItemsCount)}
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
                        <p className="text-primary-600 text-[10px] font-semibold">📍 {primaryBranch.name}</p>
                      </div>
                      <span className="font-bold text-foreground shrink-0">
                        {price(item.totalPrice)}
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
                    <span>{t.cart.paymentMode}</span>
                    <RequiredDot />
                  </label>
                  {selectedPaymentLabel && (
                    <span className="text-xs font-bold text-primary-600 truncate max-w-[50%]">
                      {selectedPaymentLabel}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-muted">
                  {customPayments ? t.cart.paymentHintBranch(primaryBranch.name) : t.cart.paymentHint}
                </p>

                {/* Message d'erreur si l'utilisateur essaie d'envoyer sans choisir un moyen de paiement */}
                {paymentError && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2 animate-in shake">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{paymentError}</span>
                  </div>
                )}

                {/* Méthodes configurées pour la branche du panier (aucune autre branche) */}
                {customPayments && branchPayments.length === 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t.cart.paymentNoMethods(primaryBranch.name)}</span>
                  </div>
                )}
                {customPayments && branchPayments.length > 0 && (
                  <>
                    <BranchPaymentGrid
                      methods={branchPayments}
                      selectedId={selectedPayment}
                      onSelect={(id) => {
                        setSelectedPayment(id);
                        setPaymentError("");
                        setPaymentScrollSignal((n) => n + 1);
                      }}
                    />
                    {selectedCustomPayment && (
                      <PaymentMethodCard method={selectedCustomPayment} scrollSignal={paymentScrollSignal} />
                    )}
                  </>
                )}

                {/* Liste historique (restaurant sans méthode configurée) : 2 colonnes de carrés cliquables */}
                {!customPayments && (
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
                              ? "bg-primary-600 text-on-primary"
                              : "bg-surface-hover border border-border text-muted"
                          }`}>
                            {method.badge}
                          </span>

                          <div className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                            isSelected
                              ? "bg-primary-600 border-primary-600 text-on-primary"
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
                            {t.payments[method.id] ?? method.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                )}

                {/* Note explicative */}
                {!customPayments && (
                  <p className="text-[11px] text-muted pt-1">
                    {t.cart.paymentNote}
                  </p>
                )}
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
                      {t.cart.editCartRetry}
                    </span>
                  </span>
                </div>
              )}

              {/* Message de succès après confirmation */}
              {isOrderSubmitted && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm space-y-2 animate-in zoom-in-95">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>{t.cart.sentTitle(primaryBranch.name)}</span>
                  </div>
                  {serverOrder && (
                    <p className="text-xs font-bold">
                      {t.cart.reference(serverOrder.reference)}
                    </p>
                  )}
                  <p className="text-xs text-muted">
                    {t.cart.sentText(siteSettings.name, primaryBranch.name)}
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
                    {t.cart.finish}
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
                <span>{t.cart.subtotal}</span>
                <span className="font-semibold text-foreground">
                  {price(subtotal)}
                </span>
              </div>

              {/* Affichage des frais de livraison si mode Livraison */}
              {step !== "cart" && orderMode === "livraison" && (
                <div className="flex justify-between text-muted">
                  <span>
                    {t.cart.deliveryFee} {selectedZone ? `(${selectedZone.name})` : ""}
                  </span>
                  <span className="font-semibold text-primary-600">
                    {selectedZone
                      ? deliveryFee === 0
                        ? `${price(0)} (${t.common.free})`
                        : `+${price(deliveryFee)}`
                      : t.cart.toSelect}
                  </span>
                </div>
              )}

              {/* Total final */}
              <div className="flex justify-between text-base font-black text-foreground pt-2 border-t border-border">
                <span>{t.cart.totalToPay}</span>
                <span className="text-xl text-primary-600">
                  {price(step === "cart" ? subtotal : serverOrder?.total ?? finalTotal)}
                </span>
              </div>
            </div>

            {/* Boutons d'action selon l'étape */}
            {step === "cart" && (
              <button
                type="button"
                onClick={() => navigateToStep("mode")}
                disabled={Boolean(branchBlockedMessage)}
                className="w-full py-3.5 px-6 rounded-2xl bg-primary-600 hover:bg-primary-700 text-on-primary font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-primary-600/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
              >
                <span>{t.cart.checkout}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {step === "mode" && (
              <button
                type="button"
                onClick={handleProceedToSummary}
                className="w-full py-3.5 px-6 rounded-2xl bg-primary-600 hover:bg-primary-700 text-on-primary font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-primary-600/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                <span>{t.cart.seeSummary}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {step === "summary" && !isOrderSubmitted && (
              <button
                type="button"
                onClick={() => void handleConfirmAndSendWhatsApp()}
                disabled={isSubmitting || (customPayments && branchPayments.length === 0)}
                className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-70 disabled:cursor-wait text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-600/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <MessageCircle className="w-5 h-5 fill-current" />
                )}
                <span>
                  {isSubmitting
                    ? t.cart.saving
                    : t.cart.sendWhatsapp(primaryBranch.name)}
                </span>
              </button>
            )}

          </div>
        )}

      </div>
    </div>
  );
}
