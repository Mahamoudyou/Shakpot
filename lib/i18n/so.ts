// ==============================================================================
// TEXTES DE L'INTERFACE CLIENT — SOMALI (Soomaali)
// Même structure que fr.ts (vérifiée par TypeScript via le type Dictionary).
// Les contenus saisis par le restaurant (plats, descriptions…) ne sont jamais traduits.
// ==============================================================================

import type { Dictionary } from "./fr";

export const so: Dictionary = {
  common: {
    close: "Xir",
    required: "Waa qasab",
    requiredField: "Goob qasab ah",
    optional: "(Ikhtiyaari)",
    free: "BILAASH",
    items: (n: number) => `${n} shay`,
  },

  meta: {
    title: (name: string) => `${name} — Cunto Degdeg ah iyo Dalab Online ah oo Jabuuti ah`,
  },

  header: {
    home: "Bogga hore",
    menu: "Liiska cuntada",
    delivery: "Gaarsiin",
    admin: "Gelitaanka maamulka",
    openMenu: "Liiska",
    logoAlt: (name: string) => `Astaanta ${name}`,
    toggleTheme: "Beddel muuqaalka",
  },

  hero: {
    tagline: "Cuntada degdegga ah ee ugu horreysa Jabuuti",
    titleStart: "Ku raaxayso qaniinyo kasta",
    titleHighlight: "oo boqornimo ah.",
    orderNow: "HADDA DALBO",
    deliveryIn: "Gaarsiin",
    halalMeat: "Hilib",
    payment: "Lacag-bixin",
    express: "Degdeg",
    fastDelivery: "Gaarsiin degdeg ah",
    allDjibouti: "Jabuuti oo dhan",
    reviews: "(1.4k+ faallo)",
    fromPrice: (price: string) => `Laga bilaabo ${price}`,
    brioche: "Rooti brioche ah oo gacanta lagu sameeyay",
    burgerAlt: (name: string) => `Burger Gourmet ah oo gaar u ah ${name}`,
  },

  menu: {
    title: "Liiska Cuntadayada",
    subtitle: "Ogow cuntooyinkayaga gaarka ah, oo la diyaariyo marka la dalbado, laguna sameeyo maaddooyin cusub.",
    searchPlaceholder: "Raadi cunto (tusaale: burger, tacos...)",
    all: "Dhammaan",
    loading: "Liiska cuntada waa la soo rarayaa",
    noResults: "Cunto lama helin",
    noResultsSearch: (q: string) => `Ma aanu helin cunto ku habboon raadintaada “${q}”.`,
    noResultsCategory: "Qaybtan hadda cunto lagama heli karo.",
    resetSearch: "Tirtir raadinta",
  },

  product: {
    promo: "Qiimo dhimis",
    specialOffer: "Dalab gaar ah",
    outOfStock: "Waa dhammaaday",
    inStock: "Waa diyaar",
    available: "Waa la heli karaa",
    unavailable: "Lama heli karo",
    inStockDot: "● Waa diyaar",
    outOfStockDot: "● Waa dhammaaday (Lama heli karo)",
    outOfStockNotice: "Alaabtan hadda way dhammaatay, laguma dari karo dambiisha.",
    whichBranch: "Laanta kee?",
    branchLocked: (branch: string) =>
      `Dhammaan alaabta hal dalab waa inay ka yimaadaan isla makhaayadda (${branch}). Si aad makhaayadda u beddesho, fadlan dambiishaada ka tirtir dalabka No. 1.`,
    branchLockedError: (branch: string) =>
      `Dhammaan alaabta hal dalab waa inay ka yimaadaan isla makhaayadda (${branch}). Fadlan dambiishaada ka tirtir dalabka No. 1 si aad makhaayadda u beddeli karto.`,
    errorOutOfStock: "Cuntadan hadda way dhammaatay, lama dalban karo.",
    errorChooseBranch: "Fadlan dooro laanta diyaarinaysa dalabkaaga.",
    errorInvalidBranch: "Fadlan dooro laan sax ah.",
    notAvailableInBranch: (branch: string) => `Badeecadan laga heli maayo laanta ${branch}.`,
    notAvailableAnywhere: "Badeecadan hadda laga heli maayo laan furan oo kale.",
    branchClosed: (branch: string) => `Laanta ${branch} hadda way xiran tahay.`,
    branchClosedShort: "Xiran",
    // Disponibilité programmée (V5.16)
    scheduleTime: (time: string) => time,
    scheduleHours: (start: string, end: string) => `Waxaa la heli karaa ${start} ilaa ${end}`,
    scheduleAllDay: "Waxaa la heli karaa maalinta oo dhan",
    scheduleVaries: "Saacaduhu way ku kala duwan yihiin laamaha",
    scheduleNext: (when: string) => `Marka xigta: ${when}`,
    scheduleOutside: "Alaabtan lama heli karo wakhtigan.",
    scheduleOutsideBranch: (branch: string) => `Alaabtan wakhtigan lagama heli karo laanta ${branch}.`,
    scheduleNoBranchNow: "Hadda ma jirto laan diyaarin karta alaabtan.",
    scheduleBadge: "Hadda lama heli karo",
    scheduleButton: "LAMA HELI KARO WAKHTIGAN",
    allBranchesClosed: "Dhammaan laamaha bixiya alaabtan hadda way xiran yihiin.",
    availableOnlyIn: "Waxaa laga heli karaa oo keliya laamaha hoose.",
    errorMissingChoices: (groups: string) =>
      `Fadlan samee doorashadaada: “${groups}” ka hor intaadan dambiisha ku darin.`,
    errorAddFailed: "Alaabtan lama dari karo: dhammaan alaabtu waa inay ka yimaadaan isla laanta.",
    decrease: (name: string) => `Yaree ${name}`,
    increase: (name: string) => `Kordhi ${name}`,
    decreaseQty: "Yaree tirada",
    increaseQty: "Kordhi tirada",
    estimatedTotal: "Wadarta la qiyaasay",
    outOfStockButton: "WAA DHAMMAADAY (LAMA HELI KARO)",
    added: "DAMBIISHA WAA LAGU DARAY!",
    addToCart: "KU DAR DAMBIISHA",
  },

  promotions: {
    badge: "Dalabyo gaar ah",
    title: "Dalabyadayada hadda",
    seeMenu: "Arag liiska oo dhan",
    order: "Dalbo",
  },

  delivery: {
    badge: "Gaarsiin degdeg ah oo Jabuuti ah",
    title: "Si degdeg ah laguugu keeno!",
    text: "Burger smash ah oo casiir leh, baradho shiilan oo qallalan iyo cabitaan qabow... Dhammaan waxaa laguugu keenayaa albaabkaaga iyagoo weli kulul! Maxaad sugaysaa?",
    inMinutes: "~30 daqiiqo gudahood",
    allCity: "Magaalada Jabuuti oo dhan",
    callDriver: "Wac gaarsiiyaha",
    orderVia: "Ku dalbo",
    hours: "Furan 7 maalmood toddobaadkii, 10:00 ilaa 23:00",
    scooterAlt: (name: string) => `Gaarsiiyaha degdegga ah ee ${name} oo mooto saaran`,
    whatsappGreeting: (name: string) =>
      `Salaan ${name}! Waxaan rabaa inaan sameeyo dalab gaarsiin ah oo Jabuuti ah.`,
  },

  footer: {
    tagline: "Cunto degdeg ah iyo hilib dubban • Jabuuti",
    openingHours: "Saacadaha furitaanka",
    openNow: "Hadda waa furan yahay",
    closedNow: "Hadda waa xiran yahay",
    dayClosed: "Xiran",
    open24: "24 saac furan",
    days: ["Isniin", "Talaado", "Arbaco", "Khamiis", "Jimco", "Sabti", "Axad"],
    yourCart: "Dambiishaada",
    cartReady: "Cuntooyinka aad dooratay waa diyaar in la dalbado",
    cartEmpty: "Dambiishaadu waa madhan tahay. Ka dooro cuntooyinka aad jeceshahay liiskayaga.",
    estimatedTotal: "Wadarta la qiyaasay",
    checkout: "U gudub dalabka",
    noProducts: "Weli dambiisha wax alaab ah kuma jiraan.",
    discover: "Arag cuntooyinkayaga →",
    terms: "Shuruudaha isticmaalka",
    rights: "Xuquuqda oo dhan way dhowran tahay",
  },

  closed: {
    title: "Waan xiran nahay",
    exceptionalTitle: "Xiritaan gaar ah",
    currentlyClosed: "Hadda waan xiran nahay. Dalabyada online-ka waxay dib u bilaabmi doonaan marka aan furno.",
    closedToday: "Maanta waan xiran nahay. Dalabyada online-ka waxay dib u bilaabmi doonaan marka aan furno.",
    exceptional: (start: string, end: string, reason: string) =>
      `Waan ka xunnahay! Makhaayaddayadu si gaar ah ayay u xiran tahay ${
        start === end ? `maalinta ${start}` : `laga bilaabo ${start} ilaa ${end}`
      }${reason ? ` (${reason})` : ""}. Raali ahaw dhibaatada; waxaan ku faraxsanaan doonnaa inaan ku soo dhaweyno marka aan dib u furno.`,
    reopening: "Dib u furitaan",
    nextOpening: (day: string, time: string) => `${day} saacadda ${time}`,
    opensShort: (when: string) => `Waxay furmaysaa ${when}`,
    today: "maanta",
    tomorrow: "berri",
    hoursTitle: "Saacadaha furitaanka:",
    admin: "Maamulka",
  },

  cartBar: {
    label: "Eegista dambiisha",
    myCart: "Dambiishayda",
    viewCart: "Arag dambiisha",
  },

  cart: {
    titleCart: "Dambiishayda",
    titleMode: "Nooca dalabka",
    titleSummary: "Soo koobid",
    subtitleMode: "Dooro sida aad u rabto inaad dalabkaaga u hesho",
    subtitleSummary: "Hubi doorashooyinkaaga iyo habka lacag-bixinta",
    back: "Dib u noqo",
    eg: "Tusaale:",
    clear: "Madhi",
    clearTitle: "Madhi dambiisha",
    closeCart: "Xir dambiisha",
    mixedBranches:
      "Hal dalab kuma jiri karto alaab ka timid makhaayado kala duwan. Fadlan dambiishaada ka saar alaabta laanta kale.",
    emptyTitle: "Dambiishaadu waa madhan tahay",
    emptyText: "Ku dar burger macaan, tacos iyo cabitaanno liiskayaga.",
    discoverMenu: "Arag liiska cuntada",
    removeItem: "Ka saar alaabta",
    decrease: "Yaree",
    increase: "Kordhi",

    chooseMode: "Dooro nooca dalabkaaga:",
    dineIn: "Halkan ku cun",
    delivery: "Gaarsiin",
    takeaway: "Qaado",
    selectModeTitle: "Dooro sida aad cuntadaada u heleyso",
    selectModeText: (modes: string[]) =>
      `Riix ${
        modes.length > 1 ? `${modes.slice(0, -1).join(", ")} ama ${modes[modes.length - 1]}` : modes[0] ?? ""
      } ee kor ku yaal si aad u aragto foomka ku habboon.`,
    dineInHeader: (branch: string) => `Dalabka miiska — Makhaayadda ${branch}`,
    deliveryHeader: (branch: string) => `Gaarsiinta guriga — Laanta ${branch}`,
    takeawayHeader: (branch: string) => `Dalab la qaato — Miiska adeegga ${branch}`,
    freeDeliveryNow: "GAARSIINTU HADDA WAA BILAASH!",
    yourName: "Magacaaga (ikhtiyaari)",
    phone: "Lambarka taleefanka",
    tableNumber: "Lambarka miiska",
    digits: "(tirooyin)",
    deliveryZone: "Aagga gaarsiinta",
    freeHours: (start: string, end: string) => `BILAASH (${start}-${end})`,
    deliveryUnavailable: (branch: string) =>
      `Laanta ${branch} ma bixiso gaarsiin. Fadlan dooro nooc kale oo dalab ah.`,
    branchUnavailable: (branch: string) =>
      `Laanta ${branch} hadda lama heli karo. Madhi dambiishaada, kadibna dooro laan kale.`,
    branchClosed: (branch: string) =>
      `Laanta ${branch} hadda way xiran tahay: dalabka lama diri karo. Isku day mar kale marka ay furanto, ama madhi gaadhigaaga si aad u doorato laan furan.`,
    itemsOutsideSchedule: (products: string) =>
      `Alaabtan lama heli karo wakhtigan: ${products}. Ka saar dambiishaada si aad u sii wadato.`,
    itemsUnavailableInBranch: (products: string, branch: string) =>
      `Badeecadahan laga heli maayo laanta ${branch}: ${products}. Ka saar dambiishaada si aad u sii wadato.`,
    selectZone: "-- Dooro aagga gaarsiinta --",
    zonesServedBy: "Aagagga ay laantu u adeegto",
    address: "Cinwaanka saxda ah ama calaamad",
    addressPlaceholder:
      "Sheeg waddada, xaafadda, dhismaha ama calaamad (tusaale: Avenue 13, farmashiyaha hortiisa)",
    pickupTime: "Waqtiga aad rabto inaad qaadato",
    selectPickup: "-- Dooro waqtiga qaadashada --",
    pickupOptions: [
      "Sida ugu dhakhsaha badan",
      "30 daqiiqo kadib",
      "45 daqiiqo kadib",
      "1 saac kadib",
      "Waqti go'an (ku qor qoraalka)",
    ],
    instructions: "Tilmaamo loogu talagalay makhaayadda (ikhtiyaari)",
    instructionsPlaceholder: "Doorashooyinka cuntada, basbaas la'aan, xasaasiyad, suugo gooni ah...",

    errorMode: "Fadlan kor ka dooro nooca dalabka",
    noModes: "Dalabka online-ka hadda lama heli karo. Fadlan si toos ah ula xiriir makhaayadda.",
    noModesBranch: (branch: string) =>
      `Laanta ${branch} ma laha hab adeeg (keenid, halkan ku cun, qaado) oo diyaar ah. Fadlan dooro laan kale ama si toos ah ula xiriir makhaayadda.`,
    errorPhoneEmpty: "Fadlan geli lambarka taleefankaaga",
    errorPhoneFormat: (country: string, example: string) =>
      `Lambarka mobaylka ee dalkan sax ma aha: ${country}.${example ? ` Tusaale: ${example}` : ""}`,
    phoneCountry: "Dalka taleefanka",
    phoneCountrySearch: "Raadi dal ama koodh",
    phoneCountryNone: "Dal lama helin.",
    errorTableEmpty: "Fadlan geli lambarka miiskaaga",
    errorTableDigits: "Lambarka miisku waa inuu ka koobnaadaa tirooyin oo keliya",
    errorZone: "Fadlan dooro aagga gaarsiinta",
    errorAddress: "Fadlan sheeg cinwaankaaga saxda ah ama calaamad gaarsiin",
    errorPickup: "Fadlan dooro waqtiga qaadashada",
    errorMixedSend:
      "Hal dalab kuma jiri karto alaab ka timid makhaayado kala duwan. Ka hor intaadan dirin, fadlan dambiishaada ka saar dalabka laanta kale.",
    errorPayment: "Fadlan dooro hab lacag-bixin ka hor intaadan dirin dalabkaaga.",
    errorPaymentInvalid: "Habka lacag-bixintu sax ma aha.",

    orderDineIn: "Dalab halkan lagu cunayo",
    orderDelivery: "Dalab gaarsiin ah",
    orderTakeaway: "Dalab la qaadanayo",
    branch: (name: string) => `Laanta ${name}`,
    table: "Miis:",
    tableNo: (n: string) => `Miiska No. ${n}`,
    zone: "Aag:",
    addressLabel: "Cinwaan:",
    pickupLabel: "Waqtiga qaadashada:",
    phoneLabel: "Taleefan:",
    nameLabel: "Magac:",
    whatsappDestination: "Halka WhatsApp loo dirayo:",
    note: "Qoraal:",
    orderedItems: (n: number) => `Cuntooyinka la dalbaday (${n}):`,
    paymentMode: "Habka lacag-bixinta",
    paymentHint: "Dooro habka lacag-bixinta maxalliga ah ee aad isticmaali doonto:",
    paymentNote:
      "ℹ️ Lacagta waxaad ku bixin doontaa barnaamijkaaga mobilka ee caadiga ah marka laguu keeno ama miiska adeegga.",
    editCartRetry: "Wax ka beddel dambiishaada, kadibna isku day mar kale.",
    sentTitle: (branch: string) => `Dalabka waxaa loo diray WhatsApp (${branch})!`,
    reference: (ref: string) => `Tixraaca dalabka: #${ref}`,
    sentText: (name: string, branch: string) =>
      `Kooxda ${name} ${branch} ayaa xaqiijin doonta dalabkaaga sida ugu dhakhsaha badan.`,
    finish: "Madhi dambiisha oo dhammee",

    subtotal: "Wadarta hoose ee alaabta",
    deliveryFee: "Kharashka gaarsiinta",
    toSelect: "Waa la dooranayaa",
    totalToPay: "Wadarta la bixinayo",
    checkout: "DALBO",
    seeSummary: "ARAG SOO KOOBIDDA",
    saving: "Dalabkaaga waa la kaydinayaa…",
    sendWhatsapp: (branch: string) => `Ku dir WhatsApp (${branch})`,

    paymentHintBranch: (branch: string) => `Hababka lacag-bixinta ee laanta ${branch} aqbasho:`,
    paymentNoMethods: (branch: string) =>
      `Weli ma jiro hab lacag-bixin oo laanta ${branch} diyaar u ah. Fadlan si toos ah ula xiriir makhaayadda.`,
    merchantCode: "Koodka ganacsadaha",
    copy: "Koobiyee",
    copied: "Waa la koobiyeeyay!",
    copyCode: "Koobiyee koodka ganacsadaha",
    copyFailed: "Lama koobiyeyn karo: koodka riix oo hay si aad u koobiyeyso.",
    scanQr: "Ku iskaan QR code-kan barnaamijkaaga lacag-bixinta",
    qrAlt: (name: string) => `QR code-ka lacag-bixinta ${name}`,
    payInstruction:
      "Koobiyee koodkayaga ganacsadaha, fur barnaamijkaaga lacag-bixinta, ku dheji koodka, kadibna bixi lacagta.",
    restaurantNote: "Tilmaamaha makhaayadda",
    payOnDelivery: "Lacagta waxaad bixinaysaa marka aad dalabkaaga hesho.",
    orderRefused: "Dalabka lama aqbalin:",
  },

  payments: {
    waafi: "Telesom / Waafi Mobile",
    dmoney: "Djibouti Telecom",
    exipay: "Lacag-bixin ammaan ah",
    sabapay: "Bangiga Islaamiga ee Saba",
    kakpay: "Boorsada mobilka",
    cacpay: "CAC Bank Mobile",
  },

  /** Invitation à installer l'application (V5.17). */
  install: {
    text: "Ku rakibo app-kayaga oo si fudud u dalbo!",
    textAfterOrder: "Dalabkaaga xiga hal taabasho! Ku rakibo app-kayaga.",
    button: "Ku rakib app-ka",
    later: "Hadhow",
    howTo: "Sida loo rakibo",
    understood: "Waan fahmay",
    steps: {
      ios: [
        "Taabo badhanka Wadaag (Share) ee browser-kaaga.",
        "Dooro “Add to Home Screen”.",
        "Taabo “Add”.",
      ],
      android: [
        "Fur liiska browser-ka (⋮ ama ≡).",
        "Dooro “Install app” ama “Add to Home screen”.",
        "Xaqiiji rakibidda.",
      ],
      desktop: [
        "Guji astaanta rakibidda ee midigta barta ciwaanka, ama fur liiska ⋮.",
        "Dooro “Install”.",
        "App-ku wuxuu ku furmayaa daaqad u gaar ah.",
      ],
      macSafari: [
        "Fur liiska “File” ee Safari.",
        "Dooro “Add to Dock”.",
        "Guji “Add”.",
      ],
      inApp: [
        "Boggan wuxuu ku dhex furan yahay app kale. Koobi ciwaanka bogga.",
        "Fur Chrome (Android) ama Safari (iPhone) oo ku dheji ciwaanka.",
        "Mar kale taabo “Ku rakib app-ka”.",
      ],
      unsupported: [
        "Browser-kani ma rakibi karo app-ka. Koobi ciwaanka bogga.",
        "Ku fur Chrome ama Edge, ama taleefankaaga.",
        "Mar kale guji “Ku rakib app-ka”.",
      ],
    },
    copyLink: "Koobi ciwaanka bogga",
    copied: "Ciwaanka waa la koobiyeeyay",
    preview: "Muuqaalka app-ka",
  },

  language: {
    choose: "Dooro luqaddaada",
    chooseHint: "Waad beddeli kartaa waqti kasta.",
    change: "Beddel luqadda",
    label: "Luqadda",
  },

  whatsapp: {
    newOrder: (name: string) => `${name} JABUUTI - DALAB CUSUB`,
    reference: "TIXRAAC",
    branch: "LAANTA DALABKA",
    branchWhatsapp: "WhatsApp-ka laanta",
    customerInfo: "XOGTA MACMIILKA",
    name: "Magac",
    notSpecified: "Lama sheegin",
    notSpecifiedF: "Lama sheegin",
    phone: "Taleefan",
    orderMode: "NOOCA DALABKA",
    mode: "Nooca",
    dineIn: "Halkan lagu cunayo 🍽️",
    delivery: "Gaarsiin 🛵",
    takeaway: "La qaadanayo 🥡",
    tableNumber: "Lambarka miiska",
    tableNo: (n: string) => `Miiska No. ${n}`,
    deliveryZone: "Aagga gaarsiinta",
    exactAddress: "Cinwaanka saxda ah",
    deliveryFee: "Kharashka gaarsiinta",
    freeOffer: (branch: string, start: string, end: string) =>
      `BILAASH (Dalab gaar ah ${branch} ${start}-${end}) 🎉`,
    pickupTime: "Waqtiga qaadashada la rabo",
    itemsDetail: "FAAHFAAHINTA ALAABTA LA DALBADAY",
    quantity: "Tirada",
    preparation: "Diyaarinta",
    optionsFallback: "Doorashooyin / Waxyaabo dheeri ah",
    itemSubtotal: "Wadarta hoose ee shayga",
    instructions: "TILMAAMO GAAR AH IYO XASAASIYAD",
    paymentTotal: "LACAG-BIXINTA IYO WADARTA GUUD",
    productsSubtotal: "Wadarta hoose ee alaabta",
    freeShort: "(BILAASH)",
    totalToPay: "WADARTA GUUD EE LA BIXINAYO",
    paymentMethod: "Habka lacag-bixinta la doortay",
    merchantCode: "Koodka ganacsadaha",
    thanks: "Fadlan ii xaqiiji in dalabkayga la helay! 🙏",
  },
};
