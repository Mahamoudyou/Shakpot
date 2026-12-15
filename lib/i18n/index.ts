// ==============================================================================
// TRADUCTION DE L'INTERFACE CLIENT (architecture centralisée)
// - Un dictionnaire par langue (fr.ts = référence, en.ts…) ; pour ajouter une langue :
//   créer xx.ts typé `Dictionary`, l'ajouter à DICTIONARIES et à LANGUAGE_OPTIONS
//   (lib/siteSettings.ts), puis l'autoriser dans la RPC admin_update_restaurant_settings.
// - Langue active : celle choisie par le visiteur parmi les langues activées pour les clients
//   (Paramètres → Général → Langues), sinon la langue par défaut du restaurant.
// ==============================================================================

import { fr, type Dictionary } from "./fr";
import { en } from "./en";
import { am } from "./am";
import { om } from "./om";
import { so } from "./so";

export type { Dictionary };

const DICTIONARIES: Record<string, Dictionary> = { fr, en, am, om, so };

export function getDictionary(language: string | null | undefined): Dictionary {
  return DICTIONARIES[language ?? "fr"] ?? fr;
}

/**
 * Messages d'erreur renvoyés par la base (rédigés en français) → anglais.
 * Les noms de produits / zones / options contenus dans le message sont conservés tels quels.
 */
const SERVER_ERRORS_EN: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Restaurant inexistant ou temporairement fermé\.?$/, () => "This restaurant does not exist or is temporarily closed."],
  [/^Le restaurant est exceptionnellement fermé/, () => "The restaurant is exceptionally closed: online ordering is suspended until it reopens."],
  [/^Le restaurant est actuellement fermé/, () => "The restaurant is currently closed: online ordering will resume when it reopens."],
  [
    /^Le mode de commande « (.+) » n'est pas disponible pour la branche (.+?)\.?$/,
    (m) => `The “${({ Livraison: "Delivery", "Sur place": "Dine in", "À emporter": "Takeaway" } as Record<string, string>)[m[1]] ?? m[1]}” order type is not available for the ${m[2]} branch.`,
  ],
  [/^Aucun mode de service n'est disponible pour la branche (.+?)\.?$/, (m) => `No service option is available for the ${m[1]} branch.`],
  [/^Veuillez choisir la branche qui prépare votre commande/, () => "Please choose the branch that will prepare your order."],
  [
    /^Le mode de commande « (.+) » n'est pas disponible/,
    (m) => `The “${({ Livraison: "Delivery", "Sur place": "Dine in", "À emporter": "Takeaway" } as Record<string, string>)[m[1]] ?? m[1]}” order type is not available at the moment.`,
  ],
  [/^La livraison n'est pas disponible pour la branche (.+?)\.?$/, (m) => `Delivery is not available for the ${m[1]} branch.`],
  [/^Le produit « (.+) » n'est pas disponible dans la branche (.+?)\.?$/, (m) => `The product “${m[1]}” is not available at the ${m[2]} branch.`],
  [/^La branche est obligatoire pour une commande en livraison/, () => "A branch is required for delivery orders."],
  [/^Le numéro de téléphone du client est obligatoire\.?$/, () => "The customer's phone number is required."],
  [/^Numéro de téléphone invalide\.?$/, () => "Invalid phone number."],
  [
    /^Limite atteinte : (\d+) commande\(s\) maximum par période de (\d+) heure\(s\)/,
    (m) => `Limit reached: maximum ${m[1]} order(s) per ${m[2]}-hour period for this number. Please try again later.`,
  ],
  [/^Nom du client trop long/, () => "Customer name is too long (100 characters maximum)."],
  [/^Instructions trop longues/, () => "Instructions are too long (500 characters maximum)."],
  [/^Le numéro de table est obligatoire/, () => "A table number is required for dine-in orders."],
  [/^L'heure de retrait est obligatoire/, () => "A pickup time is required for takeaway orders."],
  [/^Moyen de paiement « (.+) » non reconnu/, (m) => `Payment method “${m[1]}” is not recognized or not supported.`],
  [/^Ce moyen de paiement n'est pas proposé par la branche choisie/, () => "This payment method is not offered by the selected branch."],
  [/^La branche « (.+) » est inconnue ou fermée/, (m) => `The branch “${m[1]}” is unknown or closed.`],
  [/^La branche (.+) est actuellement fermée/, (m) => `The ${m[1]} branch is currently closed: choose an open branch or try again during its opening hours.`],
  [/^L'adresse de livraison est obligatoire/, () => "A delivery address is required."],
  [/^La zone de livraison est obligatoire/, () => "A delivery area is required."],
  [/^La zone de livraison « (.+) » n'est pas desservie/, (m) => `The delivery area “${m[1]}” is not served by this restaurant.`],
  [/^La zone « (.+) » n'est pas desservie par la branche (.+?)\.?$/, (m) => `The area “${m[1]}” is not served by the ${m[2]} branch.`],
  [/^Le panier est vide/, () => "The cart is empty. At least one item is required."],
  [/^Nombre d'articles excessif/, () => "Too many items (maximum 50 items per order)."],
  [/^Quantité invalide/, () => "Invalid item quantity (must be between 1 and 100)."],
  [/^Le produit « (.+) » est actuellement en rupture de stock/, (m) => `The product “${m[1]}” is currently out of stock.`],
  [
    /^Le produit « (.+) » ne peut pas être commandé à cette heure-ci \(horaires : (.+) - (.+)\)/,
    (m) => `The product “${m[1]}” cannot be ordered at this time (hours: ${m[2]} - ${m[3]}).`,
  ],
  [/^Produit ID .+ invalide/, () => "A product in your cart is no longer available."],
  [/^L'option « (.+) » n'est pas autorisée pour le produit « (.+) »/, (m) => `The option “${m[1]}” is not allowed for the product “${m[2]}”.`],
  [/^Le groupe de variation « (.+) » n'autorise qu'une seule sélection/, (m) => `The “${m[1]}” choice allows only one selection.`],
  [/^Le choix d'une option pour « (.+) » est obligatoire pour le plat « (.+) »/, (m) => `A choice for “${m[1]}” is required for the dish “${m[2]}”.`],
  [/^Option dupliquée détectée dans l'article « (.+) »/, (m) => `Duplicate option detected in the item “${m[1]}”.`],
];

function toEnglish(message: string): string | null {
  for (const [pattern, translate] of SERVER_ERRORS_EN) {
    const match = message.match(pattern);
    if (match) return translate(match);
  }
  return null;
}

/**
 * Français : message d'origine. Anglais : traduction complète. Amharique / oromo / somali :
 * phrase d'introduction dans la langue du visiteur + détail en anglais (noms de plats conservés).
 */
export function translateServerError(message: string, language: string): string {
  if (language === "fr" || !DICTIONARIES[language]) return message;
  const english = toEnglish(message) ?? message;
  if (language === "en") return english;
  return `${DICTIONARIES[language].cart.orderRefused} ${english}`;
}
