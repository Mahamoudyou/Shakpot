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

1. Ouvrir **Supabase → SQL Editor** et exécuter tout le fichier [`supabase.sql`](supabase.sql) (V5.4).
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

Rôles (`restaurant_staff`) : `owner` et `admin` gèrent le menu ; `staff` voit les commandes et peut seulement changer la disponibilité des produits.

## 4. Configuration métier

| Élément | Fichier |
| --- | --- |
| Nom, description, email, logo, image de couverture, devise, langue, téléphone, limites de commande, réseaux sociaux | **Administration → Paramètres → Général** (enregistré dans la table `restaurants` de Supabase ; valeurs de secours dans [`lib/config.ts`](lib/config.ts)) |
| Succursales, zones, frais de livraison, gratuité EINGUELLA 11h–15h | [`data/deliveryZones.ts`](data/deliveryZones.ts) **et** tables `branches` / `delivery_zones` de `supabase.sql` (à garder alignés) |
| Textes du site client (français / anglais) | [`lib/i18n/fr.ts`](lib/i18n/fr.ts) (référence) et [`lib/i18n/en.ts`](lib/i18n/en.ts) ; langue choisie dans Paramètres → Général |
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
