// ==============================================================================
// TEXTES DE L'INTERFACE CLIENT — FRANÇAIS (dictionnaire de référence)
// Toute nouvelle clé ajoutée ici DOIT être ajoutée dans en.ts (TypeScript le vérifie).
// Ne jamais mettre ici les contenus saisis par le restaurant (noms de plats, descriptions…).
// ==============================================================================

export const fr = {
  common: {
    close: "Fermer",
    required: "Requis",
    requiredField: "Champ requis",
    optional: "(Facultatif)",
    free: "GRATUIT",
    items: (n: number) => `${n} ${n > 1 ? "articles" : "article"}`,
  },

  meta: {
    title: (name: string) => `${name} — Fast-Food & Commande en ligne à Djibouti`,
  },

  header: {
    home: "Accueil",
    menu: "Menu",
    delivery: "Livraison",
    admin: "Accès Administration",
    openMenu: "Menu",
    logoAlt: (name: string) => `Logo ${name}`,
    toggleTheme: "Basculer le thème",
  },

  hero: {
    tagline: "Le N°1 du Fast-Food à Djibouti",
    titleStart: "Savourez chaque",
    titleHighlight: "bouchée royale.",
    orderNow: "COMMANDER MAINTENANT",
    deliveryIn: "Livraison en",
    halalMeat: "Viande",
    payment: "Paiement",
    express: "Express",
    fastDelivery: "Livraison Rapide",
    allDjibouti: "Sur tout Djibouti",
    reviews: "(1.4k+ avis)",
    fromPrice: (price: string) => `À partir de ${price}`,
    brioche: "Pain brioché artisanal",
    burgerAlt: (name: string) => `Burger Gourmet ${name} Signature`,
  },

  menu: {
    title: "Notre Menu",
    subtitle: "Découvrez nos spécialités préparées à la commande avec des ingrédients frais.",
    searchPlaceholder: "Rechercher un plat (ex: burger, tacos...)",
    all: "Tous",
    loading: "Chargement du menu",
    noResults: "Aucun plat trouvé",
    noResultsSearch: (q: string) => `Nous n’avons pas trouvé de plat correspondant à votre recherche « ${q} ».`,
    noResultsCategory: "Aucun plat n’est disponible dans cette catégorie pour le moment.",
    resetSearch: "Réinitialiser la recherche",
  },

  product: {
    promo: "Promo",
    specialOffer: "Offre Spéciale",
    outOfStock: "Rupture de stock",
    inStock: "En stock",
    available: "Disponible",
    unavailable: "Indisponible",
    inStockDot: "● En stock",
    outOfStockDot: "● Rupture de stock (Indisponible)",
    outOfStockNotice: "Ce produit est actuellement en rupture de stock et ne peut pas être ajouté au panier.",
    whichBranch: "Dans quelle branche ?",
    branchLocked: (branch: string) =>
      `Tous les articles d'une même commande doivent provenir du même restaurant (${branch}). Pour changer de restaurant, veuillez aller supprimer la commande N°1 dans votre panier.`,
    branchLockedError: (branch: string) =>
      `Tous les articles d'une même commande doivent provenir du même restaurant (${branch}). Veuillez supprimer la commande N°1 dans votre panier pour pouvoir modifier le restaurant.`,
    errorOutOfStock: "Ce plat est actuellement en rupture de stock et ne peut pas être commandé.",
    errorChooseBranch: "Veuillez choisir dans quelle branche préparer votre commande.",
    errorInvalidBranch: "Veuillez sélectionner une branche valide.",
    notAvailableInBranch: (branch: string) => `Ce produit n'est pas disponible dans la branche ${branch}.`,
    notAvailableAnywhere: "Ce produit n'est disponible dans aucune branche ouverte pour le moment.",
    branchClosed: (branch: string) => `La branche ${branch} est actuellement fermée.`,
    branchClosedShort: "Fermée",
    // Disponibilité programmée (V5.16)
    scheduleTime: (time: string) =>
      time === "00:00" ? "minuit" : `${Number(time.slice(0, 2))}h${time.slice(3) === "00" ? "" : time.slice(3)}`,
    scheduleHours: (start: string, end: string) => `Disponible de ${start} à ${end}`,
    scheduleAllDay: "Disponible toute la journée",
    scheduleVaries: "Horaires différents selon la branche",
    scheduleNext: (when: string) => `Prochain créneau : ${when}`,
    scheduleOutside: "Ce produit n'est pas disponible à cette heure-ci.",
    scheduleOutsideBranch: (branch: string) => `Ce produit n'est pas disponible à cette heure-ci dans la branche ${branch}.`,
    scheduleNoBranchNow: "Aucune branche ne peut préparer ce produit pour le moment.",
    scheduleBadge: "Hors horaires",
    scheduleButton: "INDISPONIBLE À CETTE HEURE-CI",
    allBranchesClosed: "Toutes les branches qui proposent ce produit sont fermées pour le moment.",
    availableOnlyIn: "Disponible uniquement dans les branches ci-dessous.",
    errorMissingChoices: (groups: string) =>
      `Veuillez sélectionner votre choix pour : « ${groups} » avant d'ajouter au panier.`,
    errorAddFailed: "Impossible d'ajouter ce produit : tous les articles doivent provenir de la même branche.",
    decrease: (name: string) => `Diminuer ${name}`,
    increase: (name: string) => `Augmenter ${name}`,
    decreaseQty: "Diminuer la quantité",
    increaseQty: "Augmenter la quantité",
    estimatedTotal: "Total estimé",
    outOfStockButton: "RUPTURE DE STOCK (INDISPONIBLE)",
    added: "AJOUTÉ AU PANIER !",
    addToCart: "AJOUTER AU PANIER",
  },

  promotions: {
    badge: "Offres Spéciales",
    title: "Nos offres du moment",
    seeMenu: "Voir tout le menu",
    order: "Commander",
  },

  delivery: {
    badge: "Livraison Express à Djibouti",
    title: "Faites-vous livrer en un éclair !",
    text: "Un smash burger juteux, des frites croustillantes et une boisson bien fraîche... Tout livré directement à votre porte encore tout chaud ! Pourquoi attendre ?",
    inMinutes: "En ~30 min",
    allCity: "Tout Djibouti-Ville",
    callDriver: "Appeler le livreur",
    orderVia: "Commander via",
    hours: "Disponible 7j/7 de 10:00 à 23:00",
    scooterAlt: (name: string) => `Livreur express ${name} en scooter`,
    whatsappGreeting: (name: string) =>
      `Bonjour ${name} ! Je souhaite passer une commande en livraison à Djibouti.`,
  },

  footer: {
    tagline: "Fast-Food & Grillades • Djibouti",
    openingHours: "Heures d'ouverture",
    openNow: "Ouvert actuellement",
    closedNow: "Fermé actuellement",
    dayClosed: "Fermé",
    open24: "24 h/24",
    days: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"],
    yourCart: "Votre Panier",
    cartReady: "Vos plats sélectionnés sont prêts pour la commande",
    cartEmpty: "Votre panier est vide. Choisissez vos plats préférés sur notre menu.",
    estimatedTotal: "Total estimé",
    checkout: "Passer la commande",
    noProducts: "Aucun produit dans le panier pour l’instant.",
    discover: "Découvrir nos plats →",
    terms: "Conditions d'utilisation",
    rights: "All Rights Reserved",
  },

  closed: {
    title: "Nous sommes fermés",
    exceptionalTitle: "Fermeture exceptionnelle",
    currentlyClosed: "Nous sommes actuellement fermés. Les commandes en ligne reprendront à la réouverture.",
    closedToday: "Nous sommes fermés aujourd'hui. Les commandes en ligne reprendront à la réouverture.",
    exceptional: (start: string, end: string, reason: string) =>
      `Nous sommes désolés ! Notre restaurant est exceptionnellement fermé ${
        start === end ? `le ${start}` : `du ${start} au ${end}`
      }${reason ? ` pour ${reason}` : ""}. Nous vous prions de nous excuser pour ce désagrément et serons ravis de vous retrouver dès notre réouverture.`,
    reopening: "Réouverture",
    nextOpening: (day: string, time: string) => `${day} à ${time}`,
    opensShort: (when: string) => `Ouvre ${when}`,
    today: "aujourd'hui",
    tomorrow: "demain",
    hoursTitle: "Horaires d'ouverture :",
    admin: "Administration",
  },

  cartBar: {
    label: "Aperçu du panier",
    myCart: "Mon Panier",
    viewCart: "Voir le panier",
  },

  cart: {
    titleCart: "Mon Panier",
    titleMode: "Mode de commande",
    titleSummary: "Récapitulatif",
    subtitleMode: "Choisissez comment recevoir votre commande",
    subtitleSummary: "Vérifiez vos choix et moyen de paiement",
    back: "Retour",
    eg: "Ex :",
    clear: "Vider",
    clearTitle: "Vider le panier",
    closeCart: "Fermer le panier",
    mixedBranches:
      "La commande ne peut pas contenir des articles de restaurants différents. Veuillez supprimer les articles d'une autre branche dans votre panier.",
    emptyTitle: "Votre panier est vide",
    emptyText: "Ajoutez de savoureux burgers, tacos et boissons depuis notre menu.",
    discoverMenu: "Découvrir le menu",
    removeItem: "Supprimer l'article",
    decrease: "Diminuer",
    increase: "Augmenter",

    chooseMode: "Choisissez votre mode de commande :",
    dineIn: "Sur place",
    delivery: "Livraison",
    takeaway: "À emporter",
    selectModeTitle: "Sélectionnez comment recevoir vos plats",
    selectModeText: (modes: string[]) =>
      `Cliquez sur ${modes.length > 1 ? `${modes.slice(0, -1).join(", ")} ou ${modes[modes.length - 1]}` : modes[0] ?? ""} ci-dessus pour afficher le formulaire correspondant.`,
    dineInHeader: (branch: string) => `Commande à table — Restaurant ${branch}`,
    deliveryHeader: (branch: string) => `Livraison à domicile — Branche ${branch}`,
    takeawayHeader: (branch: string) => `Commande à emporter — Comptoir ${branch}`,
    freeDeliveryNow: "LIVRAISON GRATUITE EN CE MOMENT !",
    yourName: "Votre nom (facultatif)",
    phone: "Numéro de téléphone",
    tableNumber: "Numéro de table",
    digits: "(chiffres)",
    deliveryZone: "Zone de livraison desservie",
    freeHours: (start: string, end: string) => `GRATUIT (${start}-${end})`,
    deliveryUnavailable: (branch: string) =>
      `La livraison n'est pas disponible pour la branche ${branch}. Choisissez un autre mode de commande.`,
    branchUnavailable: (branch: string) =>
      `La branche ${branch} n'est plus disponible. Videz votre panier puis choisissez une autre branche.`,
    branchClosed: (branch: string) =>
      `La branche ${branch} est actuellement fermée : la commande ne peut pas être envoyée. Réessayez à sa réouverture, ou videz votre panier pour choisir une branche ouverte.`,
    itemsOutsideSchedule: (products: string) =>
      `Ces produits ne sont pas disponibles à cette heure-ci : ${products}. Retirez-les de votre panier pour continuer.`,
    itemsUnavailableInBranch: (products: string, branch: string) =>
      `Ces produits ne sont pas disponibles dans la branche ${branch} : ${products}. Retirez-les de votre panier pour continuer.`,
    selectZone: "-- Sélectionnez votre zone de livraison --",
    zonesServedBy: "Zones desservies par la branche",
    address: "Adresse ou repère précis",
    addressPlaceholder:
      "Précisez l'avenue, le quartier, le bâtiment ou un repère (ex: Avenue 13, face à la pharmacie)",
    pickupTime: "Heure de récupération souhaitée",
    selectPickup: "-- Sélectionnez l'heure de retrait --",
    pickupOptions: [
      "Au plus vite",
      "Dans 30 minutes",
      "Dans 45 minutes",
      "Dans 1 heure",
      "Heure spécifique (préciser en note)",
    ],
    instructions: "Instructions pour le restaurant (facultatif)",
    instructionsPlaceholder: "Préférences alimentaires, sans piment, allergies, sauces à part...",

    errorMode: "Veuillez choisir un mode de commande ci-dessus",
    noModes: "La commande en ligne n'est pas disponible pour le moment. Merci de contacter directement le restaurant.",
    noModesBranch: (branch: string) =>
      `Aucun mode de service (livraison, sur place, à emporter) n'est disponible pour la branche ${branch}. Choisissez une autre branche ou contactez directement le restaurant.`,
    errorPhoneEmpty: "Veuillez saisir votre numéro de téléphone",
    errorPhoneFormat: (country: string, example: string) =>
      `Numéro de mobile invalide pour ce pays : ${country}.${example ? ` Exemple : ${example}` : ""}`,
    phoneCountry: "Pays du téléphone",
    phoneCountrySearch: "Rechercher un pays ou un indicatif",
    phoneCountryNone: "Aucun pays trouvé.",
    errorTableEmpty: "Veuillez indiquer votre numéro de table",
    errorTableDigits: "Le numéro de table doit contenir uniquement des chiffres",
    errorZone: "Veuillez sélectionner votre zone de livraison",
    errorAddress: "Veuillez préciser votre adresse exacte ou repère de livraison",
    errorPickup: "Veuillez sélectionner une heure de récupération",
    errorMixedSend:
      "La commande ne peut pas contenir des articles de restaurants différents. Veuillez supprimer la commande d'une autre branche dans votre panier avant d'envoyer.",
    errorPayment: "Veuillez sélectionner un moyen de paiement avant d'envoyer votre commande.",
    errorPaymentInvalid: "Moyen de paiement invalide.",

    orderDineIn: "Commande Sur place",
    orderDelivery: "Commande en Livraison",
    orderTakeaway: "Commande À emporter",
    branch: (name: string) => `Branche ${name}`,
    table: "Table :",
    tableNo: (n: string) => `Table N° ${n}`,
    zone: "Zone :",
    addressLabel: "Adresse :",
    pickupLabel: "Heure de retrait :",
    phoneLabel: "Téléphone :",
    nameLabel: "Nom :",
    whatsappDestination: "Destination WhatsApp :",
    note: "Note :",
    orderedItems: (n: number) => `Plats commandés (${n}) :`,
    paymentMode: "Mode de paiement",
    paymentHint: "Sélectionnez le moyen de paiement local que vous utiliserez :",
    paymentNote:
      "ℹ️ Le règlement s'effectuera via votre application mobile habituelle lors de la livraison ou au comptoir.",
    editCartRetry: "Modifiez votre panier puis réessayez.",
    sentTitle: (branch: string) => `Commande transmise vers WhatsApp (${branch}) !`,
    reference: (ref: string) => `Référence de commande : #${ref}`,
    sentText: (name: string, branch: string) =>
      `L'équipe ${name} ${branch} va valider votre commande dans les plus brefs délais.`,
    finish: "Vider le panier et terminer",

    subtotal: "Sous-total des produits",
    deliveryFee: "Frais de livraison",
    toSelect: "À sélectionner",
    totalToPay: "Total à régler",
    checkout: "PASSER LA COMMANDE",
    seeSummary: "VOIR LE RÉCAPITULATIF",
    saving: "Enregistrement de la commande…",
    sendWhatsapp: (branch: string) => `Envoyer sur WhatsApp (${branch})`,

    // Méthodes de paiement configurées par le restaurant (par branche)
    paymentHintBranch: (branch: string) => `Moyens de paiement acceptés par la branche ${branch} :`,
    paymentNoMethods: (branch: string) =>
      `Aucun moyen de paiement n'est encore disponible pour la branche ${branch}. Merci de contacter directement le restaurant.`,
    merchantCode: "Code marchand",
    copy: "Copier",
    copied: "Copié !",
    copyCode: "Copier le code marchand",
    copyFailed: "Copie impossible : appuyez longuement sur le code pour le copier.",
    scanQr: "Scannez ce QR code avec votre application de paiement",
    qrAlt: (name: string) => `QR code de paiement ${name}`,
    payInstruction:
      "Copiez notre code marchand, ouvrez votre application de paiement, collez le code et effectuez votre paiement.",
    restaurantNote: "Consigne du restaurant",
    payOnDelivery: "Vous payez à la réception de votre commande.",
    orderRefused: "Commande refusée :",
  },

  payments: {
    waafi: "Telesom / Waafi Mobile",
    dmoney: "Djibouti Telecom",
    exipay: "Paiement sécurisé",
    sabapay: "Banque Saba Islamique",
    kakpay: "Portefeuille mobile",
    cacpay: "CAC Bank Mobile",
  } as Record<string, string>,

  /** Invitation à installer l'application (V5.17). */
  install: {
    text: "Installez notre application et commandez plus facilement !",
    textAfterOrder: "Votre prochaine commande en un clic ! Installez notre application.",
    button: "Installer l'application",
    later: "Plus tard",
    howTo: "Comment installer",
    understood: "Compris",
    steps: {
      ios: [
        "Touchez le bouton Partager de votre navigateur.",
        "Choisissez « Sur l'écran d'accueil ».",
        "Touchez « Ajouter ».",
      ],
      android: [
        "Ouvrez le menu du navigateur (⋮ ou ≡).",
        "Choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».",
        "Confirmez l'installation.",
      ],
      desktop: [
        "Cliquez sur l'icône d'installation à droite de la barre d'adresse, ou ouvrez le menu ⋮.",
        "Choisissez « Installer ».",
        "L'application s'ouvre dans sa propre fenêtre.",
      ],
      macSafari: [
        "Ouvrez le menu « Fichier » de Safari.",
        "Choisissez « Ajouter au Dock ».",
        "Cliquez sur « Ajouter ».",
      ],
      inApp: [
        "Cette page est ouverte dans une autre application. Copiez l'adresse du site.",
        "Ouvrez Chrome (Android) ou Safari (iPhone) et collez l'adresse.",
        "Touchez de nouveau « Installer l'application ».",
      ],
      unsupported: [
        "Ce navigateur ne permet pas l'installation. Copiez l'adresse du site.",
        "Ouvrez-la avec Chrome ou Edge, ou sur votre téléphone.",
        "Cliquez de nouveau sur « Installer l'application ».",
      ],
    },
    copyLink: "Copier l'adresse du site",
    copied: "Adresse copiée",
    preview: "Aperçu de l'application",
  },

  /** Choix de la langue du site (fenêtre de première visite + sélecteur). */
  language: {
    choose: "Choisissez votre langue",
    chooseHint: "Vous pourrez la changer à tout moment.",
    change: "Changer de langue",
    label: "Langue",
  },

  /** Message WhatsApp envoyé au restaurant. */
  whatsapp: {
    newOrder: (name: string) => `${name} DJIBOUTI - NOUVELLE COMMANDE`,
    reference: "RÉFÉRENCE",
    branch: "BRANCHE DE COMMANDE",
    branchWhatsapp: "WhatsApp Branche",
    customerInfo: "INFORMATIONS CLIENT",
    name: "Nom",
    notSpecified: "Non précisé",
    notSpecifiedF: "Non précisée",
    phone: "Téléphone",
    orderMode: "MODE DE COMMANDE",
    mode: "Mode",
    dineIn: "Sur place 🍽️",
    delivery: "Livraison 🛵",
    takeaway: "À emporter 🥡",
    tableNumber: "Numéro de table",
    tableNo: (n: string) => `Table N° ${n}`,
    deliveryZone: "Zone de livraison",
    exactAddress: "Adresse exacte",
    deliveryFee: "Frais de livraison",
    freeOffer: (branch: string, start: string, end: string) =>
      `GRATUIT (Offre spéciale ${branch} ${start}-${end}) 🎉`,
    pickupTime: "Heure de retrait souhaitée",
    itemsDetail: "DÉTAIL DES ARTICLES COMMANDÉS",
    quantity: "Quantité",
    preparation: "Préparation",
    optionsFallback: "Options / Suppléments",
    itemSubtotal: "Sous-total article",
    instructions: "INSTRUCTIONS PARTICULIÈRES & ALLERGIES",
    paymentTotal: "PAIEMENT & MONTANT TOTAL",
    productsSubtotal: "Sous-total des produits",
    freeShort: "(GRATUIT)",
    totalToPay: "MONTANT TOTAL À RÉGLER",
    paymentMethod: "Moyen de paiement choisi",
    merchantCode: "Code marchand",
    thanks: "Merci de bien vouloir confirmer la prise en charge de ma commande ! 🙏",
  },
};

export type Dictionary = typeof fr;
