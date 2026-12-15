# NAAN STOP — Commande en ligne (Djibouti)

Site de commande pour le fast-food NAAN STOP (succursales EINGUELLA, BALBALA 11, BALBALA NOC) avec :

- **Site client** : menu, variations (obligatoires / extras), panier, choix de la succursale et de la zone de livraison, envoi de la commande sur WhatsApp.
- **Administration** (`/admin`) : commandes en temps réel, catégories, variations, produits (images, stock, promotions).
- **Supabase** : base de données multi-tenant (RLS), authentification, Storage des images, Realtime, prix calculés côté serveur.

Stack : Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript, Tailwind CSS v4, Supabase, déploiement Netlify.

---

## 1. Installation locale

```bash
npm install
npm run dev        # http://localhost:3000
```

Autres commandes : `npm run build`, `npm run start`, `npm run lint`, `npx tsc --noEmit`.

## 2. Variables d'environnement (`.env.local`)

```env
NEXT_PUBLIC_SUPABASE_URL=https://<projet>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<clé anon publique>
# Optionnel (par défaut : 00000000-0000-0000-0000-000000000001)
NEXT_PUBLIC_RESTAURANT_ID=00000000-0000-0000-0000-000000000001
```

Sans Supabase configuré, le site client fonctionne avec les données de démonstration (localStorage), mais **l'administration est inaccessible**.

## 3. Base de données Supabase

1. Ouvrir **Supabase → SQL Editor** et exécuter tout le fichier [`supabase.sql`](supabase.sql) (V5.16).
   Le script est ré-exécutable : les données du menu ne sont pas écrasées (`ON CONFLICT DO NOTHING`).
2. (Optionnel) [`seed_menu.sql`](seed_menu.sql) ne contient que le menu de départ — déjà inclus dans `supabase.sql`.
3. (Optionnel) Exécuter [`tests_verification_v5.sql`](tests_verification_v5.sql) pour vérifier RLS, prix serveur, règle des sauces, etc.

### Créer le premier compte administrateur (owner)

1. **Supabase → Authentication → Users → Add user** (email + mot de passe).
2. Dans le SQL Editor :

```sql
SELECT public.register_restaurant_owner(
  (SELECT id FROM auth.users WHERE email = 'votre-email@exemple.com'),
  '00000000-0000-0000-0000-000000000001'
);
```

3. Se connecter sur `/admin/login`.

Rôles (`restaurant_staff`) : `owner` (propriétaire de la plateforme, géré uniquement depuis Supabase) et `admin` ont accès à toute l'administration ; `staff` n'a accès qu'à la page **Commandes** (vérifié aussi côté serveur : RLS et RPC). Les comptes Admin et Staff se créent depuis **Administration → Personnel** (V5.12).

## 4. Configuration métier

| Élément | Fichier |
| --- | --- |
| Nom, description, email, logo, image de couverture, devise, langue, téléphone, limites de commande, réseaux sociaux | **Administration → Paramètres → Général** (enregistré dans la table `restaurants` de Supabase ; valeurs de secours dans [`lib/config.ts`](lib/config.ts)) |
| Livraison par branche (activée / désactivée), zones et frais de livraison | **Administration → Paramètres → Livraison** (colonne `branches.delivery_enabled`, table `delivery_zones`, RPC `admin_set_branch_delivery`, `admin_save_delivery_zone`, `admin_delete_delivery_zone`). Logique partagée : [`lib/delivery.ts`](lib/delivery.ts) ; données chargées par [`lib/context/DeliveryContext.tsx`](lib/context/DeliveryContext.tsx) (temps réel). Le serveur (`create_order_with_items`) recalcule les frais et refuse une zone d'une autre branche ou une branche sans livraison. **Livraison gratuite** (V5.8, même page) : interrupteur général `restaurants.free_delivery_enabled` + créneau par branche (`branches.free_delivery_enabled`, `free_delivery_start`, `free_delivery_end` en minutes 0–1439, heure locale du restaurant ; début > fin = créneau qui traverse minuit ; début = fin = toute la journée), RPC `admin_save_free_delivery`, panneau [`FreeDeliveryPanel.tsx`](components/admin/settings/FreeDeliveryPanel.tsx). Pendant le créneau les frais passent à 0 sans toucher aux prix des zones ; le serveur le vérifie avec `branch_free_delivery_now`. Les anciennes colonnes `delivery_zones.free_hour_*` ne sont plus utilisées (leur valeur a été reprise une fois dans la branche). Les succursales elles-mêmes se créent dans la table `branches` ; [`data/deliveryZones.ts`](data/deliveryZones.ts) ne sert plus qu'à la démo sans Supabase |
| Mode clair / sombre, style d'en-tête (moderne / classique), thème (Modern / Minimal / Grid), couleurs primaire et secondaire | **Administration → Paramètres → Apparence** (colonnes `display_mode`, `header_style`, `layout_theme`, `primary_color`, `secondary_color` de `restaurants`, RPC `admin_update_restaurant_appearance`). Toutes les nuances `primary-*` / `secondary-*` / `accent-*` sont calculées dans [`app/globals.css`](app/globals.css) ; avec la palette d'origine (#e11d48 / #eab308) les nuances exactes d'origine (rose, jaune, ambre) sont injectées par `BrandColors` ([`lib/context/SiteSettingsContext.tsx`](lib/context/SiteSettingsContext.tsx)). Bouton « Restaurer les couleurs d'origine » dans Apparence |
| Adresses et téléphones du pied de page, fermeture exceptionnelle, fuseau horaire, horaires d'ouverture, modes de commande par branche (Livraison / Sur place / À emporter) | **Administration → Paramètres → Entreprise** (colonnes `company_addresses`, `company_phones`, `closure_*`, `timezone`, `opening_hours_enabled`, `opening_hours` de `restaurants`, RPC `admin_update_restaurant_company`). **Options de service par branche** (V5.12) : colonnes `branches.delivery_enabled` (la même que dans Paramètres → Livraison), `service_dine_in`, `service_takeaway`, RPC `admin_set_branch_services`, panneau [`BranchServicesPanel.tsx`](components/admin/settings/BranchServicesPanel.tsx). Le panier n'affiche que les modes de la branche choisie ; le serveur refuse un mode désactivé et une commande sans branche, et bloque la branche si aucun mode n'est actif. Les anciennes colonnes `restaurants.service_*` ne sont plus utilisées (reprises une fois dans chaque branche). Logique horaire : [`lib/businessHours.ts`](lib/businessHours.ts) côté client, `restaurant_closed_reason` côté serveur (commandes refusées hors horaires ou mode désactivé). Fuseaux proposés : [`lib/timezones.ts`](lib/timezones.ts) + `v_allowed_tz` dans `supabase.sql` |
| Titre de l'onglet, description, mots-clés, favicon, image de partage social, Twitter/X, vérification Google Search Console, nom et icône de l'application installée | **Administration → Paramètres → SEO** (colonnes `seo_title`, `seo_description`, `seo_keywords`, `favicon_url`, `og_image_url`, `twitter_handle`, `twitter_card`, `google_site_verification` de `restaurants`, RPC `admin_update_restaurant_seo`). Règles communes : [`lib/seo.ts`](lib/seo.ts). Métadonnées générées côté serveur dans [`app/layout.tsx`](app/layout.tsx) (valeurs par défaut : nom, description, logo et couverture de Général) ; manifeste de l'application installée : [`app/manifest.ts`](app/manifest.ts) ; icônes PNG 180 / 192 / 512 / maskable générées depuis le favicon (PNG, JPG ou SVG) par [`app/app-icon/[file]/route.tsx`](app/app-icon/%5Bfile%5D/route.tsx). Ces réglages ne modifient pas le contenu des pages, seulement l'onglet du navigateur et les balises |
| Bloc « Livraison » de la page d'accueil (image, badge, titre, texte, indication de délai, zone, mention, boutons d'appel, contacts WhatsApp avec message pré-rempli, autres boutons/liens) | **Administration → Paramètres → Apparence → Modern → Personnaliser la page d'accueil → Livraison** (déplacé en V5.15 ; même colonne JSONB `restaurants.home_delivery`, RPC `admin_update_home_delivery`). Logique : [`lib/homeDelivery.ts`](lib/homeDelivery.ts) ; formulaire : [`HomeDeliveryPanel.tsx`](components/admin/settings/HomeDeliveryPanel.tsx) ; affichage : [`components/home/DeliverySection.tsx`](components/home/DeliverySection.tsx). Tant que rien n'est enregistré (`NULL`), le bloc garde ses textes d'origine et le téléphone principal de Général ; ensuite seules les informations du restaurant sont affichées (aucun numéro imposé). Images dans le dossier `delivery` de la bibliothèque |
| Disponibilité d'un produit par branche | Section **Disponible dans les branches** du formulaire produit (V5.14) : colonne `products.branch_slugs` (`NULL` = toutes les branches), paramètre `p_branch_slugs` de `admin_upsert_product`. Le produit reste visible partout ; la fiche produit et le panier ne proposent que ses branches et `create_order_with_items` refuse une autre branche |
| Textes, image et boutons de la page d'accueil du thème « Modern » | V5.15 : **Paramètres → Apparence → Modern → Personnaliser la page d'accueil** ([`ModernThemeEditor.tsx`](components/admin/settings/ModernThemeEditor.tsx)). Colonne JSONB `restaurants.home_content` (`NULL` = contenu d'origine), RPC `admin_update_home_content`, champs déclarés dans [`lib/homeContent.ts`](lib/homeContent.ts). Texte vide = élément masqué. Images dans le dossier `hero` de la bibliothèque |
| Traductions des textes du restaurant | V5.15 : `products.description_translations` (fiche produit), `restaurants.description_translations` (Général), traductions incluses dans `home_delivery` et `home_content`. Règle d'affichage ([`lib/translations.ts`](lib/translations.ts)) : traduction, sinon texte d'origine du site déjà traduit, sinon texte saisi par le restaurant |
| Horaires par branche | V5.15 : case **Horaires par branche** dans **Paramètres → Entreprise → Horaires d'ouverture** (`restaurants.branch_hours_enabled`, `branches.opening_hours`, RPC `admin_save_branch_hours`). Branche sans horaires = fermée. Contrôle sur la fiche produit, dans le panier et côté serveur (`branch_is_open` dans `create_order_with_items`) |
| Disponibilité programmée d'un produit (jours et heures) | V5.16 : fiche produit → **Inventaire → Disponibilité programmée** ([`ProductScheduleEditor.tsx`](components/admin/ProductScheduleEditor.tsx)). Colonne JSONB `products.availability_schedule` (`NULL` = jamais utilisée ; horaires communs + horaires propres par branche facultatifs), paramètre `p_availability_schedule` de `admin_upsert_product`. Calculée à partir de l'heure actuelle dans le fuseau du restaurant, sans tâche programmée : [`lib/productSchedule.ts`](lib/productSchedule.ts) côté site, `product_is_scheduled` dans `create_order_with_items` côté serveur. Indépendante de la rupture de stock, qui reste prioritaire, comme la fermeture d'une branche |
| Sonnerie et notifications des nouvelles commandes | V5.14 : [`components/admin/OrderAlerts.tsx`](components/admin/OrderAlerts.tsx) (sonnerie jusqu'au bouton de confirmation sous chaque commande, `orders.received_at`, RPC `staff_acknowledge_order`), réglages en bas de **Paramètres → Entreprise** (`admin_update_order_alerts`, 3 sonneries dans [`lib/orderAlerts.ts`](lib/orderAlerts.ts)). Notifications push : service worker [`public/sw.js`](public/sw.js), déclencheur `trg_orders_queue_push` (pg_net) → route [`app/api/order-push/route.ts`](app/api/order-push/route.ts). Les clés VAPID et l'adresse d'envoi sont dans la table privée `push_config` (à renseigner une fois dans l'éditeur SQL, jamais dans le code). iPhone : application installée sur l'écran d'accueil (iOS 16.4+) |
| Prix principal facultatif d'un produit | Champ **Prix** du formulaire produit (V5.13) : laissé vide, il est enregistré `NULL` dans `products.price` (différent d'un vrai prix de 0). Aucun prix n'est alors affiché pour ce produit (carte, promotions, fiche produit) ; à la commande, la base vaut 0 et le prix vient des variantes choisies (`create_order_with_items`) |
| Ordre d'affichage des produits | Champ **Ordre d'affichage** du formulaire produit (Menu → onglet Informations de base), colonne `products.display_order` (1 à 9999, vide = sans numéro), paramètre `p_display_order` de `admin_upsert_product`. Règle unique ([`lib/productOrder.ts`](lib/productOrder.ts)) appliquée par [`RestaurantContext`](lib/context/RestaurantContext.tsx) à l'accueil, aux promotions et à l'administration : numéros croissants, à numéro identique le plus ancien d'abord, puis les produits sans numéro par date de création |
| Moyens de paiement par branche (QR code, code marchand, logo, consigne) | **Administration → Paiements** (V5.11 ; table `payment_methods`, RPC `admin_save_payment_method` et `admin_delete_payment_method` ; images dans le dossier `payments` de la bibliothèque). Paiement manuel : le client scanne le QR ou copie le code marchand, aucune passerelle de paiement n'est branchée. Dès qu'une méthode est active, le panier n'affiche que les méthodes de la branche choisie et le serveur (`create_order_with_items`) refuse toute autre méthode ; une branche sans méthode active ne peut alors plus recevoir de commande. Sans aucune méthode active, l'ancienne liste (Waafi, D-Money…) reste utilisée. Fichiers : [`PaymentsTab.tsx`](components/admin/PaymentsTab.tsx), [`BranchPayments.tsx`](components/cart/BranchPayments.tsx), [`lib/payments.ts`](lib/payments.ts), [`PaymentContext.tsx`](lib/context/PaymentContext.tsx) |
| Comptes du personnel (Admin / Staff) | **Administration → Personnel** (V5.12 ; RPC `admin_list_staff`, `admin_create_staff_account`, `admin_delete_staff_account` ; colonnes `restaurant_staff.display_name` et `created_by`). Le compte est créé directement dans Supabase Auth (mot de passe chiffré bcrypt, e-mail considéré comme confirmé, aucun e-mail envoyé) sans changer la session de l'administrateur connecté. Un admin ne peut supprimer que les comptes qu'il a créés ; le propriétaire n'apparaît pas et ne peut pas être supprimé. Fichiers : [`StaffTab.tsx`](components/admin/StaffTab.tsx), [`lib/staff.ts`](lib/staff.ts) |
| Ordre des variantes sur la fiche d'un produit | Champ **Rang** de chaque groupe dans l'onglet **Variantes** du formulaire produit (V5.11 ; colonne JSONB `products.variation_order` = `{id_du_groupe: rang 1–999}`, paramètre `p_variation_order` de `admin_upsert_product`). Rang vide = affiché après, dans l'ordre par défaut. Règle : `variationsForProduct` dans [`lib/productOrder.ts`](lib/productOrder.ts) |
| Textes du site client (français, anglais, amharique, oromo, somali) | [`lib/i18n/fr.ts`](lib/i18n/fr.ts) (référence), [`en.ts`](lib/i18n/en.ts), [`am.ts`](lib/i18n/am.ts), [`om.ts`](lib/i18n/om.ts), [`so.ts`](lib/i18n/so.ts). **Paramètres → Général** : langue par défaut + « Langues activées » (colonne JSONB `restaurants.language_scopes` = `{langue: client / admin / both}`). Avec au moins deux langues « clients », une fenêtre obligatoire ([`LanguageGate.tsx`](components/layout/LanguageGate.tsx)) demande la langue à la première visite (mémorisée dans le navigateur, clé `shakpot_language`) et un bouton dans l'en-tête ([`LanguageSwitcher.tsx`](components/layout/LanguageSwitcher.tsx)) permet d'en changer. Les noms et descriptions saisis par le restaurant ne sont jamais traduits ; le message WhatsApp est toujours rédigé dans la langue par défaut du restaurant. L'administration reste en français pour l'instant (le choix « administration » est enregistré pour une future traduction) |
| Devises d'affichage (aucune conversion des prix) | [`lib/currency.ts`](lib/currency.ts) + liste autorisée dans `admin_update_restaurant_settings` |
| Pays du téléphone principal | [`lib/phoneCountries.ts`](lib/phoneCountries.ts) (validation : `libphonenumber-js`) + `v_dial_codes` dans `supabase.sql` |
| Règle des sauces (2 gratuites puis 50 FDJ) | `ProductModal` côté client, `create_order_with_items` côté serveur |

Les réseaux sociaux marqués « Inactif » (ou supprimés) dans Paramètres → Général ne s'affichent pas sur le site.
Les onglets de Paramètres sont déclarés dans [`components/admin/settings/settingsSections.ts`](components/admin/settings/settingsSections.ts) : pour développer une section, créer son composant dans ce dossier et l'y déclarer.

## 5. Fonctionnement des commandes

1. Le client valide son panier → appel RPC `create_order_with_items` (prix, livraison et sauces recalculés par le serveur).
2. La commande est enregistrée dans `orders` / `order_items` et apparaît en temps réel dans l'onglet **Commandes** de l'admin.
3. WhatsApp s'ouvre avec le récapitulatif et la référence `#XXXXXXXX`.

Si le serveur refuse la commande (produit en rupture, zone invalide…), un message d'erreur s'affiche. En cas de panne réseau, la commande est quand même envoyée par WhatsApp.

## 6. Déploiement (Netlify)

- Définir les variables d'environnement de la section 2 dans Netlify.
- Commande de build : `npm run build`.
- Le domaine Supabase est autorisé pour les images dans [`next.config.ts`](next.config.ts).

## Structure

```
app/                 pages (/, /admin/login, /admin/dashboard)
components/          UI (menu, panier, admin, layout)
lib/context/         RestaurantContext (menu + Supabase), CartContext
lib/supabase/        clients Supabase, upload Storage
lib/config.ts        identifiants et informations du restaurant
data/                succursales et zones de livraison
proxy.ts             protection des routes /admin (Next.js 16)
supabase.sql         schéma, RLS, RPC, seed
```
