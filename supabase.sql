-- ==============================================================================
-- SCRIPT SQL HAUTEMENT SÉCURISÉ & IDEMPOTENT : SHAKPOT SAAS MULTI-RESTAURANTS
-- Version 5.18 (Production Ready : Protection Owners, Tarifs Serveur, Zero-Trust Storage)
--
-- V5.18 :
--   * Téléphone du client de n'importe quel pays : create_order_with_items accepte 6 à 15 chiffres et
--     la limite de commandes compare les numéros internationaux en entier (les anciennes commandes,
--     enregistrées sans indicatif, restent reconnues sur leurs 8 derniers chiffres)
--
-- V5.17 :
--   * Personnel par branche : restaurant_staff.branch_slugs (NULL = toutes les branches, cas de tous les
--     comptes existants), fonction can_access_branch utilisée par les politiques RLS des commandes, la
--     confirmation de réception et les notifications ; RPC admin_set_staff_branches ;
--     admin_create_staff_account : p_branch_slugs ; admin_list_staff renvoie branch_slugs
--   * Gestion centralisée des branches (Paramètres → Entreprise) : RPC admin_save_branch,
--     admin_branch_usage, admin_delete_branch ; nettoyage des données liées par le déclencheur
--     trg_branches_cleanup (l'historique des commandes est toujours conservé)
--   * Les branches et zones de départ ne sont insérées que si le restaurant n'a encore aucune branche
--
-- V5.16 :
--   * Disponibilité programmée des produits : products.availability_schedule (jours, heure de début et
--     de fin, horaires propres à une branche facultatifs ; NULL = fonction jamais utilisée) ;
--     admin_upsert_product : p_availability_schedule ; create_order_with_items refuse un produit hors
--     de son créneau. Indépendant de la rupture de stock (products.is_available).
--
-- V5.15 :
--   * Traductions des contenus saisis par le restaurant : products.description_translations,
--     restaurants.description_translations, restaurants.home_delivery → "translations"
--     (langues fr, en, am, om, so ; traduction absente = texte d'origine)
--   * Premier thème personnalisable (Paramètres → Apparence) : restaurants.home_content
--     (Hero, menu, en-tête, pied de page) et RPC admin_update_home_content
--   * Horaires PAR BRANCHE : restaurants.branch_hours_enabled, branches.opening_hours
--     (NULL = non configurés = branche fermée quand l'option est active), RPC admin_save_branch_hours,
--     fonctions schedule_is_open / branch_is_open ; create_order_with_items refuse une branche fermée
--
-- V5.14 :
--   * Disponibilité des produits PAR BRANCHE (products.branch_slugs, NULL = toutes les branches) ;
--     admin_upsert_product : p_branch_slugs ; create_order_with_items refuse un produit hors de sa branche
--   * Alertes de nouvelles commandes : orders.received_at / received_by (réception confirmée),
--     restaurants.order_alert_enabled / order_alert_sound, RPC staff_acknowledge_order /
--     admin_update_order_alerts ; notifications push (pg_net + tables push_config / push_subscriptions /
--     push_queue, déclencheur trg_orders_queue_push, RPC staff_register_push / staff_unregister_push /
--     staff_send_test_push / get_push_public_key / push_claim / push_remove_endpoints)
--
-- V5.13 :
--   * Prix principal du produit facultatif : products.price peut être NULL (aucun prix affiché),
--     distinct d'un vrai prix de 0 FDJ ; admin_upsert_product l'accepte ; à la commande la base vaut 0
--   * Livraison : l'adresse ou le repère précis devient facultatif (la zone reste obligatoire)
--
-- V5.12 :
--   * Administration → Personnel : comptes Admin / Staff créés dans Supabase Auth par les RPC
--     admin_list_staff / admin_create_staff_account / admin_delete_staff_account
--     (restaurant_staff.display_name / created_by ; un admin ne supprime que les comptes qu'il a créés ;
--     plus aucune écriture directe sur restaurant_staff depuis le site ; owners jamais gérés ici)
--   * Le rôle Staff n'a plus accès qu'aux Commandes : disponibilité des plats et envoi d'images
--     réservés aux owners / admins
--   * Options de service PAR BRANCHE (branches.service_dine_in / service_takeaway + delivery_enabled),
--     RPC admin_set_branch_services ; reprise unique des anciens réglages restaurants.service_* ;
--     create_order_with_items vérifie les modes de LA branche de la commande
-- V5.11 :
--   * Administration → Paiements : table payment_methods (une branche par méthode, QR code, code marchand,
--     logo, consigne), RPC admin_save_payment_method / admin_delete_payment_method ; create_order_with_items
--     n'accepte que les méthodes de la branche de la commande (orders.payment_method_id)
--   * Ordre des variantes propre à chaque produit (products.variation_order, p_variation_order)
--   * Langues : amharique, oromo, somali + périmètre client / admin (restaurants.language_scopes)
-- V5.10 :
--   * Produits : ordre d'affichage manuel (products.display_order, 1 = premier ; NULL = après les produits
--     numérotés) ; RPC admin_upsert_product : nouveau paramètre p_display_order
--   * Paramètres → Livraison : bloc « Livraison » de la page d'accueil (restaurants.home_delivery)
--     et RPC admin_update_home_delivery
-- V5.9 :
--   * Paramètres → SEO : titre du site, description, mots-clés, favicon, image de partage social,
--     identifiant et type de carte Twitter/X, vérification Google Search Console
--     (colonnes seo_* / favicon_url / og_image_url / twitter_* / google_site_verification de restaurants)
--   * RPC admin_update_restaurant_seo
-- V5.8 :
--   * Paramètres → Livraison → Livraison gratuite : interrupteur général (restaurants.free_delivery_enabled)
--     et créneau PAR BRANCHE (branches.free_delivery_enabled / free_delivery_start / free_delivery_end,
--     en minutes depuis minuit, heure locale du restaurant ; un créneau peut traverser minuit)
--   * RPC admin_save_free_delivery ; fonctions minute_in_window / branch_free_delivery_now
--   * create_order_with_items : frais à 0 pendant le créneau de la branche (remplace l'ancien créneau
--     par zone delivery_zones.free_hour_start / free_hour_end, migré une seule fois puis ignoré)
-- V5.7 :
--   * Paramètres → Livraison : activation de la livraison PAR BRANCHE (branches.delivery_enabled),
--     zones avec description, RPC admin_set_branch_delivery / admin_save_delivery_zone / admin_delete_delivery_zone
--   * create_order_with_items : en livraison, branche obligatoire, livraison activée pour la branche
--     et zone appartenant strictement à cette branche
--   * Seeds des branches et des zones non destructifs (ne réécrasent plus les réglages de l'administration)
--   * Realtime sur branches et delivery_zones
-- V5.6 :
--   * Paramètres → Entreprise : adresses et téléphones du pied de page, fermeture exceptionnelle,
--     fuseau horaire, horaires d'ouverture, modes de commande (livraison / sur place / à emporter)
--   * create_order_with_items refuse les commandes hors horaires, pendant une fermeture
--     exceptionnelle ou pour un mode désactivé ; livraison gratuite calculée dans le fuseau du restaurant
--   * RPC admin_update_restaurant_company + fonction publique restaurant_closed_reason
---- V5.5 :
--   * Paramètres → Apparence : mode d'affichage, style d'en-tête, thème par défaut, palette de couleurs
--     + RPC admin_update_restaurant_appearance
--
-- V5.4 :
--   * Devises : FDJ, USD, CAD, GBP, ETB, SOS, EUR, XOF, XAF (affichage uniquement, aucune conversion)
--   * Langues : français et anglais
--   * Téléphone : pays choisi (phone_country) vérifié avec l'indicatif du numéro
--
-- V5.3 :
--   * Paramètres « Général » en base (nom, description, email, logo, couverture, devise, langue,
--     téléphone, limites de commande, réseaux sociaux) + RPC admin_update_restaurant_settings
--   * Limite de commandes par numéro appliquée par create_order_with_items
--   * Le seed du restaurant n'écrase plus les paramètres modifiés dans l'administration
--
-- V5.2 :
--   * RPC admin_* sécurisées (vérification is_restaurant_admin, plus aucun accès anon)
--   * RPC de gestion des variations (groupes + options en une transaction)
--   * Branches (EINGUELLA / BALBALA 11 / BALBALA NOC) et zones de livraison alignées sur le site
--   * Règle des sauces et livraison gratuite horaire appliquées côté serveur
--   * Produits épuisés visibles publiquement (affichés « Rupture de stock »)
--   * Publication Realtime configurée
--   * Seeds non destructifs : relancer le script n'écrase plus les modifications faites dans l'admin
--
-- Ce script est idempotent : il peut être exécuté plusieurs fois dans le SQL Editor de Supabase.
-- ==============================================================================

-- 1. EXTENSIONS SYSTÈME
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 2. TABLE DES RESTAURANTS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.restaurants (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  logo_url TEXT,
  phone TEXT,
  address TEXT,
  currency TEXT DEFAULT 'FDJ' NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'FDJ';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- V5.3 : paramètres « Général » gérés depuis l'administration (Paramètres → Général)
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS cover_url TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'fr';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS order_limit_max INTEGER;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS order_limit_period_hours INTEGER;
-- NULL = jamais configuré (le site utilise alors ses valeurs par défaut) ; '[]' = aucun réseau
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS social_links JSONB;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now());
-- V5.4 : pays du téléphone principal (code ISO à 2 lettres, ex. « DJ »)
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS phone_country TEXT;
-- V5.5 : Paramètres → Apparence (valeurs par défaut = apparence actuelle du site)
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS display_mode TEXT DEFAULT 'light';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS header_style TEXT DEFAULT 'modern';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS layout_theme TEXT DEFAULT 'modern';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS primary_color TEXT DEFAULT '#e11d48';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS secondary_color TEXT DEFAULT '#eab308';
-- V5.6 : Paramètres → Entreprise
-- Adresses (tableau de textes) et numéros [{label, number}] affichés dans le pied de page.
-- NULL = jamais configuré (valeurs initiales reprises du site ci-dessous).
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS company_addresses JSONB;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS company_phones JSONB;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS closure_enabled BOOLEAN DEFAULT false;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS closure_start DATE;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS closure_end DATE;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS closure_reason TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'Africa/Djibouti';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS opening_hours_enabled BOOLEAN DEFAULT false;
-- 7 jours (lundi → dimanche) : [{closed, open "HH:MM", close "HH:MM"}]
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS opening_hours JSONB;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS service_delivery BOOLEAN DEFAULT true;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS service_dine_in BOOLEAN DEFAULT true;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS service_takeaway BOOLEAN DEFAULT true;
-- V5.8 : interrupteur général de la livraison gratuite (créneaux par branche dans public.branches)
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
-- V5.9 : Paramètres → SEO (NULL = valeur par défaut : nom du restaurant, description de Général,
-- logo de Général, image de couverture). N'affecte que les métadonnées, pas le contenu des pages.
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS seo_title TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS seo_description TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS seo_keywords JSONB;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS favicon_url TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS og_image_url TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS twitter_handle TEXT;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS twitter_card TEXT DEFAULT 'summary_large_image';
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS google_site_verification TEXT;
-- V5.10 : Paramètres → Livraison → bloc « Livraison » de la page d'accueil (textes, image, numéros
-- d'appel, contacts WhatsApp, boutons). NULL = jamais configuré : contenu d'origine + téléphone principal.
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS home_delivery JSONB;
-- V5.11 : langues activées et leur périmètre : {"fr":"both","en":"client","am":"admin"}
-- (client = site public, admin = administration, both = les deux). NULL = langue par défaut seule.
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS language_scopes JSONB;
-- V5.15 : traductions de la description : {"en":"…","so":"…"}. NULL = aucune (texte d'origine affiché).
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS description_translations JSONB;
-- V5.15 : contenu personnalisé du premier thème (Paramètres → Apparence). NULL = contenu d'origine du site.
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS home_content JSONB;
-- V5.15 : horaires indépendants par branche (branches.opening_hours). false = horaires généraux seuls.
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS branch_hours_enabled BOOLEAN NOT NULL DEFAULT false;

-- Insertion idempotente du restaurant principal.
-- V5.3 : DO NOTHING → relancer le script n'écrase plus les paramètres modifiés dans l'administration.
INSERT INTO public.restaurants (id, name, slug, phone, currency, is_active)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'NAAN STOP',
  'shakpot',
  '+25377377502',
  'FDJ',
  true
)
ON CONFLICT (id) DO NOTHING;

-- V5.6 : reprise en base des coordonnées et horaires jusqu'ici écrits en dur dans le pied de page
-- (une seule fois : uniquement si l'onglet Entreprise n'a jamais été enregistré).
UPDATE public.restaurants
SET company_addresses = '["Djibouti-ville : Centre-Ville, EINGUELLA et Balbala"]'::jsonb,
    company_phones = '[{"label":"EINGUELLA","number":"+25377711448"},{"label":"BALBALA 11","number":"+25377028142"},{"label":"BALBALA NOC","number":"+25377239952"}]'::jsonb,
    opening_hours = '[{"closed":false,"open":"10:00","close":"00:00"},{"closed":false,"open":"10:00","close":"00:00"},{"closed":false,"open":"10:00","close":"00:00"},{"closed":false,"open":"10:00","close":"00:00"},{"closed":false,"open":"17:00","close":"00:00"},{"closed":false,"open":"10:00","close":"00:00"},{"closed":false,"open":"10:00","close":"00:00"}]'::jsonb,
    opening_hours_enabled = true
WHERE id = '00000000-0000-0000-0000-000000000001' AND company_addresses IS NULL;
-- Valeurs initiales des nouveaux paramètres (uniquement si jamais renseignés : non destructif)
UPDATE public.restaurants
SET description = 'Découvrez NAAN STOP, votre fast-food à Djibouti. Commandez en ligne vos plats préférés et faites-vous livrer rapidement.'
WHERE id = '00000000-0000-0000-0000-000000000001' AND description IS NULL;

UPDATE public.restaurants
SET email = 'contact@shakpot.dj'
WHERE id = '00000000-0000-0000-0000-000000000001' AND email IS NULL;

UPDATE public.restaurants
SET social_links = '[
  {"id": "seed-whatsapp", "platform": "whatsapp", "value": "25377377502", "is_active": true},
  {"id": "seed-tiktok", "platform": "tiktok", "value": "https://www.tiktok.com/@naanstop.fastfood", "is_active": true},
  {"id": "seed-instagram", "platform": "instagram", "value": "https://www.instagram.com/naanstop.dj/", "is_active": true},
  {"id": "seed-facebook", "platform": "facebook", "value": "https://www.facebook.com/search/top?q=Naan-STOP%20fast-food", "is_active": true}
]'::JSONB
WHERE id = '00000000-0000-0000-0000-000000000001' AND social_links IS NULL;

UPDATE public.restaurants SET language = 'fr' WHERE language IS NULL;

-- Ancien format d'affichage du téléphone (« +253 77 37 75 02 ») → format international compact
UPDATE public.restaurants
SET phone = '+' || regexp_replace(phone, '\D', '', 'g')
WHERE phone IS NOT NULL AND phone ~ '\s';

-- V5.4 : pays du téléphone déduit de l'indicatif (uniquement si jamais renseigné)
UPDATE public.restaurants SET phone_country = 'DJ'
WHERE phone_country IS NULL AND (phone IS NULL OR phone LIKE '+253%');

-- ==============================================================================
-- 2 bis. TABLE DES BRANCHES (POINTS DE VENTE) — gérées dans Paramètres → Entreprise (V5.17)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  whatsapp_phone TEXT NOT NULL,
  display_phone TEXT,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_branch_slug_per_restaurant UNIQUE (restaurant_id, slug)
);

-- V5.7 : livraison activée / désactivée par branche (Paramètres → Livraison)
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS delivery_enabled BOOLEAN NOT NULL DEFAULT true;
-- V5.8 : livraison gratuite par branche (créneau en minutes depuis minuit, heure locale du restaurant ;
-- début > fin = créneau qui traverse minuit ; début = fin = toute la journée)
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS free_delivery_start SMALLINT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS free_delivery_end SMALLINT;
DO $branch_free_checks$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'branches_free_delivery_window_check') THEN
    ALTER TABLE public.branches ADD CONSTRAINT branches_free_delivery_window_check CHECK (
      (free_delivery_start IS NULL OR free_delivery_start BETWEEN 0 AND 1439)
      AND (free_delivery_end IS NULL OR free_delivery_end BETWEEN 0 AND 1439)
      AND (NOT free_delivery_enabled OR (free_delivery_start IS NOT NULL AND free_delivery_end IS NOT NULL))
    );
  END IF;
END $branch_free_checks$;

-- V5.12 : options de service PAR BRANCHE (Paramètres → Entreprise → Options de service).
-- Livraison = branches.delivery_enabled (même réglage que Paramètres → Livraison) ;
-- Sur place = service_dine_in ; À emporter = service_takeaway.
-- Reprise unique (au premier passage) des anciens réglages généraux du restaurant
-- (restaurants.service_*) : chaque branche garde exactement les modes qui étaient disponibles.
DO $branch_services$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'branches' AND column_name = 'service_dine_in'
  ) THEN
    ALTER TABLE public.branches ADD COLUMN service_dine_in BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE public.branches ADD COLUMN service_takeaway BOOLEAN NOT NULL DEFAULT true;
    UPDATE public.branches b
    SET service_dine_in = coalesce(r.service_dine_in, true),
        service_takeaway = coalesce(r.service_takeaway, true),
        delivery_enabled = b.delivery_enabled AND coalesce(r.service_delivery, true)
    FROM public.restaurants r
    WHERE r.id = b.restaurant_id;
  END IF;
END $branch_services$;

-- V5.15 : horaires propres à la branche, 7 jours (lundi → dimanche) : [{closed, open "HH:MM", close "HH:MM"}].
-- Utilisés uniquement si restaurants.branch_hours_enabled ; NULL = non configurés (branche alors fermée).
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS opening_hours JSONB;

-- Branches de départ du premier restaurant. V5.17 : insérées UNIQUEMENT s'il n'a encore aucune branche
-- (une branche supprimée ou renommée dans l'administration n'est jamais recréée par ce script).
INSERT INTO public.branches (restaurant_id, slug, name, whatsapp_phone, display_phone, is_active)
SELECT v.restaurant_id::uuid, v.slug, v.name, v.whatsapp_phone, v.display_phone, v.is_active
FROM (VALUES
  ('00000000-0000-0000-0000-000000000001', 'einguella', 'EINGUELLA', '25377711448', '+253 77 71 14 48', true),
  ('00000000-0000-0000-0000-000000000001', 'balbala_11', 'BALBALA 11', '25377028142', '+253 77 02 81 42', true),
  ('00000000-0000-0000-0000-000000000001', 'balbala_noc', 'BALBALA NOC', '25377239952', '+253 77 23 99 52', true)
) AS v (restaurant_id, slug, name, whatsapp_phone, display_phone, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.restaurant_id = v.restaurant_id::uuid)
ON CONFLICT (restaurant_id, slug) DO NOTHING;

-- ==============================================================================
-- 3. TABLE DES ZONES DE LIVRAISON OFFICIELLES (TARIFS CÔTÉ SERVEUR)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
  zone_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  estimated_time TEXT,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_zone_slug_per_restaurant UNIQUE (restaurant_id, zone_slug)
);

ALTER TABLE public.delivery_zones ADD COLUMN IF NOT EXISTS estimated_time TEXT;
ALTER TABLE public.delivery_zones ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
-- Branche qui dessert la zone (slug de public.branches)
ALTER TABLE public.delivery_zones ADD COLUMN IF NOT EXISTS branch_slug TEXT;
-- Créneau de livraison gratuite (heures locales de Djibouti, borne de fin exclue). NULL = jamais gratuit.
ALTER TABLE public.delivery_zones ADD COLUMN IF NOT EXISTS free_hour_start INTEGER;
ALTER TABLE public.delivery_zones ADD COLUMN IF NOT EXISTS free_hour_end INTEGER;
-- V5.7 : description libre affichée dans Paramètres → Livraison
ALTER TABLE public.delivery_zones ADD COLUMN IF NOT EXISTS description TEXT;

-- Zones initiales de SHAKPOT. V5.7 : insérées UNE SEULE FOIS (si le restaurant n'a encore aucune zone),
-- pour ne jamais recréer une zone supprimée ni écraser un tarif modifié dans Paramètres → Livraison.
DO $seed_zones$
BEGIN
IF NOT EXISTS (SELECT 1 FROM public.delivery_zones WHERE restaurant_id = '00000000-0000-0000-0000-000000000001')
   -- V5.17 : seulement si les branches de départ existent (jamais de zone rattachée à une branche supprimée)
   AND (SELECT count(*) FROM public.branches
        WHERE restaurant_id = '00000000-0000-0000-0000-000000000001' AND slug IN ('einguella', 'balbala_11', 'balbala_noc')) = 3 THEN
INSERT INTO public.delivery_zones (restaurant_id, zone_slug, name, branch_slug, price, estimated_time, free_hour_start, free_hour_end, is_active)
VALUES
  -- BALBALA 11
  ('00000000-0000-0000-0000-000000000001', 'b11_hayableh', 'Hayableh', 'balbala_11', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'b11_barwaqo1', 'Barwaqo 1', 'balbala_11', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'b11_hodan', 'Hodan', 'balbala_11', 200, '20-30 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'b11_pk12', 'PK12', 'balbala_11', 200, '30-40 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'b11_pk13', 'PK13', 'balbala_11', 200, '30-40 min', NULL, NULL, true),
  -- BALBALA NOC
  ('00000000-0000-0000-0000-000000000001', 'bnoc_ancien', 'Balbala Ancien', 'balbala_noc', 200, '20-30 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_barwaqo2', 'Barwaqo 2', 'balbala_noc', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_cheikh_moussa', 'Cheikh Moussa', 'balbala_noc', 200, '20-30 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_cheikh_osman', 'Cité Cheikh Osman', 'balbala_noc', 200, '20-30 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_vietnam', 'Vietnam', 'balbala_noc', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_ambouli', 'Ambouli', 'balbala_noc', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_stade', 'Cité du Stade', 'balbala_noc', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_aviation', 'Aviation', 'balbala_noc', 200, '25-35 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_haramous', 'Haramous', 'balbala_noc', 200, '30-40 min', NULL, NULL, true),
  ('00000000-0000-0000-0000-000000000001', 'bnoc_gabode', 'Gabode', 'balbala_noc', 200, '25-35 min', NULL, NULL, true),
  -- EINGUELLA (livraison gratuite de 11h00 à 15h00)
  ('00000000-0000-0000-0000-000000000001', 'eng_saoudite', 'Cité Saoudite', 'einguella', 200, '20-30 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_rassdika', 'Commune Rassdika', 'einguella', 200, '20-30 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_boulaos', 'Commune Boulaos', 'einguella', 200, '20-30 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q1', 'Q1', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q2', 'Q2', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q3', 'Q3', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q4', 'Q4', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q5', 'Q5', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q6', 'Q6', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q7', 'Q7', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_q7bis', 'Q7 bis', 'einguella', 200, '15-25 min', 11, 15, true),
  ('00000000-0000-0000-0000-000000000001', 'eng_fnp', 'FNP', 'einguella', 200, '20-30 min', 11, 15, true)
ON CONFLICT (restaurant_id, zone_slug) DO NOTHING;
END IF;
END $seed_zones$;

-- Désactivation des anciennes zones V5.1 qui ne correspondent plus au site
UPDATE public.delivery_zones
SET is_active = false
WHERE restaurant_id = '00000000-0000-0000-0000-000000000001'
  AND zone_slug IN ('centre_ville', 'heron_marabout', 'haramous', 'gabode', 'boulaos', 'balbala_centre', 'balbala_sud', 'pk12_doraleh');

-- V5.8 : migration UNIQUE de l'ancien créneau gratuit « par zone » (ex. EINGUELLA 11h-15h) vers la
-- branche. Ne s'applique qu'aux branches jamais configurées (free_delivery_start IS NULL) : une offre
-- modifiée ou désactivée dans l'administration n'est jamais réactivée en ré-exécutant ce script.
-- Les colonnes delivery_zones.free_hour_* sont conservées (historique) mais ne sont plus utilisées.
DO $migrate_free_delivery$
BEGIN
  WITH legacy AS (
    SELECT z.restaurant_id, z.branch_slug,
           min(z.free_hour_start) AS h_start, max(z.free_hour_end) AS h_end
    FROM public.delivery_zones z
    WHERE z.is_active = true
      AND z.branch_slug IS NOT NULL
      AND z.free_hour_start BETWEEN 0 AND 23
      AND z.free_hour_end BETWEEN 1 AND 24
    GROUP BY z.restaurant_id, z.branch_slug
  ),
  migrated AS (
    UPDATE public.branches b
    SET free_delivery_enabled = true,
        free_delivery_start = (l.h_start * 60)::SMALLINT,
        free_delivery_end = ((l.h_end * 60) % 1440)::SMALLINT
    FROM legacy l
    WHERE b.restaurant_id = l.restaurant_id
      AND b.slug = l.branch_slug
      AND b.free_delivery_start IS NULL
      AND b.free_delivery_end IS NULL
    RETURNING b.restaurant_id
  )
  UPDATE public.restaurants r
  SET free_delivery_enabled = true
  WHERE r.id IN (SELECT DISTINCT restaurant_id FROM migrated);
END $migrate_free_delivery$;

-- ==============================================================================
-- 4. TABLE DES DOMAINES PERSONNALISÉS (SANS AUTO-VALIDATION)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.restaurant_domains (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
  domain TEXT UNIQUE NOT NULL,
  is_verified BOOLEAN DEFAULT false NOT NULL,
  verification_token TEXT DEFAULT encode(gen_random_bytes(24), 'hex') NOT NULL,
  verified_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.restaurant_domains ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT false;
ALTER TABLE public.restaurant_domains ADD COLUMN IF NOT EXISTS verification_token TEXT;
ALTER TABLE public.restaurant_domains ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP WITH TIME ZONE;

-- Insertion du domaine de référence pour SHAKPOT (NON vérifié par défaut, exige validation réelle)
INSERT INTO public.restaurant_domains (restaurant_id, domain, is_verified, verified_at)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'shakpot.dj',
  false,
  NULL
)
ON CONFLICT (domain) DO NOTHING;

-- ==============================================================================
-- 5. TABLE DU PERSONNEL & RÔLES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.restaurant_staff (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role TEXT CHECK (role IN ('owner', 'admin', 'staff')) DEFAULT 'staff' NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_restaurant_user UNIQUE (restaurant_id, user_id)
);

ALTER TABLE public.restaurant_staff ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'staff';
-- V5.12 : page Personnel. Nom affiché du membre et compte qui l'a créé (règle de suppression :
-- un admin ne supprime que les comptes qu'il a lui-même créés).
ALTER TABLE public.restaurant_staff ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE public.restaurant_staff ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
-- V5.17 : branches dont un membre Staff reçoit et voit les commandes (slugs de public.branches).
-- NULL = toutes les branches, y compris les futures (cas de tous les comptes existants) ; {} = aucune.
-- Sans effet pour les rôles owner et admin, qui voient toujours toutes les branches.
ALTER TABLE public.restaurant_staff ADD COLUMN IF NOT EXISTS branch_slugs TEXT[];
CREATE INDEX IF NOT EXISTS idx_restaurant_staff_created_by ON public.restaurant_staff (created_by);

-- ==============================================================================
-- 6. FONCTIONS HELPER DE SÉCURITÉ RLS (SECURITY DEFINER)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_restaurant_member(
  lookup_restaurant_id UUID,
  required_roles TEXT[] DEFAULT ARRAY['owner', 'admin', 'staff']
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT CASE 
    WHEN (auth.jwt() ->> 'role') = 'service_role' THEN TRUE
    WHEN auth.uid() IS NULL THEN FALSE
    ELSE EXISTS (
      SELECT 1 
      FROM public.restaurant_staff
      WHERE user_id = auth.uid()
        AND restaurant_id = lookup_restaurant_id
        AND role = ANY(required_roles)
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_restaurant_admin(lookup_restaurant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT public.is_restaurant_member(lookup_restaurant_id, ARRAY['owner', 'admin']);
$$;

CREATE OR REPLACE FUNCTION public.is_restaurant_owner(lookup_restaurant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT public.is_restaurant_member(lookup_restaurant_id, ARRAY['owner']);
$$;

-- V5.17 : le compte connecté a-t-il accès aux commandes de cette branche ?
-- owner / admin : toujours ; staff : toutes les branches (branch_slugs NULL) ou celles qui lui sont affectées.
CREATE OR REPLACE FUNCTION public.can_access_branch(lookup_restaurant_id UUID, lookup_branch_slug TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT CASE
    WHEN (auth.jwt() ->> 'role') = 'service_role' THEN TRUE
    WHEN auth.uid() IS NULL THEN FALSE
    ELSE EXISTS (
      SELECT 1
      FROM public.restaurant_staff
      WHERE user_id = auth.uid()
        AND restaurant_id = lookup_restaurant_id
        AND (role IN ('owner', 'admin') OR branch_slugs IS NULL OR lookup_branch_slug = ANY(branch_slugs))
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.can_access_branch(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_branch(UUID, TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_user_restaurant_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT restaurant_id 
  FROM public.restaurant_staff
  WHERE user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.is_restaurant_member FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_restaurant_admin FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_restaurant_owner FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_user_restaurant_ids FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_restaurant_member TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_restaurant_admin TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_restaurant_owner TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_restaurant_ids TO authenticated, service_role;

-- ==============================================================================
-- 7. ENREGISTREMENT & PROTECTION DU PROPRIÉTAIRE (VERROUILLÉ SERVICE_ROLE)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.register_restaurant_owner(
  p_user_id UUID,
  p_restaurant_id UUID DEFAULT '00000000-0000-0000-0000-000000000001'::uuid
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role TEXT;
  v_exists BOOLEAN;
  v_user_email TEXT;
BEGIN
  -- Verrouillage strict : uniquement appelable via le service_role ou la console Postgres
  v_caller_role := auth.jwt() ->> 'role';
  IF v_caller_role IS DISTINCT FROM 'service_role' AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Accès interdit : opération réservée aux administrateurs système.';
  END IF;

  SELECT email INTO v_user_email FROM auth.users WHERE id = p_user_id;
  IF v_user_email IS NULL THEN
    RAISE EXCEPTION 'Utilisateur Supabase Auth introuvable avec l''UUID %.', p_user_id;
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.restaurants WHERE id = p_restaurant_id) INTO v_exists;
  IF NOT v_exists THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  INSERT INTO public.restaurant_staff (restaurant_id, user_id, role)
  VALUES (p_restaurant_id, p_user_id, 'owner')
  ON CONFLICT (restaurant_id, user_id) 
  DO UPDATE SET role = 'owner';

  RETURN jsonb_build_object(
    'success', true, 
    'message', 'Propriétaire enregistré avec succès.',
    'user_id', p_user_id,
    'email', v_user_email,
    'restaurant_id', p_restaurant_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_restaurant_owner FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_restaurant_owner TO service_role;

-- Trigger empêchant formellement de supprimer, rétrograder ou modifier un owner sans être owner
-- et garantissant qu'un restaurant conserve au moins un propriétaire actif
CREATE OR REPLACE FUNCTION public.protect_restaurant_owners()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_count INTEGER;
  v_jwt_role TEXT := (auth.jwt() ->> 'role');
  v_caller_uid UUID := auth.uid();
BEGIN
  -- 1. Exception pour l'exécution technique backend de confiance (service_role)
  IF v_jwt_role = 'service_role' THEN
    RETURN coalesce(NEW, OLD);
  END IF;

  -- 2. SUPPRESSION (DELETE)
  IF TG_OP = 'DELETE' AND OLD.role = 'owner' THEN
    -- En contexte d'authentification utilisateur, seul un propriétaire peut supprimer un compte propriétaire
    IF v_caller_uid IS NOT NULL AND NOT public.is_restaurant_owner(OLD.restaurant_id) THEN
      RAISE EXCEPTION 'Opération refusée : seul un propriétaire peut révoquer un compte propriétaire.';
    END IF;

    -- Règle absolue universelle : un restaurant existant doit TOUJOURS conserver au moins un propriétaire actif
    IF EXISTS (SELECT 1 FROM public.restaurants WHERE id = OLD.restaurant_id) THEN
      SELECT COUNT(*) INTO v_owner_count
      FROM public.restaurant_staff
      WHERE restaurant_id = OLD.restaurant_id 
        AND role = 'owner' 
        AND id <> OLD.id;

      IF v_owner_count = 0 THEN
        RAISE EXCEPTION 'Opération interdite : un restaurant doit obligatoirement conserver au moins un propriétaire.';
      END IF;
    END IF;
  END IF;

  -- 3. MODIFICATION (UPDATE)
  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'owner' THEN
      -- Seul un propriétaire peut modifier un compte propriétaire
      IF v_caller_uid IS NOT NULL AND NOT public.is_restaurant_owner(OLD.restaurant_id) THEN
        RAISE EXCEPTION 'Opération refusée : seul un propriétaire peut modifier un compte propriétaire.';
      END IF;

      -- En cas de rétrogradation du rôle :
      IF NEW.role <> 'owner' THEN
        SELECT COUNT(*) INTO v_owner_count
        FROM public.restaurant_staff
        WHERE restaurant_id = OLD.restaurant_id 
          AND role = 'owner' 
          AND id <> OLD.id;

        IF v_owner_count = 0 THEN
          RAISE EXCEPTION 'Opération interdite : un restaurant doit obligatoirement conserver au moins un propriétaire.';
        END IF;
      END IF;
    END IF;

    -- Promotion vers le rôle owner : seul un owner peut nommer un autre owner
    IF OLD.role <> 'owner' AND NEW.role = 'owner' THEN
      IF v_caller_uid IS NOT NULL AND NOT public.is_restaurant_owner(NEW.restaurant_id) THEN
        RAISE EXCEPTION 'Opération refusée : seul un propriétaire peut promouvoir un utilisateur au rôle propriétaire.';
      END IF;
    END IF;
  END IF;

  -- 4. INSERTION (INSERT)
  IF TG_OP = 'INSERT' AND NEW.role = 'owner' THEN
    IF v_caller_uid IS NOT NULL AND NOT public.is_restaurant_owner(NEW.restaurant_id) THEN
      RAISE EXCEPTION 'Opération refusée : seul un propriétaire existant peut désigner un autre propriétaire.';
    END IF;
  END IF;

  RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_restaurant_owners ON public.restaurant_staff;
CREATE TRIGGER trg_protect_restaurant_owners
BEFORE INSERT OR UPDATE OR DELETE ON public.restaurant_staff
FOR EACH ROW EXECUTE FUNCTION public.protect_restaurant_owners();

-- ==============================================================================
-- 8. TABLE DES CATÉGORIES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE DEFAULT '00000000-0000-0000-0000-000000000001' NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  image_url TEXT,
  display_order INTEGER DEFAULT 0 NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_category_slug_per_restaurant UNIQUE (restaurant_id, slug)
);

ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_category_per_restaurant'
  ) THEN
    ALTER TABLE public.categories ADD CONSTRAINT unique_category_per_restaurant UNIQUE (id, restaurant_id);
  END IF;
END $$;

-- ==============================================================================
-- 9. TABLE DES PRODUITS & RAPPORT DE CONTRÔLE MULTI-TENANT
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE DEFAULT '00000000-0000-0000-0000-000000000001' NOT NULL,
  category_id UUID NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  price INTEGER NOT NULL,
  promotion_price INTEGER,
  image_url TEXT,
  is_available BOOLEAN DEFAULT true NOT NULL,
  is_promotion BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_product_slug_per_restaurant UNIQUE (restaurant_id, slug)
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS category_id UUID;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS promotion_price INTEGER;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT true;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_promotion BOOLEAN DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now());
-- V5.10 : ordre d'affichage manuel (1 = premier). NULL = après les produits numérotés, par date de création.
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS display_order INTEGER;
-- V5.11 : ordre d'affichage des variantes propre à chaque produit : {"<id du groupe>": 1, …}
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS variation_order JSONB;
-- V5.13 : prix principal facultatif. NULL = aucun prix affiché (différent d'un vrai prix de 0 FDJ).
-- Les prix existants ne sont pas modifiés ; un prix renseigné reste positif ou nul.
ALTER TABLE public.products ALTER COLUMN price DROP NOT NULL;
-- V5.14 : branches où le produit est disponible (slugs de public.branches).
-- NULL = toutes les branches (cas de tous les produits existants : aucun ne devient indisponible).
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS branch_slugs TEXT[];
-- V5.15 : traductions de la description : {"en":"…","so":"…"}. NULL = aucune (texte d'origine affiché).
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description_translations JSONB;
-- V5.16 : disponibilité programmée : {"enabled":true,"days":[0..6, 0 = lundi],"start":"10:00","end":"15:00",
-- "branches":{"<slug>":{"days":[…],"start":"…","end":"…"}}}. NULL ou enabled = false : aucun horaire.
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS availability_schedule JSONB;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_price_non_negative') THEN
    ALTER TABLE public.products ADD CONSTRAINT products_price_non_negative CHECK (price IS NULL OR price >= 0) NOT VALID;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_display_order_range'
  ) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_display_order_range
      CHECK (display_order IS NULL OR display_order BETWEEN 1 AND 9999);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_product_per_restaurant'
  ) THEN
    ALTER TABLE public.products ADD CONSTRAINT unique_product_per_restaurant UNIQUE (id, restaurant_id);
  END IF;
END $$;

-- Vue de détection des incohérences multi-tenant SANS réattribution automatique destructrice
CREATE OR REPLACE VIEW public.v_migration_inconsistencies AS
SELECT 
  'product_category_mismatch' AS anomaly_type,
  p.id AS entity_id,
  p.name AS entity_name,
  p.restaurant_id AS declared_restaurant_id,
  c.restaurant_id AS associated_restaurant_id,
  'Le produit est rattaché à une catégorie d''un autre restaurant' AS description
FROM public.products p
JOIN public.categories c ON c.id = p.category_id
WHERE p.restaurant_id <> c.restaurant_id;

-- Application de la clé composite stricte de manière sécurisée
DO $$ 
DECLARE
  v_inconsistent_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_inconsistent_count FROM public.v_migration_inconsistencies;
  
  IF v_inconsistent_count > 0 THEN
    RAISE WARNING 'ATTENTION : % incohérence(s) produit/catégorie détectée(s). Consultez la vue v_migration_inconsistencies.', v_inconsistent_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_product_category_restaurant'
  ) THEN
    IF v_inconsistent_count = 0 THEN
      ALTER TABLE public.products 
      ADD CONSTRAINT fk_product_category_restaurant 
      FOREIGN KEY (category_id, restaurant_id) 
      REFERENCES public.categories(id, restaurant_id) 
      ON DELETE CASCADE;
    ELSE
      -- Ajout sans validation immédiate pour ne pas détruire les données existantes
      ALTER TABLE public.products 
      ADD CONSTRAINT fk_product_category_restaurant 
      FOREIGN KEY (category_id, restaurant_id) 
      REFERENCES public.categories(id, restaurant_id) 
      ON DELETE CASCADE NOT VALID;
    END IF;
  END IF;
END $$;

-- ==============================================================================
-- 10. TABLE DES GROUPES DE VARIATIONS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.variation_groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE DEFAULT '00000000-0000-0000-0000-000000000001' NOT NULL,
  title TEXT NOT NULL,
  type TEXT CHECK (type IN ('single', 'multiple_with_quantity')) DEFAULT 'multiple_with_quantity' NOT NULL,
  is_required BOOLEAN DEFAULT false NOT NULL,
  category_ids TEXT[] DEFAULT '{}'::TEXT[] NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.variation_groups ADD COLUMN IF NOT EXISTS is_required BOOLEAN DEFAULT false;
ALTER TABLE public.variation_groups ADD COLUMN IF NOT EXISTS category_ids TEXT[] DEFAULT '{}'::TEXT[];
-- Ordre d'affichage des groupes dans la fiche produit
ALTER TABLE public.variation_groups ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0 NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_variation_group_per_restaurant'
  ) THEN
    ALTER TABLE public.variation_groups ADD CONSTRAINT unique_variation_group_per_restaurant UNIQUE (id, restaurant_id);
  END IF;
END $$;

-- Trigger d'intégrité multi-tenant sur les catégories d'un groupe
CREATE OR REPLACE FUNCTION public.validate_variation_group_categories()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invalid_count INTEGER;
BEGIN
  IF NEW.category_ids IS NOT NULL AND array_length(NEW.category_ids, 1) > 0 THEN
    SELECT COUNT(*)
    INTO v_invalid_count
    FROM unnest(NEW.category_ids) AS cat_id_text
    WHERE cat_id_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND NOT EXISTS (
        SELECT 1 FROM public.categories c
        WHERE c.id = cat_id_text::UUID
          AND c.restaurant_id = NEW.restaurant_id
      );

    IF v_invalid_count > 0 THEN
      RAISE EXCEPTION 'Violation multi-tenant : une ou plusieurs catégories sont invalides ou appartiennent à un autre restaurant.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_variation_group_categories ON public.variation_groups;
CREATE TRIGGER trg_validate_variation_group_categories
BEFORE INSERT OR UPDATE ON public.variation_groups
FOR EACH ROW EXECUTE FUNCTION public.validate_variation_group_categories();

-- ==============================================================================
-- 11. TABLE DES OPTIONS DE VARIATIONS (GESTION DES PRIX)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.variation_options (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  variation_group_id UUID REFERENCES public.variation_groups(id) ON DELETE CASCADE NOT NULL,
  group_id UUID,
  name TEXT NOT NULL,
  price_adjustment INTEGER DEFAULT 0 NOT NULL,
  price INTEGER DEFAULT 0 NOT NULL,
  base_price INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.variation_options ADD COLUMN IF NOT EXISTS group_id UUID;
ALTER TABLE public.variation_options ADD COLUMN IF NOT EXISTS price_adjustment INTEGER DEFAULT 0;
ALTER TABLE public.variation_options ADD COLUMN IF NOT EXISTS price INTEGER DEFAULT 0;
ALTER TABLE public.variation_options ADD COLUMN IF NOT EXISTS base_price INTEGER;
-- Ordre d'affichage des options dans leur groupe
ALTER TABLE public.variation_options ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0 NOT NULL;

-- Rétrocompatibilité : synchronisation sans perte
DO $$ BEGIN
  UPDATE public.variation_options 
  SET group_id = variation_group_id 
  WHERE group_id IS NULL AND variation_group_id IS NOT NULL;
END $$;

-- ==============================================================================
-- 12. TABLE DES COMMANDES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE DEFAULT '00000000-0000-0000-0000-000000000001' NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  mode TEXT CHECK (mode IN ('sur_place', 'livraison', 'en_route', 'a_emporter')) NOT NULL,
  table_number TEXT,
  delivery_zone TEXT,
  delivery_address TEXT,
  pickup_time TEXT,
  delivery_fee INTEGER DEFAULT 0 NOT NULL,
  subtotal INTEGER NOT NULL,
  total INTEGER NOT NULL,
  payment_method TEXT,
  instructions TEXT,
  status TEXT CHECK (status IN ('en_attente', 'confirmee', 'en_preparation', 'prete', 'en_livraison', 'livree', 'annulee')) DEFAULT 'en_attente' NOT NULL,
  guest_token UUID DEFAULT gen_random_uuid() NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS pickup_time TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS guest_token UUID DEFAULT gen_random_uuid();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_fee INTEGER DEFAULT 0;
-- Branche (point de vente) qui prépare la commande
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS branch_slug TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS branch_name TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now());
-- V5.11 : méthode de paiement configurée (Administration → Paiements) choisie par le client.
-- Pas de clé étrangère : l'historique de la commande est conservé même si la méthode est supprimée.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method_id UUID;

-- ==============================================================================
-- 8 ter. V5.11 : MÉTHODES DE PAIEMENT PAR BRANCHE (Administration → Paiements)
-- Chaque méthode appartient à UNE branche d'UN restaurant (clé étrangère composite) :
-- le client ne voit et ne peut utiliser que les méthodes de la branche qui prépare sa commande.
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_slug TEXT NOT NULL,
  method_type TEXT NOT NULL DEFAULT 'other',
  name TEXT NOT NULL,
  merchant_code TEXT,
  qr_code_url TEXT,
  logo_url TEXT,
  instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT payment_methods_branch_fk FOREIGN KEY (restaurant_id, branch_slug)
    REFERENCES public.branches(restaurant_id, slug) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT payment_methods_type_check CHECK (
    method_type IN ('cash_on_delivery', 'cinetpay', 'paytech', 'stripe', 'wave', 'money_fusion', 'other')
  )
);

CREATE INDEX IF NOT EXISTS idx_payment_methods_branch ON public.payment_methods (restaurant_id, branch_slug);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON public.orders (restaurant_id, created_at DESC);

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_order_per_restaurant'
  ) THEN
    ALTER TABLE public.orders ADD CONSTRAINT unique_order_per_restaurant UNIQUE (id, restaurant_id);
  END IF;
END $$;

-- ==============================================================================
-- 13. TABLE DES ARTICLES DE COMMANDE
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER DEFAULT 1 NOT NULL,
  unit_price INTEGER NOT NULL,
  total_price INTEGER NOT NULL,
  selected_options JSONB DEFAULT '[]'::JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==============================================================================
-- 14. RPC ATOMIQUE DE COMMANDE (TARIFS SERVEUR, RECONSTRUCTION & ZERO-TRUST)
-- ==============================================================================
-- V5.2 : ajout du paramètre p_branch → suppression de l'ancienne signature pour éviter une surcharge ambiguë
-- ------------------------------------------------------------------------------
-- V5.6 : état ouvert / fermé d'un restaurant (Paramètres → Entreprise), dans SON fuseau horaire.
-- Renvoie NULL si le restaurant est ouvert, 'exceptional' (fermeture exceptionnelle) ou 'hours'
-- (hors horaires / jour fermé). Même règle que lib/businessHours.ts côté site.
-- « 00:00 » en fermeture = minuit ; fermeture < ouverture = horaires qui passent minuit ;
-- ouverture = fermeture = ouvert 24 h/24 ce jour-là.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.hhmm_to_minutes(p_time TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE WHEN p_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    THEN split_part(p_time, ':', 1)::INTEGER * 60 + split_part(p_time, ':', 2)::INTEGER
    ELSE NULL END;
$$;

-- V5.15 : une semaine d'horaires est-elle ouverte à l'heure locale p_local ? (même règle que isOpenAt,
-- lib/businessHours.ts). Horaires absents ou illisibles = fermé.
CREATE OR REPLACE FUNCTION public.schedule_is_open(p_hours JSONB, p_local TIMESTAMP)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_dow INTEGER;
  v_min INTEGER;
  v_day JSONB;
  v_o INTEGER;
  v_c INTEGER;
BEGIN
  IF p_local IS NULL OR jsonb_typeof(p_hours) IS DISTINCT FROM 'array' THEN
    RETURN false;
  END IF;

  v_dow := EXTRACT(ISODOW FROM p_local)::INTEGER - 1; -- 0 = lundi
  v_min := EXTRACT(HOUR FROM p_local)::INTEGER * 60 + EXTRACT(MINUTE FROM p_local)::INTEGER;

  -- Horaires du jour
  v_day := p_hours -> v_dow;
  IF v_day IS NOT NULL AND coalesce((v_day ->> 'closed')::BOOLEAN, false) = false THEN
    v_o := public.hhmm_to_minutes(v_day ->> 'open');
    v_c := public.hhmm_to_minutes(v_day ->> 'close');
    IF v_o IS NOT NULL AND v_c IS NOT NULL THEN
      IF v_o = v_c THEN
        RETURN true;
      END IF;
      IF (v_c > v_o AND v_min >= v_o AND v_min < v_c) OR (v_c <= v_o AND v_min >= v_o) THEN
        RETURN true;
      END IF;
    END IF;
  END IF;

  -- Débordement après minuit des horaires de la veille (ex. 18:00 → 02:00)
  v_day := p_hours -> ((v_dow + 6) % 7);
  IF v_day IS NOT NULL AND coalesce((v_day ->> 'closed')::BOOLEAN, false) = false THEN
    v_o := public.hhmm_to_minutes(v_day ->> 'open');
    v_c := public.hhmm_to_minutes(v_day ->> 'close');
    IF v_o IS NOT NULL AND v_c IS NOT NULL AND v_c < v_o AND v_c > 0 AND v_min < v_c THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- V5.16 : disponibilité programmée d'un produit. Horaires propres à la branche s'ils existent, sinon
-- horaires communs ; même moteur que les horaires d'ouverture (schedule_is_open) : passage de minuit
-- compris, début = fin = toute la journée. Même règle que lib/productSchedule.ts côté site.
CREATE OR REPLACE FUNCTION public.product_is_scheduled(p_schedule JSONB, p_branch_slug TEXT, p_local TIMESTAMP)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_window JSONB;
  v_week JSONB;
BEGIN
  IF p_schedule IS NULL OR (p_schedule -> 'enabled') IS DISTINCT FROM 'true'::JSONB THEN
    RETURN true;
  END IF;
  v_window := coalesce(p_schedule -> 'branches' -> p_branch_slug, p_schedule);
  SELECT jsonb_agg(jsonb_build_object(
           'closed', NOT coalesce((v_window -> 'days') @> to_jsonb(d), false),
           'open', v_window ->> 'start',
           'close', v_window ->> 'end') ORDER BY d)
  INTO v_week
  FROM generate_series(0, 6) AS d;
  RETURN public.schedule_is_open(v_week, p_local);
END;
$$;

REVOKE ALL ON FUNCTION public.product_is_scheduled(JSONB, TEXT, TIMESTAMP) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.restaurant_closed_reason(p_restaurant_id UUID, p_at TIMESTAMPTZ DEFAULT now())
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz TEXT;
  v_closure_enabled BOOLEAN;
  v_closure_start DATE;
  v_closure_end DATE;
  v_hours_enabled BOOLEAN;
  v_hours JSONB;
  v_branch_mode BOOLEAN;
  v_local TIMESTAMP;
BEGIN
  SELECT coalesce(nullif(timezone, ''), 'Africa/Djibouti'), coalesce(closure_enabled, false), closure_start, closure_end,
         coalesce(opening_hours_enabled, false), opening_hours, branch_hours_enabled
  INTO v_tz, v_closure_enabled, v_closure_start, v_closure_end, v_hours_enabled, v_hours, v_branch_mode
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_local := p_at AT TIME ZONE v_tz;

  -- 1. Fermeture exceptionnelle (bornes incluses, dates locales du restaurant)
  IF v_closure_enabled AND v_closure_start IS NOT NULL AND v_closure_end IS NOT NULL
     AND v_local::DATE BETWEEN v_closure_start AND v_closure_end THEN
    RETURN 'exceptional';
  END IF;

  -- 2. V5.15 : horaires par branche. Le restaurant est ouvert dès qu'UNE branche active est ouverte
  --    (la branche de la commande est contrôlée séparément par branch_is_open).
  IF v_branch_mode AND EXISTS (
    SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND is_active = true
  ) THEN
    IF EXISTS (
      SELECT 1 FROM public.branches
      WHERE restaurant_id = p_restaurant_id AND is_active = true
        AND public.schedule_is_open(opening_hours, v_local)
    ) THEN
      RETURN NULL;
    END IF;
    RETURN 'hours';
  END IF;

  -- 3. Horaires généraux (désactivés = ouvert à toute heure)
  IF NOT v_hours_enabled OR jsonb_typeof(v_hours) IS DISTINCT FROM 'array' THEN
    RETURN NULL;
  END IF;
  IF public.schedule_is_open(v_hours, v_local) THEN
    RETURN NULL;
  END IF;

  RETURN 'hours';
END;
$$;

-- V5.15 : cette branche peut-elle recevoir une commande à l'instant p_at ?
-- Option « horaires par branche » désactivée : horaires généraux. Activée : horaires propres de la
-- branche (non configurés = fermée). La fermeture exceptionnelle ferme toujours toutes les branches.
CREATE OR REPLACE FUNCTION public.branch_is_open(
  p_restaurant_id UUID,
  p_branch_slug TEXT,
  p_at TIMESTAMPTZ DEFAULT now()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_branch_mode BOOLEAN;
  v_tz TEXT;
  v_hours JSONB;
BEGIN
  SELECT branch_hours_enabled, coalesce(nullif(timezone, ''), 'Africa/Djibouti')
  INTO v_branch_mode, v_tz
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  SELECT opening_hours INTO v_hours
  FROM public.branches
  WHERE restaurant_id = p_restaurant_id
    AND slug = lower(trim(coalesce(p_branch_slug, '')))
    AND is_active = true;
  IF NOT FOUND OR public.restaurant_closed_reason(p_restaurant_id, p_at) IS NOT NULL THEN
    RETURN false;
  END IF;

  IF NOT coalesce(v_branch_mode, false) THEN
    RETURN true;
  END IF;
  RETURN public.schedule_is_open(v_hours, p_at AT TIME ZONE v_tz);
END;
$$;

GRANT EXECUTE ON FUNCTION public.hhmm_to_minutes(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.restaurant_closed_reason(UUID, TIMESTAMPTZ) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.schedule_is_open(JSONB, TIMESTAMP) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.branch_is_open(UUID, TEXT, TIMESTAMPTZ) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.8 : livraison gratuite (Paramètres → Livraison → Livraison gratuite)
-- ------------------------------------------------------------------------------
-- La minute p_minute (0-1439) est-elle dans le créneau [p_start, p_end[ ?
-- p_start < p_end : dans la journée ; p_start > p_end : traverse minuit ; p_start = p_end : toute la journée.
-- Même règle que isMinuteInWindow (lib/delivery.ts).
CREATE OR REPLACE FUNCTION public.minute_in_window(p_minute INTEGER, p_start INTEGER, p_end INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_minute IS NULL OR p_start IS NULL OR p_end IS NULL THEN false
    WHEN p_start = p_end THEN true
    WHEN p_start < p_end THEN p_minute >= p_start AND p_minute < p_end
    ELSE p_minute >= p_start OR p_minute < p_end
  END;
$$;

-- La livraison est-elle gratuite pour cette branche à l'instant p_at (fuseau horaire du restaurant) ?
CREATE OR REPLACE FUNCTION public.branch_free_delivery_now(
  p_restaurant_id UUID,
  p_branch_slug TEXT,
  p_at TIMESTAMPTZ DEFAULT now()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_master BOOLEAN;
  v_tz TEXT;
  v_enabled BOOLEAN;
  v_start INTEGER;
  v_end INTEGER;
  v_local TIMESTAMP;
BEGIN
  SELECT coalesce(free_delivery_enabled, false), coalesce(nullif(timezone, ''), 'Africa/Djibouti')
  INTO v_master, v_tz
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF NOT coalesce(v_master, false) THEN
    RETURN false;
  END IF;

  SELECT free_delivery_enabled, free_delivery_start, free_delivery_end
  INTO v_enabled, v_start, v_end
  FROM public.branches
  WHERE restaurant_id = p_restaurant_id
    AND slug = lower(trim(coalesce(p_branch_slug, '')));

  IF NOT coalesce(v_enabled, false) OR v_start IS NULL OR v_end IS NULL THEN
    RETURN false;
  END IF;

  BEGIN
    v_local := p_at AT TIME ZONE v_tz;
  EXCEPTION WHEN OTHERS THEN
    v_local := p_at AT TIME ZONE 'Africa/Djibouti';
  END;

  RETURN public.minute_in_window(
    (EXTRACT(HOUR FROM v_local)::INTEGER * 60 + EXTRACT(MINUTE FROM v_local)::INTEGER),
    v_start,
    v_end
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.minute_in_window(INTEGER, INTEGER, INTEGER) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.branch_free_delivery_now(UUID, TEXT, TIMESTAMPTZ) TO anon, authenticated, service_role;
DROP FUNCTION IF EXISTS public.create_order_with_items(UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.create_order_with_items(
  p_restaurant_id UUID,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_mode TEXT,
  p_items JSONB,
  p_table_number TEXT DEFAULT NULL,
  p_delivery_zone TEXT DEFAULT NULL,
  p_delivery_address TEXT DEFAULT NULL,
  p_pickup_time TEXT DEFAULT NULL,
  p_delivery_fee INTEGER DEFAULT NULL, -- ignoré : le tarif est toujours recalculé côté serveur
  p_payment_method TEXT DEFAULT 'waafi',
  p_instructions TEXT DEFAULT NULL,
  p_branch TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_active BOOLEAN;
  v_order_id UUID := gen_random_uuid();
  v_guest_token UUID := gen_random_uuid();
  v_subtotal INTEGER := 0;
  v_final_delivery_fee INTEGER := 0;
  v_total INTEGER := 0;
  v_item JSONB;
  v_product_id UUID;
  v_quantity INTEGER;
  v_product_record RECORD;
  v_item_unit_price INTEGER;
  v_item_total_price INTEGER;
  v_selected_options JSONB;
  v_option_obj JSONB;
  v_option_id UUID;
  v_opt_record RECORD;
  v_opt_price INTEGER;
  v_options_extra_total INTEGER;
  v_items_count INTEGER;
  v_has_single_base_override BOOLEAN;
  v_req_group RECORD;
  v_has_selected_in_group BOOLEAN;
  v_zone_name TEXT := NULL;
  v_zone_price INTEGER := NULL;
  v_clean_payment TEXT;
  v_sanitized_options JSONB;
  v_seen_options TEXT[];
  v_seen_single_groups TEXT[];
  v_opt_qty INTEGER;
  v_computed_items JSONB := '[]'::JSONB;
  v_branch_slug TEXT := NULL;
  v_branch_name TEXT := NULL;
  v_zone_branch TEXT;
  v_is_sauce_group BOOLEAN;
  v_sauce_units INTEGER;
  v_limit_max INTEGER;
  v_limit_hours INTEGER;
  v_recent_orders INTEGER;
  v_phone_key TEXT;
  v_tz TEXT;
  v_srv_delivery BOOLEAN;
  v_srv_dine_in BOOLEAN;
  v_srv_takeaway BOOLEAN;
  v_closed_reason TEXT;
  v_branch_delivery BOOLEAN := false;
  v_branch_dine_in BOOLEAN := false;
  v_branch_takeaway BOOLEAN := false;
  v_mode_suffix TEXT;
  v_has_custom_payments BOOLEAN := false;
  v_payment_method_id UUID := NULL;
  v_payment_branch TEXT := NULL;
  v_window JSONB; -- V5.16 : créneau de disponibilité du produit dans la branche
BEGIN
  -- 1. Validation de l'activité du restaurant (+ limites de commande configurées dans l'admin)
  SELECT is_active, order_limit_max, order_limit_period_hours,
         coalesce(nullif(timezone, ''), 'Africa/Djibouti'),
         coalesce(service_delivery, true), coalesce(service_dine_in, true), coalesce(service_takeaway, true)
  INTO v_restaurant_active, v_limit_max, v_limit_hours, v_tz, v_srv_delivery, v_srv_dine_in, v_srv_takeaway
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF v_restaurant_active IS NULL OR v_restaurant_active = false THEN
    RAISE EXCEPTION 'Restaurant inexistant ou temporairement fermé.';
  END IF;

  -- 1 bis. V5.6 : horaires d'ouverture et fermeture exceptionnelle (Paramètres → Entreprise)
  v_closed_reason := public.restaurant_closed_reason(p_restaurant_id);
  IF v_closed_reason = 'exceptional' THEN
    RAISE EXCEPTION 'Le restaurant est exceptionnellement fermé : les commandes en ligne sont suspendues jusqu''à la réouverture.';
  ELSIF v_closed_reason IS NOT NULL THEN
    RAISE EXCEPTION 'Le restaurant est actuellement fermé : les commandes en ligne reprendront à la réouverture.';
  END IF;

  -- 2. Validation stricte des informations client
  IF coalesce(trim(p_customer_phone), '') = '' THEN
    RAISE EXCEPTION 'Le numéro de téléphone du client est obligatoire.';
  END IF;

  -- V5.18 : numéro de n'importe quel pays (6 à 15 chiffres, norme internationale)
  v_phone_key := regexp_replace(p_customer_phone, '\D', '', 'g');
  IF length(p_customer_phone) > 30 OR length(v_phone_key) NOT BETWEEN 6 AND 15 THEN
    RAISE EXCEPTION 'Numéro de téléphone invalide.';
  END IF;

  -- 2 bis. Limites de commande (Paramètres → Général) : N commandes maximum par numéro et par période.
  -- Deux numéros internationaux sont comparés en entier ; si l'un des deux est sans indicatif
  -- (commandes d'avant la V5.18), sur les 8 derniers chiffres (« 77 12 34 56 » = « +253 77123456 »).
  IF coalesce(v_limit_max, 0) > 0 AND coalesce(v_limit_hours, 0) > 0 THEN
    SELECT count(*) INTO v_recent_orders
    FROM public.orders
    WHERE restaurant_id = p_restaurant_id
      AND status <> 'annulee'
      AND created_at > now() - make_interval(hours => v_limit_hours)
      AND CASE
        WHEN trim(customer_phone) LIKE '+%' AND trim(p_customer_phone) LIKE '+%'
          THEN regexp_replace(customer_phone, '\D', '', 'g') = v_phone_key
        ELSE right(regexp_replace(customer_phone, '\D', '', 'g'), 8) = right(v_phone_key, 8)
      END;

    IF v_recent_orders >= v_limit_max THEN
      RAISE EXCEPTION 'Limite atteinte : % commande(s) maximum par période de % heure(s) pour ce numéro. Merci de réessayer plus tard.',
        v_limit_max, v_limit_hours;
    END IF;
  END IF;

  IF length(coalesce(p_customer_name, '')) > 100 THEN
    RAISE EXCEPTION 'Nom du client trop long (maximum 100 caractères).';
  END IF;

  IF length(coalesce(p_instructions, '')) > 500 THEN
    RAISE EXCEPTION 'Instructions trop longues (maximum 500 caractères).';
  END IF;

  -- 3. Validation du mode de commande et de ses champs obligatoires
  IF p_mode NOT IN ('sur_place', 'livraison', 'en_route', 'a_emporter') THEN
    RAISE EXCEPTION 'Mode de commande non reconnu : %', p_mode;
  END IF;

  -- (3 bis. V5.12 : les modes de service sont vérifiés PAR BRANCHE à l'étape 4 bis.)

  IF p_mode = 'sur_place' AND coalesce(trim(p_table_number), '') = '' THEN
    RAISE EXCEPTION 'Le numéro de table est obligatoire pour les commandes sur place.';
  END IF;

  IF (p_mode = 'a_emporter' OR p_mode = 'en_route') AND coalesce(trim(p_pickup_time), '') = '' THEN
    RAISE EXCEPTION 'L''heure de retrait est obligatoire pour les commandes à emporter.';
  END IF;

  -- 4. Validation des moyens de paiement autorisés.
  -- V5.11 : dès que le restaurant a configuré au moins une méthode (Administration → Paiements),
  -- seules ses méthodes sont acceptées, et uniquement pour leur branche (vérifié après l'étape 4 bis).
  -- Sinon, liste historique des moyens de paiement locaux.
  v_has_custom_payments := EXISTS (
    SELECT 1 FROM public.payment_methods WHERE restaurant_id = p_restaurant_id AND is_active = true
  );
  IF NOT v_has_custom_payments THEN
    v_clean_payment := lower(trim(coalesce(p_payment_method, 'waafi')));
    IF v_clean_payment NOT IN ('waafi', 'dmoney', 'exipay', 'sabapay', 'kakpay', 'cacpay', 'cash', 'especes') THEN
      RAISE EXCEPTION 'Moyen de paiement « % » non reconnu ou non supporté.', p_payment_method;
    END IF;
  END IF;

  -- 4 bis. Validation de la branche (point de vente) qui prépare la commande
  IF coalesce(trim(p_branch), '') <> '' THEN
    SELECT slug, name, coalesce(delivery_enabled, true), coalesce(service_dine_in, true), coalesce(service_takeaway, true)
    INTO v_branch_slug, v_branch_name, v_branch_delivery, v_branch_dine_in, v_branch_takeaway
    FROM public.branches
    WHERE restaurant_id = p_restaurant_id
      AND slug = lower(trim(p_branch))
      AND is_active = true;

    IF v_branch_slug IS NULL THEN
      RAISE EXCEPTION 'La branche « % » est inconnue ou fermée.', p_branch;
    END IF;
  END IF;

  -- 4 bis (suite). V5.12 : modes de service de LA branche (Paramètres → Entreprise → Options de service).
  -- Un restaurant qui a des branches actives exige une branche ; les réglages d'une branche ne
  -- s'appliquent jamais à une autre. Sans aucune branche : anciens réglages généraux du restaurant.
  IF v_branch_slug IS NULL AND EXISTS (
    SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Veuillez choisir la branche qui prépare votre commande.';
  END IF;

  -- 4 bis (horaires). V5.15 : la branche choisie doit être ouverte maintenant. Une branche fermée
  -- n'empêche jamais de commander dans une autre branche ouverte.
  IF v_branch_slug IS NOT NULL AND NOT public.branch_is_open(p_restaurant_id, v_branch_slug) THEN
    RAISE EXCEPTION 'La branche % est actuellement fermée : choisissez une branche ouverte ou réessayez pendant ses horaires d''ouverture.', v_branch_name;
  END IF;

  IF v_branch_slug IS NOT NULL THEN
    v_srv_delivery := v_branch_delivery;
    v_srv_dine_in := v_branch_dine_in;
    v_srv_takeaway := v_branch_takeaway;
    v_mode_suffix := ' pour la branche ' || v_branch_name;
    IF NOT (v_srv_delivery OR v_srv_dine_in OR v_srv_takeaway) THEN
      RAISE EXCEPTION 'Aucun mode de service n''est disponible pour la branche %.', v_branch_name;
    END IF;
  ELSE
    v_mode_suffix := ' actuellement';
  END IF;

  IF p_mode = 'livraison' AND NOT v_srv_delivery THEN
    RAISE EXCEPTION 'Le mode de commande « Livraison » n''est pas disponible%.', v_mode_suffix;
  END IF;
  IF p_mode = 'sur_place' AND NOT v_srv_dine_in THEN
    RAISE EXCEPTION 'Le mode de commande « Sur place » n''est pas disponible%.', v_mode_suffix;
  END IF;
  IF p_mode IN ('en_route', 'a_emporter') AND NOT v_srv_takeaway THEN
    RAISE EXCEPTION 'Le mode de commande « À emporter » n''est pas disponible%.', v_mode_suffix;
  END IF;

  -- 4 ter. V5.11 : la méthode de paiement doit appartenir à la branche de la commande
  IF v_has_custom_payments THEN
    IF coalesce(p_payment_method, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Moyen de paiement « % » non reconnu ou non supporté.', coalesce(p_payment_method, '');
    END IF;
    SELECT id, name, branch_slug INTO v_payment_method_id, v_clean_payment, v_payment_branch
    FROM public.payment_methods
    WHERE id = p_payment_method::UUID AND restaurant_id = p_restaurant_id AND is_active = true;
    IF v_payment_method_id IS NULL THEN
      RAISE EXCEPTION 'Moyen de paiement « % » non reconnu ou non supporté.', p_payment_method;
    END IF;
    IF v_branch_slug IS NULL OR v_payment_branch <> v_branch_slug THEN
      RAISE EXCEPTION 'Ce moyen de paiement n''est pas proposé par la branche choisie.';
    END IF;
  END IF;

  -- 5. Tarification stricte de la livraison (CÔTÉ SERVEUR)
  IF p_mode = 'livraison' THEN
    -- V5.13 : l'adresse ou le repère précis est facultatif (la zone reste obligatoire)
    IF coalesce(trim(p_delivery_zone), '') = '' THEN
      RAISE EXCEPTION 'La zone de livraison est obligatoire.';
    END IF;

    -- V5.7 : la livraison dépend de la branche (Paramètres → Livraison)
    IF v_branch_slug IS NULL THEN
      RAISE EXCEPTION 'La branche est obligatoire pour une commande en livraison.';
    END IF;
    IF NOT v_branch_delivery THEN
      RAISE EXCEPTION 'La livraison n''est pas disponible pour la branche %.', v_branch_name;
    END IF;

    -- Recherche du tarif officiel dans la table delivery_zones
    SELECT price, name, branch_slug
    INTO v_zone_price, v_zone_name, v_zone_branch
    FROM public.delivery_zones
    WHERE restaurant_id = p_restaurant_id
      AND (
        zone_slug = lower(trim(p_delivery_zone))
        OR id::text = trim(p_delivery_zone)
      )
      AND is_active = true
    LIMIT 1;

    IF v_zone_price IS NULL THEN
      RAISE EXCEPTION 'La zone de livraison « % » n''est pas desservie par ce restaurant.', p_delivery_zone;
    END IF;

    -- La zone doit être desservie par la branche choisie (V5.7 : correspondance stricte)
    IF v_zone_branch IS DISTINCT FROM v_branch_slug THEN
      RAISE EXCEPTION 'La zone « % » n''est pas desservie par la branche %.', v_zone_name, v_branch_name;
    END IF;

    v_final_delivery_fee := v_zone_price;

    -- V5.8 : livraison gratuite sur le créneau de la BRANCHE (Paramètres → Livraison → Livraison gratuite),
    -- heure locale du restaurant. Le tarif de la zone n'est jamais modifié : seuls les frais facturés passent à 0.
    IF public.branch_free_delivery_now(p_restaurant_id, v_branch_slug) THEN
      v_final_delivery_fee := 0;
    END IF;
  ELSE
    -- Tout mode autre que livraison a STRICTEMENT 0 FDJ de frais
    v_final_delivery_fee := 0;
    v_zone_name := NULL;
  END IF;

  -- 6. Validation stricte du format et des limites du panier avant tout parsing
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Le paramètre p_items doit être un tableau JSON valide non nul.';
  END IF;

  v_items_count := jsonb_array_length(p_items);
  IF v_items_count = 0 THEN
    RAISE EXCEPTION 'Le panier est vide. Au moins un article est requis.';
  END IF;

  IF v_items_count > 50 THEN
    RAISE EXCEPTION 'Nombre d''articles excessif (maximum 50 articles par commande).';
  END IF;

  -- 7. Évaluation de chaque article : recalcul des prix & reconstruction des options
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Chaque article du panier doit être un objet JSON valide.';
    END IF;

    IF (v_item ->> 'product_id') IS NULL OR (v_item ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Identifiant de produit (product_id) manquant ou invalide dans le panier.';
    END IF;

    v_product_id := (v_item ->> 'product_id')::UUID;
    v_quantity := coalesce((v_item ->> 'quantity')::INTEGER, 0);
    
    IF v_quantity <= 0 OR v_quantity > 100 THEN
      RAISE EXCEPTION 'Quantité invalide pour l''article (doit être comprise entre 1 et 100 unités).';
    END IF;

    v_selected_options := v_item -> 'selected_options';
    IF v_selected_options IS NOT NULL AND jsonb_typeof(v_selected_options) <> 'array' THEN
      RAISE EXCEPTION 'Format des options sélectionnées invalide pour le produit %.', v_product_id;
    END IF;

    -- Récupération officielle du produit dans la base
    SELECT id, category_id, name, price, is_promotion, promotion_price, is_available, branch_slugs, availability_schedule
    INTO v_product_record
    FROM public.products
    WHERE id = v_product_id AND restaurant_id = p_restaurant_id;

    IF v_product_record.id IS NULL THEN
      RAISE EXCEPTION 'Produit ID % invalide ou n''appartenant pas à ce restaurant.', v_product_id;
    END IF;

    IF v_product_record.is_available = false THEN
      RAISE EXCEPTION 'Le produit « % » est actuellement en rupture de stock.', v_product_record.name;
    END IF;

    -- V5.14 : le produit doit être disponible dans LA branche de la commande (NULL = toutes)
    IF v_branch_slug IS NOT NULL AND v_product_record.branch_slugs IS NOT NULL
       AND NOT (v_branch_slug = ANY(v_product_record.branch_slugs)) THEN
      RAISE EXCEPTION 'Le produit « % » n''est pas disponible dans la branche %.', v_product_record.name, v_branch_name;
    END IF;

    -- V5.16 : disponibilité programmée, à l'heure du restaurant (rupture de stock et branche fermée
    -- sont contrôlées avant et restent prioritaires)
    IF NOT public.product_is_scheduled(v_product_record.availability_schedule, v_branch_slug, now() AT TIME ZONE v_tz) THEN
      v_window := coalesce(v_product_record.availability_schedule -> 'branches' -> v_branch_slug, v_product_record.availability_schedule);
      RAISE EXCEPTION 'Le produit « % » ne peut pas être commandé à cette heure-ci (horaires : % - %).',
        v_product_record.name, v_window ->> 'start', v_window ->> 'end';
    END IF;

    -- Prix de base officiel (priorité promotion)
    IF v_product_record.is_promotion AND v_product_record.promotion_price IS NOT NULL AND v_product_record.promotion_price > 0 THEN
      v_item_unit_price := v_product_record.promotion_price;
    ELSE
      -- V5.13 : produit sans prix principal (NULL) = base 0, le prix vient des variantes choisies
      v_item_unit_price := coalesce(v_product_record.price, 0);
    END IF;

    -- Réinitialisation du contrôle des options pour cet article
    v_options_extra_total := 0;
    v_has_single_base_override := false;
    v_sanitized_options := '[]'::JSONB;
    v_seen_options := '{}'::TEXT[];
    v_seen_single_groups := '{}'::TEXT[];
    v_sauce_units := 0;

    IF v_selected_options IS NOT NULL AND jsonb_array_length(v_selected_options) > 0 THEN
      FOR v_option_obj IN SELECT * FROM jsonb_array_elements(v_selected_options)
      LOOP
        IF jsonb_typeof(v_option_obj) <> 'object' THEN
          RAISE EXCEPTION 'Format d''option invalide pour le produit « % ».', v_product_record.name;
        END IF;

        IF (v_option_obj ->> 'optionId') IS NULL OR (v_option_obj ->> 'optionId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
          RAISE EXCEPTION 'Identifiant d''option (optionId) manquant ou invalide pour le plat « % ».', v_product_record.name;
        END IF;

        v_option_id := (v_option_obj ->> 'optionId')::UUID;

        -- Détection des doublons d'option dans le même article
        IF v_option_id::text = ANY(v_seen_options) THEN
          RAISE EXCEPTION 'Option dupliquée détectée dans l''article « % ».', v_product_record.name;
        END IF;
        v_seen_options := array_append(v_seen_options, v_option_id::text);

        -- Vérification stricte : l'option appartient au restaurant ET son groupe s'applique à la catégorie du produit
        SELECT 
          vo.id, vo.name, 
          vo.price_adjustment,
          vo.price,
          vo.base_price, 
          vg.id AS group_id, 
          vg.title AS group_title, 
          vg.type AS group_type
        INTO v_opt_record
        FROM public.variation_options vo
        JOIN public.variation_groups vg ON vg.id = vo.variation_group_id
        WHERE vo.id = v_option_id 
          AND vg.restaurant_id = p_restaurant_id
          AND (
            vg.category_ids IS NULL 
            OR array_length(vg.category_ids, 1) = 0 
            OR v_product_record.category_id::text = ANY(vg.category_ids)
          );

        IF v_opt_record.id IS NULL THEN
          RAISE EXCEPTION 'L''option « % » n''est pas autorisée pour le produit « % ».', 
            coalesce(v_option_obj ->> 'name', v_option_id::text), v_product_record.name;
        END IF;

        -- Détermination fidèle du prix de supplément (cohérente avec ProductModal.tsx et RestaurantContext.tsx)
        v_opt_price := CASE 
          WHEN v_opt_record.price_adjustment IS NOT NULL AND v_opt_record.price_adjustment <> 0 THEN v_opt_record.price_adjustment
          WHEN v_opt_record.price IS NOT NULL AND v_opt_record.price <> 0 THEN v_opt_record.price
          ELSE 0
        END;

        -- Contrôle des groupes 'single' : UN SEUL choix permis par groupe
        IF v_opt_record.group_type = 'single' THEN
          IF v_opt_record.group_id::text = ANY(v_seen_single_groups) THEN
            RAISE EXCEPTION 'Le groupe de variation « % » n''autorise qu''une seule sélection.', v_opt_record.group_title;
          END IF;
          v_seen_single_groups := array_append(v_seen_single_groups, v_opt_record.group_id::text);
          v_opt_qty := 1;

          -- Logique frontend exacte de ProductModal.tsx :
          -- Si base_price est défini et > 0, il remplace le prix de base du plat (ex: taille/type).
          -- Sinon, le supplément d'option est additionné aux extras.
          IF v_opt_record.base_price IS NOT NULL AND v_opt_record.base_price > 0 THEN
            v_item_unit_price := v_opt_record.base_price;
            v_has_single_base_override := true;
            v_opt_price := 0; -- Inclus dans le base_price
          ELSE
            v_options_extra_total := v_options_extra_total + v_opt_price;
          END IF;
        ELSE
          -- Quantité des extras multiples bornée entre 1 et 20 (identique à ProductModal.tsx)
          v_opt_qty := LEAST(GREATEST(coalesce((v_option_obj ->> 'quantity')::INTEGER, 1), 1), 20);
          v_is_sauce_group := v_opt_record.group_title ILIKE '%sauce%';

          IF v_is_sauce_group THEN
            -- Règle des sauces : 2 unités offertes par article, puis 50 FDJ par unité (calculé après la boucle)
            v_sauce_units := v_sauce_units + v_opt_qty;
            v_opt_price := 0;
          ELSE
            v_options_extra_total := v_options_extra_total + (v_opt_price * v_opt_qty);
          END IF;
        END IF;

        -- Reconstruction de l'option certifiée à partir des données officielles
        v_sanitized_options := v_sanitized_options || jsonb_build_object(
          'groupId', v_opt_record.group_id,
          'groupTitle', v_opt_record.group_title,
          'optionId', v_opt_record.id,
          'name', v_opt_record.name,
          'price', v_opt_price,
          'basePrice', v_opt_record.base_price,
          'quantity', v_opt_qty
        );
      END LOOP;
    END IF;

    -- Sauces au-delà des 2 premières unités : 50 FDJ l'unité
    IF v_sauce_units > 2 THEN
      v_options_extra_total := v_options_extra_total + (v_sauce_units - 2) * 50;
    END IF;

    -- 8. Vérification des groupes de variation obligatoires (isRequired = true)
    FOR v_req_group IN 
      SELECT id, title, type 
      FROM public.variation_groups 
      WHERE restaurant_id = p_restaurant_id 
        AND is_required = true 
        AND (category_ids IS NULL OR array_length(category_ids, 1) = 0 OR v_product_record.category_id::text = ANY(category_ids))
    LOOP
      v_has_selected_in_group := false;
      IF jsonb_typeof(v_sanitized_options) = 'array' AND jsonb_array_length(v_sanitized_options) > 0 THEN
        SELECT EXISTS (
          SELECT 1 
          FROM jsonb_array_elements(v_sanitized_options) elem
          WHERE (elem ->> 'groupId')::UUID = v_req_group.id
        ) INTO v_has_selected_in_group;
      END IF;

      IF NOT v_has_selected_in_group THEN
        RAISE EXCEPTION 'Le choix d''une option pour « % » est obligatoire pour le plat « % ».', 
          v_req_group.title, v_product_record.name;
      END IF;
    END LOOP;

    v_item_unit_price := v_item_unit_price + v_options_extra_total;
    v_item_total_price := v_item_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_item_total_price;

    v_computed_items := v_computed_items || jsonb_build_object(
      'product_id', v_product_record.id,
      'product_name', v_product_record.name,
      'quantity', v_quantity,
      'unit_price', v_item_unit_price,
      'total_price', v_item_total_price,
      'selected_options', v_sanitized_options
    );
  END LOOP;

  v_total := v_subtotal + v_final_delivery_fee;

  -- 9. INSERTION D'ABORD DANS ORDERS (MAÎTRE)
  INSERT INTO public.orders (
    id,
    restaurant_id,
    customer_name,
    customer_phone,
    mode,
    table_number,
    delivery_zone,
    delivery_address,
    pickup_time,
    delivery_fee,
    subtotal,
    total,
    payment_method,
    payment_method_id,
    instructions,
    status,
    guest_token,
    branch_slug,
    branch_name
  ) VALUES (
    v_order_id,
    p_restaurant_id,
    coalesce(nullif(trim(p_customer_name), ''), 'Client'),
    trim(p_customer_phone),
    p_mode,
    trim(p_table_number),
    coalesce(v_zone_name, trim(p_delivery_zone)),
    nullif(trim(coalesce(p_delivery_address, '')), ''),
    trim(p_pickup_time),
    v_final_delivery_fee,
    v_subtotal,
    v_total,
    v_clean_payment,
    v_payment_method_id,
    trim(p_instructions),
    'en_attente',
    v_guest_token,
    v_branch_slug,
    v_branch_name
  );

  -- 10. INSERTION ENSUITE DANS ORDER_ITEMS (CLEF ÉTRANGÈRE RESPECTÉE)
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_computed_items)
  LOOP
    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name,
      quantity,
      unit_price,
      total_price,
      selected_options
    ) VALUES (
      v_order_id,
      (v_item ->> 'product_id')::UUID,
      v_item ->> 'product_name',
      (v_item ->> 'quantity')::INTEGER,
      (v_item ->> 'unit_price')::INTEGER,
      (v_item ->> 'total_price')::INTEGER,
      v_item -> 'selected_options'
    );
  END LOOP;

  -- 11. Retour certifié et sécurisé
  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'guest_token', v_guest_token,
    'subtotal', v_subtotal,
    'delivery_fee', v_final_delivery_fee,
    'total', v_total,
    'branch', v_branch_slug,
    'branch_name', v_branch_name,
    'delivery_zone', v_zone_name,
    'items', v_computed_items,
    'status', 'en_attente',
    'created_at', timezone('utc'::text, now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_with_items FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order_with_items TO anon, authenticated, service_role;

-- ==============================================================================
-- 15. FONCTION RPC DE SUIVI DE COMMANDE PAR LE CLIENT (TOKEN UNIQUE)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_order_status_by_token(
  p_order_id UUID,
  p_guest_token UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_order RECORD;
  v_items JSONB;
BEGIN
  SELECT id, restaurant_id, mode, status, subtotal, delivery_fee, total, created_at
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND guest_token = p_guest_token;

  IF v_order.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Commande introuvable ou jeton de suivi invalide.');
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'product_name', product_name,
      'quantity', quantity,
      'unit_price', unit_price,
      'total_price', total_price,
      'selected_options', selected_options
    )
  )
  INTO v_items
  FROM public.order_items
  WHERE order_id = p_order_id;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'mode', v_order.mode,
    'status', v_order.status,
    'subtotal', v_order.subtotal,
    'delivery_fee', v_order.delivery_fee,
    'total', v_order.total,
    'created_at', v_order.created_at,
    'items', coalesce(v_items, '[]'::JSONB)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_order_status_by_token FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_status_by_token TO anon, authenticated, service_role;

-- ==============================================================================
-- 16. FONCTIONS RPC DE GESTION DES DOMAINES
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.resolve_restaurant_domain(p_domain TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT jsonb_build_object(
    'restaurant_id', rd.restaurant_id,
    'name', r.name,
    'slug', r.slug,
    'currency', r.currency,
    'is_active', r.is_active
  )
  FROM public.restaurant_domains rd
  JOIN public.restaurants r ON r.id = rd.restaurant_id
  WHERE rd.domain = lower(trim(p_domain))
    AND rd.is_verified = true
    AND r.is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_restaurant_domain FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_restaurant_domain TO anon, authenticated, service_role;

-- Vérification de domaine (réservée au service_role / admins autorisés)
CREATE OR REPLACE FUNCTION public.verify_restaurant_domain(
  p_domain_id UUID,
  p_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_domain_rec RECORD;
BEGIN
  SELECT * INTO v_domain_rec FROM public.restaurant_domains WHERE id = p_domain_id;
  IF v_domain_rec.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Domaine introuvable.');
  END IF;

  IF NOT public.is_restaurant_admin(v_domain_rec.restaurant_id) AND (auth.jwt() ->> 'role') IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;

  IF v_domain_rec.verification_token = trim(p_token) THEN
    UPDATE public.restaurant_domains
    SET is_verified = true, verified_at = timezone('utc'::text, now()), updated_at = timezone('utc'::text, now())
    WHERE id = p_domain_id;

    RETURN jsonb_build_object('success', true, 'message', 'Domaine vérifié avec succès.');
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Jeton de vérification incorrect.');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_restaurant_domain FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_restaurant_domain TO service_role;

-- ==============================================================================
-- 17. CONTRÔLE ZERO-TRUST STORAGE (ISOLATION STRICTE PAR DOSSIER UUID)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.can_manage_storage_object(
  object_name TEXT,
  required_roles TEXT[] DEFAULT ARRAY['owner', 'admin', 'staff']
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_first_folder TEXT;
  v_restaurant_id UUID;
BEGIN
  IF (auth.jwt() ->> 'role') = 'service_role' THEN
    RETURN TRUE;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  v_first_folder := split_part(object_name, '/', 1);
  
  -- Rejet catégorique si le chemin ne débute pas par un UUID valide (ZÉRO fallback)
  IF v_first_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN FALSE;
  END IF;

  v_restaurant_id := v_first_folder::UUID;

  RETURN public.is_restaurant_member(v_restaurant_id, required_roles);
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_storage_object FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_storage_object TO authenticated, service_role;

-- ==============================================================================
-- 18. NETTOYAGE EXHAUSTIF DES ANCIENNES POLITIQUES & RLS V5.0
-- ==============================================================================

-- Activation RLS sur toutes les tables
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variation_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variation_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Nettoyage complet de TOUTES les politiques antérieures (obsolètes ou trop permissives)
DO $$
DECLARE
  r RECORD;
  t TEXT;
  tbls TEXT[] := ARRAY[
    'restaurants', 'branches', 'delivery_zones', 'restaurant_domains', 'restaurant_staff',
    'categories', 'products', 'variation_groups', 'variation_options',
    'orders', 'order_items'
  ];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    FOR r IN (SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t) LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, t);
    END LOOP;
  END LOOP;
END $$;

-- A. RESTAURANTS
CREATE POLICY "Public restaurants read" ON public.restaurants
  FOR SELECT USING (is_active = true OR public.is_restaurant_member(id));

CREATE POLICY "Admins manage restaurants" ON public.restaurants
  FOR ALL USING (public.is_restaurant_admin(id))
  WITH CHECK (public.is_restaurant_admin(id));

-- A bis. BRANCHES
CREATE POLICY "Public branches read" ON public.branches
  FOR SELECT USING (is_active = true OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "Admins manage branches" ON public.branches
  FOR ALL USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- B. ZONES DE LIVRAISON
CREATE POLICY "Public delivery_zones read" ON public.delivery_zones
  FOR SELECT USING (is_active = true OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "Admins manage delivery_zones" ON public.delivery_zones
  FOR ALL USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- C. DOMAINES PERSONNALISÉS (TOKEN MASQUÉ AU PUBLIC)
CREATE POLICY "Admins manage domains" ON public.restaurant_domains
  FOR ALL USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

-- D. RESTAURANT_STAFF (HIÉRARCHIE ET CONTRÔLE OWNER)
CREATE POLICY "Staff can view their memberships" ON public.restaurant_staff
  FOR SELECT USING (user_id = auth.uid() OR public.is_restaurant_admin(restaurant_id));

-- V5.12 : plus AUCUNE écriture directe sur restaurant_staff depuis le site (ni insertion, ni
-- modification, ni suppression) : la page Personnel passe uniquement par les RPC sécurisées
-- admin_create_staff_account / admin_delete_staff_account, qui appliquent les règles
-- (pas de compte owner, un admin ne supprime que les comptes qu'il a créés…).
-- Les comptes owner se gèrent exclusivement depuis l'éditeur SQL de Supabase.

-- E. CATÉGORIES
CREATE POLICY "Public categories read" ON public.categories
  FOR SELECT USING (
    (is_active = true AND EXISTS (
      SELECT 1 FROM public.restaurants r WHERE r.id = categories.restaurant_id AND r.is_active = true
    ))
    OR public.is_restaurant_member(restaurant_id)
  );

CREATE POLICY "Admins insert categories" ON public.categories
  FOR INSERT WITH CHECK (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "Admins update categories" ON public.categories
  FOR UPDATE USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "Admins delete categories" ON public.categories
  FOR DELETE USING (public.is_restaurant_admin(restaurant_id));

-- F. PRODUITS
-- Les produits épuisés (is_available = false) restent lisibles : le site les affiche « Rupture de stock »
-- et la commande d'un produit épuisé est refusée par create_order_with_items.
CREATE POLICY "Public products read" ON public.products
  FOR SELECT USING (
    (
      EXISTS (
        SELECT 1 FROM public.categories c 
        WHERE c.id = products.category_id AND c.is_active = true
      )
      AND EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = products.restaurant_id AND r.is_active = true
      )
    )
    OR public.is_restaurant_member(restaurant_id)
  );

CREATE POLICY "Admins insert products" ON public.products
  FOR INSERT WITH CHECK (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "Admins update products" ON public.products
  FOR UPDATE USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "Admins delete products" ON public.products
  FOR DELETE USING (public.is_restaurant_admin(restaurant_id));

-- G. VARIATIONS & OPTIONS
CREATE POLICY "Public variation_groups read" ON public.variation_groups
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r 
      WHERE r.id = variation_groups.restaurant_id AND r.is_active = true
    )
    OR public.is_restaurant_member(restaurant_id)
  );

CREATE POLICY "Admins manage variation_groups" ON public.variation_groups
  FOR ALL USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

CREATE POLICY "Public variation_options read" ON public.variation_options
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.variation_groups vg 
      JOIN public.restaurants r ON r.id = vg.restaurant_id
      WHERE vg.id = variation_options.variation_group_id AND r.is_active = true
    )
    OR EXISTS (
      SELECT 1 FROM public.variation_groups vg 
      WHERE vg.id = variation_options.variation_group_id 
        AND public.is_restaurant_member(vg.restaurant_id)
    )
  );

CREATE POLICY "Admins manage variation_options" ON public.variation_options
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.variation_groups vg 
      WHERE vg.id = variation_options.variation_group_id 
        AND public.is_restaurant_admin(vg.restaurant_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.variation_groups vg 
      WHERE vg.id = variation_options.variation_group_id 
        AND public.is_restaurant_admin(vg.restaurant_id)
    )
  );

-- H. COMMANDES : FERMÉES AU PUBLIC DIRECT (ACCÈS RÉSERVÉ AU PERSONNEL)
-- V5.17 : un membre Staff n'accède qu'aux commandes de ses branches (temps réel compris)
CREATE POLICY "Staff view orders" ON public.orders
  FOR SELECT USING (public.can_access_branch(restaurant_id, branch_slug));

CREATE POLICY "Staff update orders" ON public.orders
  FOR UPDATE USING (public.can_access_branch(restaurant_id, branch_slug))
  WITH CHECK (public.can_access_branch(restaurant_id, branch_slug));

CREATE POLICY "Admins delete orders" ON public.orders
  FOR DELETE USING (public.is_restaurant_admin(restaurant_id));

-- I. ARTICLES DE COMMANDE : FERMÉS AU PUBLIC DIRECT
CREATE POLICY "Staff view order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o 
      WHERE o.id = order_items.order_id 
        AND public.can_access_branch(o.restaurant_id, o.branch_slug)
    )
  );

CREATE POLICY "Staff manage order items" ON public.order_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.orders o 
      WHERE o.id = order_items.order_id 
        AND public.can_access_branch(o.restaurant_id, o.branch_slug)
    )
  );

-- ==============================================================================
-- 19. STORAGE SUPABASE : NETTOYAGE ET SÉCURISATION ZERO-TRUST
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-media', 'restaurant-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Nettoyage de toutes les anciennes politiques de stockage
DROP POLICY IF EXISTS "Public Access to Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Allow upload to Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Staff upload to Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Allow update to Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Staff update Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Allow delete on Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete Restaurant Media" ON storage.objects;
DROP POLICY IF EXISTS "Give users access to own folder" ON storage.objects;

-- 1. Lecture publique : délivrance des images du menu
CREATE POLICY "Public Access to Restaurant Media" ON storage.objects
  FOR SELECT USING (bucket_id = 'restaurant-media');

-- 2. Téléversement (INSERT) : réservé aux membres autorisés dans le dossier de leur restaurant
CREATE POLICY "Staff upload to Restaurant Media" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin'])
  );

-- 3. Mise à jour (UPDATE) : réservée aux membres autorisés dans le dossier de leur restaurant
CREATE POLICY "Staff update Restaurant Media" ON storage.objects
  FOR UPDATE TO authenticated USING (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin'])
  );

-- 4. Suppression (DELETE) : réservée aux administrateurs / propriétaires du restaurant
CREATE POLICY "Admins delete Restaurant Media" ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin'])
  );

-- ==============================================================================
-- 20. FONCTIONS RPC D'ADMINISTRATION (SÉCURISÉES V5.2)
-- Toutes ces fonctions vérifient que l'appelant est administrateur (owner/admin) du
-- restaurant concerné. Elles ne sont PLUS exécutables par le rôle anon.
-- ==============================================================================

-- Disponibilité d'un produit : V5.12 réservée aux owners / admins (le Staff n'a accès qu'aux Commandes)
CREATE OR REPLACE FUNCTION public.admin_toggle_product_availability(
  p_product_id UUID,
  p_is_available BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id UUID;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.products WHERE id = p_product_id;

  IF v_restaurant_id IS NULL THEN
    RAISE EXCEPTION 'Produit introuvable.';
  END IF;

  IF NOT public.is_restaurant_admin(v_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent modifier la disponibilité des plats.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.products
  SET is_available = p_is_available,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_product_id;

  RETURN jsonb_build_object('success', true, 'product_id', p_product_id, 'is_available', p_is_available);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_toggle_product_availability FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_toggle_product_availability TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.15 : contrôle des traductions saisies dans l'administration (usage interne des RPC admin_*).
-- Langues prises en charge : fr, en, am, om, so. Une traduction vide est retirée (texte d'origine affiché).
-- ------------------------------------------------------------------------------
-- Un seul texte : {"en":"…"} → {"en":"…"} ou NULL
CREATE OR REPLACE FUNCTION public.clean_translations(p_raw JSONB, p_max INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_lang TEXT;
  v_value JSONB;
  v_text TEXT;
  v_out JSONB := '{}'::JSONB;
BEGIN
  IF p_raw IS NULL OR jsonb_typeof(p_raw) = 'null' THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(p_raw) <> 'object' THEN
    RAISE EXCEPTION 'Format des traductions invalide.';
  END IF;
  FOR v_lang, v_value IN SELECT key, value FROM jsonb_each(p_raw)
  LOOP
    IF v_lang NOT IN ('fr', 'en', 'am', 'om', 'so') THEN
      RAISE EXCEPTION 'Langue non prise en charge : %', v_lang;
    END IF;
    CONTINUE WHEN jsonb_typeof(v_value) = 'null';
    IF jsonb_typeof(v_value) <> 'string' THEN
      RAISE EXCEPTION 'Format des traductions invalide.';
    END IF;
    v_text := btrim(v_value #>> '{}', E' \n\r\t');
    CONTINUE WHEN v_text = '';
    IF length(v_text) > p_max THEN
      RAISE EXCEPTION 'Traduction trop longue (% caractères maximum).', p_max;
    END IF;
    v_out := v_out || jsonb_build_object(v_lang, v_text);
  END LOOP;
  RETURN nullif(v_out, '{}'::JSONB);
END;
$$;

-- Plusieurs textes : {"en":{"title":"…"}} ; p_limits = {"<champ autorisé>": longueur maximum}
CREATE OR REPLACE FUNCTION public.clean_field_translations(p_raw JSONB, p_limits JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_lang TEXT;
  v_fields JSONB;
  v_key TEXT;
  v_value JSONB;
  v_text TEXT;
  v_clean JSONB;
  v_out JSONB := '{}'::JSONB;
BEGIN
  IF p_raw IS NULL OR jsonb_typeof(p_raw) = 'null' THEN
    RETURN v_out;
  END IF;
  IF jsonb_typeof(p_raw) <> 'object' THEN
    RAISE EXCEPTION 'Format des traductions invalide.';
  END IF;
  FOR v_lang, v_fields IN SELECT key, value FROM jsonb_each(p_raw)
  LOOP
    IF v_lang NOT IN ('fr', 'en', 'am', 'om', 'so') THEN
      RAISE EXCEPTION 'Langue non prise en charge : %', v_lang;
    END IF;
    IF jsonb_typeof(v_fields) <> 'object' THEN
      RAISE EXCEPTION 'Format des traductions invalide.';
    END IF;
    v_clean := '{}'::JSONB;
    FOR v_key, v_value IN SELECT key, value FROM jsonb_each(v_fields)
    LOOP
      IF NOT (p_limits ? v_key) THEN
        RAISE EXCEPTION 'Champ de traduction inconnu : %', v_key;
      END IF;
      CONTINUE WHEN jsonb_typeof(v_value) = 'null';
      IF jsonb_typeof(v_value) <> 'string' THEN
        RAISE EXCEPTION 'Format des traductions invalide.';
      END IF;
      v_text := btrim(v_value #>> '{}', E' \n\r\t');
      CONTINUE WHEN v_text = '';
      IF length(v_text) > (p_limits ->> v_key)::INTEGER THEN
        RAISE EXCEPTION 'Traduction trop longue (% caractères maximum).', p_limits ->> v_key;
      END IF;
      v_clean := v_clean || jsonb_build_object(v_key, v_text);
    END LOOP;
    IF v_clean <> '{}'::JSONB THEN
      v_out := v_out || jsonb_build_object(v_lang, v_clean);
    END IF;
  END LOOP;
  RETURN v_out;
END;
$$;

-- V5.16 : contrôle d'un créneau de disponibilité {days, start, end} (usage interne).
CREATE OR REPLACE FUNCTION public.clean_product_window(p_raw JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_days JSONB;
BEGIN
  IF jsonb_typeof(p_raw) IS DISTINCT FROM 'object' OR jsonb_typeof(p_raw -> 'days') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Disponibilité programmée invalide.';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_raw -> 'days') AS e WHERE e::TEXT !~ '^[0-6]$') THEN
    RAISE EXCEPTION 'Disponibilité programmée : jour invalide.';
  END IF;
  SELECT jsonb_agg(DISTINCT e ORDER BY e) INTO v_days FROM jsonb_array_elements(p_raw -> 'days') AS e;
  IF v_days IS NULL THEN
    RAISE EXCEPTION 'Disponibilité programmée : choisissez au moins un jour.';
  END IF;
  IF public.hhmm_to_minutes(p_raw ->> 'start') IS NULL OR public.hhmm_to_minutes(p_raw ->> 'end') IS NULL THEN
    RAISE EXCEPTION 'Disponibilité programmée : indiquez une heure de début et une heure de fin.';
  END IF;
  RETURN jsonb_build_object('days', v_days, 'start', p_raw ->> 'start', 'end', p_raw ->> 'end');
END;
$$;

-- V5.16 : disponibilité programmée complète. NULL ou {} = NULL. Les branches citées doivent appartenir
-- au même restaurant.
CREATE OR REPLACE FUNCTION public.clean_product_schedule(p_raw JSONB, p_restaurant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_out JSONB;
  v_slug TEXT;
  v_value JSONB;
  v_branches JSONB := '{}'::JSONB;
BEGIN
  IF p_raw IS NULL OR p_raw = '{}'::JSONB OR jsonb_typeof(p_raw) = 'null' THEN
    RETURN NULL;
  END IF;
  v_out := public.clean_product_window(p_raw);
  IF jsonb_typeof(p_raw -> 'enabled') IS DISTINCT FROM 'boolean' THEN
    RAISE EXCEPTION 'Disponibilité programmée invalide.';
  END IF;
  IF p_raw ? 'branches' THEN
    IF jsonb_typeof(p_raw -> 'branches') <> 'object' THEN
      RAISE EXCEPTION 'Disponibilité programmée invalide.';
    END IF;
    FOR v_slug, v_value IN SELECT key, value FROM jsonb_each(p_raw -> 'branches')
    LOOP
      IF NOT EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_slug) THEN
        RAISE EXCEPTION 'Disponibilité programmée : branche inconnue pour ce restaurant.';
      END IF;
      v_branches := v_branches || jsonb_build_object(v_slug, public.clean_product_window(v_value));
    END LOOP;
  END IF;
  RETURN v_out || jsonb_build_object('enabled', p_raw -> 'enabled', 'branches', v_branches);
END;
$$;

REVOKE ALL ON FUNCTION public.clean_product_window(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clean_product_schedule(JSONB, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clean_translations(JSONB, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clean_field_translations(JSONB, JSONB) FROM PUBLIC, anon, authenticated;

-- V5.10 : nouveau paramètre p_display_order. L'ancienne signature (11 paramètres) est supprimée
-- pour éviter toute ambiguïté d'appel ; les appels sans p_display_order restent valides (DEFAULT NULL).
DROP FUNCTION IF EXISTS public.admin_upsert_product(UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, BOOLEAN);
-- V5.11 : nouveau paramètre p_variation_order (ordre des variantes propre au produit).
DROP FUNCTION IF EXISTS public.admin_upsert_product(UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, BOOLEAN, INTEGER);
-- V5.14 : nouveau paramètre p_branch_slugs (branches où le produit est disponible).
DROP FUNCTION IF EXISTS public.admin_upsert_product(UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, BOOLEAN, INTEGER, JSONB);
-- V5.15 : nouveau paramètre p_description_translations (traductions de la description).
DROP FUNCTION IF EXISTS public.admin_upsert_product(UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, BOOLEAN, INTEGER, JSONB, TEXT[]);
-- V5.16 : nouveau paramètre p_availability_schedule (disponibilité programmée).
DROP FUNCTION IF EXISTS public.admin_upsert_product(UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, BOOLEAN, INTEGER, JSONB, TEXT[], JSONB);

CREATE OR REPLACE FUNCTION public.admin_upsert_product(
  p_product_id UUID,
  p_restaurant_id UUID,
  p_category_id UUID,
  p_name TEXT,
  p_slug TEXT,
  p_description TEXT,
  p_price INTEGER,
  p_promotion_price INTEGER DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_is_available BOOLEAN DEFAULT true,
  p_is_promotion BOOLEAN DEFAULT false,
  p_display_order INTEGER DEFAULT NULL,
  p_variation_order JSONB DEFAULT NULL,
  p_branch_slugs TEXT[] DEFAULT NULL,
  p_description_translations JSONB DEFAULT NULL,
  p_availability_schedule JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_restaurant UUID;
  v_slug TEXT;
  v_vo_key TEXT;
  v_vo_value JSONB;
  v_branch_slugs TEXT[] := NULL;
  v_all_branches TEXT[];
  v_translations JSONB;
  v_schedule JSONB;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  SELECT restaurant_id INTO v_existing_restaurant FROM public.products WHERE id = p_product_id;
  IF v_existing_restaurant IS NOT NULL AND v_existing_restaurant <> p_restaurant_id THEN
    RAISE EXCEPTION 'Accès refusé : ce produit appartient à un autre restaurant.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = p_category_id AND restaurant_id = p_restaurant_id) THEN
    RAISE EXCEPTION 'Catégorie invalide pour ce restaurant.';
  END IF;

  IF coalesce(trim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Le nom du produit est obligatoire.';
  END IF;

  -- V5.13 : p_price NULL = produit sans prix principal (autorisé) ; 0 reste un vrai prix de 0 FDJ.
  IF (p_price IS NOT NULL AND p_price < 0) OR (p_promotion_price IS NOT NULL AND p_promotion_price < 0) THEN
    RAISE EXCEPTION 'Prix invalide.';
  END IF;

  IF p_display_order IS NOT NULL AND (p_display_order < 1 OR p_display_order > 9999) THEN
    RAISE EXCEPTION 'Ordre d''affichage invalide : indiquez un nombre entre 1 et 9999 (ou laissez vide).';
  END IF;

  -- V5.11 : ordre des variantes {"<id du groupe>": rang 1..999}, groupes du même restaurant uniquement.
  -- NULL = ordre actuel conservé (appel sans ce paramètre) ; {} = ordre par défaut.
  IF p_variation_order IS NOT NULL THEN
    IF jsonb_typeof(p_variation_order) <> 'object' THEN
      RAISE EXCEPTION 'Ordre des variantes invalide.';
    END IF;
    FOR v_vo_key, v_vo_value IN SELECT key, value FROM jsonb_each(p_variation_order)
    LOOP
      IF v_vo_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         OR NOT EXISTS (SELECT 1 FROM public.variation_groups WHERE id = v_vo_key::UUID AND restaurant_id = p_restaurant_id) THEN
        RAISE EXCEPTION 'Ordre des variantes invalide : variante inconnue pour ce restaurant.';
      END IF;
      IF jsonb_typeof(v_vo_value) <> 'number' OR v_vo_value::TEXT !~ '^[0-9]{1,3}$'
         OR (v_vo_value::TEXT)::INTEGER < 1 THEN
        RAISE EXCEPTION 'Ordre des variantes invalide : indiquez des nombres entiers de 1 à 999.';
      END IF;
    END LOOP;
  END IF;

  -- V5.14 : branches où le produit est disponible. NULL = réglage actuel conservé (appel sans ce
  -- paramètre ; un nouveau produit est alors disponible partout). Sinon : au moins une branche, toutes
  -- du même restaurant. Si toutes les branches sont cochées, on enregistre NULL (= toutes, y compris
  -- les branches créées plus tard).
  IF p_branch_slugs IS NOT NULL THEN
    SELECT array_agg(DISTINCT lower(trim(s)) ORDER BY lower(trim(s))) INTO v_branch_slugs
    FROM unnest(p_branch_slugs) AS s
    WHERE coalesce(trim(s), '') <> '';

    IF v_branch_slugs IS NULL OR array_length(v_branch_slugs, 1) IS NULL THEN
      RAISE EXCEPTION 'Sélectionnez au moins une branche où le produit est disponible.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM unnest(v_branch_slugs) AS s
      WHERE NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.restaurant_id = p_restaurant_id AND b.slug = s)
    ) THEN
      RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
    END IF;

    SELECT array_agg(slug ORDER BY slug) INTO v_all_branches
    FROM public.branches WHERE restaurant_id = p_restaurant_id;

    IF v_all_branches <@ v_branch_slugs THEN
      v_branch_slugs := NULL;
    END IF;
  END IF;

  -- V5.15 : traductions de la description. NULL = traductions actuelles conservées ; {} = aucune.
  v_translations := public.clean_translations(p_description_translations, 2000);

  -- V5.16 : disponibilité programmée. NULL = réglage actuel conservé ; {} = retirée.
  v_schedule := public.clean_product_schedule(p_availability_schedule, p_restaurant_id);

  -- Slug unique par restaurant : suffixe automatique en cas de doublon de nom
  v_slug := coalesce(nullif(trim(p_slug), ''), 'produit');
  IF EXISTS (
    SELECT 1 FROM public.products
    WHERE restaurant_id = p_restaurant_id AND slug = v_slug AND id <> p_product_id
  ) THEN
    v_slug := v_slug || '-' || substr(p_product_id::text, 1, 6);
  END IF;

  INSERT INTO public.products (
    id, restaurant_id, category_id, name, slug, description,
    price, promotion_price, image_url, is_available, is_promotion, display_order, variation_order, branch_slugs,
    description_translations, availability_schedule, updated_at
  ) VALUES (
    p_product_id, p_restaurant_id, p_category_id, trim(p_name), v_slug, trim(coalesce(p_description, '')),
    p_price, p_promotion_price, nullif(trim(coalesce(p_image_url, '')), ''), p_is_available, p_is_promotion,
    p_display_order, p_variation_order, v_branch_slugs, v_translations, v_schedule, timezone('utc'::text, now())
  )
  ON CONFLICT (id) DO UPDATE SET
    category_id = EXCLUDED.category_id,
    name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    description = EXCLUDED.description,
    price = EXCLUDED.price,
    promotion_price = EXCLUDED.promotion_price,
    image_url = EXCLUDED.image_url,
    is_available = EXCLUDED.is_available,
    is_promotion = EXCLUDED.is_promotion,
    display_order = EXCLUDED.display_order,
    variation_order = CASE WHEN p_variation_order IS NULL THEN public.products.variation_order ELSE EXCLUDED.variation_order END,
    branch_slugs = CASE WHEN p_branch_slugs IS NULL THEN public.products.branch_slugs ELSE EXCLUDED.branch_slugs END,
    description_translations = CASE WHEN p_description_translations IS NULL THEN public.products.description_translations ELSE EXCLUDED.description_translations END,
    availability_schedule = CASE WHEN p_availability_schedule IS NULL THEN public.products.availability_schedule ELSE EXCLUDED.availability_schedule END,
    updated_at = timezone('utc'::text, now());

  RETURN jsonb_build_object('success', true, 'product_id', p_product_id, 'slug', v_slug);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_product FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_product TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_product(p_product_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id UUID;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.products WHERE id = p_product_id;

  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'product_id', p_product_id, 'already_deleted', true);
  END IF;

  IF NOT public.is_restaurant_admin(v_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.products WHERE id = p_product_id;
  RETURN jsonb_build_object('success', true, 'product_id', p_product_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_product FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_product TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_upsert_category(
  p_category_id UUID,
  p_restaurant_id UUID,
  p_name TEXT,
  p_slug TEXT,
  p_display_order INTEGER DEFAULT 0,
  p_image_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_restaurant UUID;
  v_slug TEXT;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  SELECT restaurant_id INTO v_existing_restaurant FROM public.categories WHERE id = p_category_id;
  IF v_existing_restaurant IS NOT NULL AND v_existing_restaurant <> p_restaurant_id THEN
    RAISE EXCEPTION 'Accès refusé : cette catégorie appartient à un autre restaurant.' USING ERRCODE = '42501';
  END IF;

  IF coalesce(trim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Le nom de la catégorie est obligatoire.';
  END IF;

  v_slug := coalesce(nullif(trim(p_slug), ''), 'categorie');
  IF EXISTS (
    SELECT 1 FROM public.categories
    WHERE restaurant_id = p_restaurant_id AND slug = v_slug AND id <> p_category_id
  ) THEN
    v_slug := v_slug || '-' || substr(p_category_id::text, 1, 6);
  END IF;

  INSERT INTO public.categories (
    id, restaurant_id, name, slug, display_order, image_url, is_active
  ) VALUES (
    p_category_id, p_restaurant_id, trim(p_name), v_slug, coalesce(p_display_order, 0),
    nullif(trim(coalesce(p_image_url, '')), ''), true
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    display_order = EXCLUDED.display_order,
    image_url = EXCLUDED.image_url;

  RETURN jsonb_build_object('success', true, 'category_id', p_category_id, 'slug', v_slug);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_category FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_category TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_category(p_category_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id UUID;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.categories WHERE id = p_category_id;

  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'category_id', p_category_id, 'already_deleted', true);
  END IF;

  IF NOT public.is_restaurant_admin(v_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  -- Protection : on ne supprime pas une catégorie qui contient encore des plats
  -- (la clé étrangère supprimerait les plats en cascade).
  IF EXISTS (SELECT 1 FROM public.products WHERE category_id = p_category_id) THEN
    RAISE EXCEPTION 'Cette catégorie contient encore des plats. Déplacez-les ou supprimez-les avant de supprimer la catégorie.';
  END IF;

  -- Retrait de la catégorie des groupes de variations qui la référencent
  UPDATE public.variation_groups
  SET category_ids = array_remove(category_ids, p_category_id::text)
  WHERE restaurant_id = v_restaurant_id AND p_category_id::text = ANY(category_ids);

  DELETE FROM public.categories WHERE id = p_category_id;
  RETURN jsonb_build_object('success', true, 'category_id', p_category_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_category FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_category TO authenticated, service_role;

-- Création / mise à jour d'un groupe de variations ET de toutes ses options (transaction unique)
-- p_options : tableau JSON [{ "id": uuid, "name": text, "price": int, "basePrice": int|null }, ...]
CREATE OR REPLACE FUNCTION public.admin_upsert_variation_group(
  p_group_id UUID,
  p_restaurant_id UUID,
  p_title TEXT,
  p_type TEXT,
  p_is_required BOOLEAN,
  p_category_ids TEXT[],
  p_options JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_restaurant UUID;
  v_opt JSONB;
  v_opt_id UUID;
  v_opt_name TEXT;
  v_opt_price INTEGER;
  v_opt_base INTEGER;
  v_keep UUID[] := '{}'::UUID[];
  v_index INTEGER := 0;
  v_sort_order INTEGER;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  SELECT restaurant_id INTO v_existing_restaurant FROM public.variation_groups WHERE id = p_group_id;
  IF v_existing_restaurant IS NOT NULL AND v_existing_restaurant <> p_restaurant_id THEN
    RAISE EXCEPTION 'Accès refusé : ce groupe appartient à un autre restaurant.' USING ERRCODE = '42501';
  END IF;

  IF coalesce(trim(p_title), '') = '' THEN
    RAISE EXCEPTION 'Le nom du groupe de variations est obligatoire.';
  END IF;

  IF p_type NOT IN ('single', 'multiple_with_quantity') THEN
    RAISE EXCEPTION 'Type de variation invalide : %', p_type;
  END IF;

  IF p_options IS NULL OR jsonb_typeof(p_options) <> 'array' OR jsonb_array_length(p_options) = 0 THEN
    RAISE EXCEPTION 'Au moins une option est requise.';
  END IF;

  IF jsonb_array_length(p_options) > 100 THEN
    RAISE EXCEPTION 'Nombre d''options excessif (maximum 100).';
  END IF;

  -- Nouveau groupe : placé à la fin de la liste
  IF v_existing_restaurant IS NULL THEN
    SELECT coalesce(max(sort_order), 0) + 1 INTO v_sort_order
    FROM public.variation_groups WHERE restaurant_id = p_restaurant_id;
  END IF;

  INSERT INTO public.variation_groups (id, restaurant_id, title, type, is_required, category_ids, sort_order)
  VALUES (
    p_group_id, p_restaurant_id, trim(p_title), p_type, coalesce(p_is_required, false),
    coalesce(p_category_ids, '{}'::TEXT[]), coalesce(v_sort_order, 0)
  )
  ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title,
    type = EXCLUDED.type,
    is_required = EXCLUDED.is_required,
    category_ids = EXCLUDED.category_ids;

  FOR v_opt IN SELECT * FROM jsonb_array_elements(p_options)
  LOOP
    v_index := v_index + 1;
    v_opt_name := trim(coalesce(v_opt ->> 'name', ''));
    IF v_opt_name = '' THEN
      RAISE EXCEPTION 'Chaque option doit avoir un nom.';
    END IF;

    IF (v_opt ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      v_opt_id := (v_opt ->> 'id')::UUID;
    ELSE
      v_opt_id := gen_random_uuid();
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.variation_options WHERE id = v_opt_id AND variation_group_id <> p_group_id
    ) THEN
      RAISE EXCEPTION 'L''option « % » appartient déjà à un autre groupe.', v_opt_name;
    END IF;

    v_opt_price := GREATEST(coalesce((v_opt ->> 'price')::INTEGER, 0), 0);
    v_opt_base := nullif(GREATEST(coalesce((v_opt ->> 'basePrice')::INTEGER, 0), 0), 0);
    IF p_type <> 'single' THEN
      v_opt_base := NULL; -- le prix de base ne s'applique qu'aux choix uniques
    END IF;

    INSERT INTO public.variation_options (
      id, variation_group_id, group_id, name, price_adjustment, price, base_price, sort_order
    ) VALUES (
      v_opt_id, p_group_id, p_group_id, v_opt_name, v_opt_price, v_opt_price, v_opt_base, v_index
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      price_adjustment = EXCLUDED.price_adjustment,
      price = EXCLUDED.price,
      base_price = EXCLUDED.base_price,
      sort_order = EXCLUDED.sort_order;

    v_keep := array_append(v_keep, v_opt_id);
  END LOOP;

  -- Suppression des options retirées dans l'administration
  DELETE FROM public.variation_options
  WHERE variation_group_id = p_group_id AND NOT (id = ANY(v_keep));

  RETURN jsonb_build_object('success', true, 'group_id', p_group_id, 'options_count', array_length(v_keep, 1));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_variation_group FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_variation_group TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_variation_group(p_group_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id UUID;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.variation_groups WHERE id = p_group_id;

  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'group_id', p_group_id, 'already_deleted', true);
  END IF;

  IF NOT public.is_restaurant_admin(v_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  -- Les options sont supprimées en cascade (ON DELETE CASCADE)
  DELETE FROM public.variation_groups WHERE id = p_group_id;
  RETURN jsonb_build_object('success', true, 'group_id', p_group_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_variation_group FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_variation_group TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.3 : Paramètres → Général (nom, description, email, logo, couverture, devise,
-- langue, téléphone, limites de commande, réseaux sociaux). Validation complète côté serveur.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_restaurant_settings(
  p_restaurant_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
  v_description TEXT;
  v_email TEXT;
  v_logo TEXT;
  v_cover TEXT;
  v_currency TEXT;
  v_language TEXT;
  v_phone TEXT;
  v_phone_country TEXT;
  v_dial TEXT;
  -- Pays proposés dans l'administration → indicatif (miroir de lib/phoneCountries.ts)
  v_dial_codes CONSTANT JSONB := '{
    "DJ":"253","US":"1","CA":"1","GB":"44","ET":"251","SO":"252",
    "AT":"43","BE":"32","BG":"359","HR":"385","CY":"357","EE":"372","FI":"358","FR":"33","DE":"49",
    "GR":"30","IE":"353","IT":"39","LV":"371","LT":"370","LU":"352","MT":"356","NL":"31",
    "PT":"351","SK":"421","SI":"386","ES":"34",
    "BJ":"229","BF":"226","CI":"225","GW":"245","ML":"223","NE":"227","SN":"221","TG":"228",
    "CM":"237","CF":"236","TD":"235","CG":"242","GQ":"240","GA":"241"
  }'::JSONB;
  v_limit_max INTEGER;
  v_limit_hours INTEGER;
  v_link JSONB;
  v_platform TEXT;
  v_value TEXT;
  v_link_id TEXT;
  v_socials JSONB := '[]'::JSONB;
  v_scopes JSONB;
  v_scope_key TEXT;
  v_scope_value TEXT;
  v_row public.restaurants%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  -- Nom (obligatoire)
  v_name := trim(coalesce(p_settings ->> 'name', ''));
  IF v_name = '' THEN
    RAISE EXCEPTION 'Le nom du restaurant est obligatoire.';
  END IF;
  IF length(v_name) > 80 THEN
    RAISE EXCEPTION 'Le nom du restaurant est trop long (80 caractères maximum).';
  END IF;

  -- Description
  v_description := trim(coalesce(p_settings ->> 'description', ''));
  IF length(v_description) > 500 THEN
    RAISE EXCEPTION 'La description est trop longue (500 caractères maximum).';
  END IF;

  -- Email (facultatif)
  v_email := lower(trim(coalesce(p_settings ->> 'email', '')));
  IF v_email <> '' AND (length(v_email) > 254 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN
    RAISE EXCEPTION 'Adresse email invalide.';
  END IF;

  -- Images (logo / couverture) : URL https ou chemin local du site
  v_logo := nullif(trim(coalesce(p_settings ->> 'logo_url', '')), '');
  v_cover := nullif(trim(coalesce(p_settings ->> 'cover_url', '')), '');
  IF v_logo IS NOT NULL AND (length(v_logo) > 1000 OR v_logo !~ '^(https://|/)[^\s]+$') THEN
    RAISE EXCEPTION 'Adresse du logo invalide.';
  END IF;
  IF v_cover IS NOT NULL AND (length(v_cover) > 1000 OR v_cover !~ '^(https://|/)[^\s]+$') THEN
    RAISE EXCEPTION 'Adresse de l''image de couverture invalide.';
  END IF;

  -- Devise et langue prises en charge par le site
  -- V5.4 : devise d'affichage propre à chaque restaurant (aucune conversion des prix)
  v_currency := upper(trim(coalesce(p_settings ->> 'currency', 'FDJ')));
  IF v_currency NOT IN ('FDJ', 'USD', 'CAD', 'GBP', 'ETB', 'SOS', 'EUR', 'XOF', 'XAF') THEN
    RAISE EXCEPTION 'Devise non prise en charge : %', v_currency;
  END IF;

  v_language := lower(trim(coalesce(p_settings ->> 'language', 'fr')));
  IF v_language NOT IN ('fr', 'en', 'am', 'om', 'so') THEN
    RAISE EXCEPTION 'Langue non prise en charge : %', v_language;
  END IF;

  -- V5.11 : langues activées et périmètre (client / admin / both). La langue par défaut
  -- doit être proposée aux clients, et au moins une langue doit servir à l'administration.
  IF p_settings ? 'language_scopes' THEN
    v_scopes := p_settings -> 'language_scopes';
    IF jsonb_typeof(v_scopes) <> 'object' THEN
      RAISE EXCEPTION 'Format des langues invalide.';
    END IF;
    FOR v_scope_key, v_scope_value IN SELECT key, value FROM jsonb_each_text(v_scopes)
    LOOP
      IF v_scope_key NOT IN ('fr', 'en', 'am', 'om', 'so') THEN
        RAISE EXCEPTION 'Langue non prise en charge : %', v_scope_key;
      END IF;
      IF v_scope_value NOT IN ('client', 'admin', 'both') THEN
        RAISE EXCEPTION 'Périmètre de langue invalide : %', v_scope_value;
      END IF;
    END LOOP;
    IF coalesce(v_scopes ->> v_language, '') NOT IN ('client', 'both') THEN
      RAISE EXCEPTION 'La langue par défaut doit être proposée aux clients.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM jsonb_each_text(v_scopes) WHERE value IN ('admin', 'both')) THEN
      RAISE EXCEPTION 'Choisissez au moins une langue pour l''administration.';
    END IF;
  END IF;

  -- Téléphone : format international « +25377123456 » (facultatif) + pays cohérent avec l'indicatif
  v_phone := regexp_replace(coalesce(p_settings ->> 'phone', ''), '[\s().-]', '', 'g');
  IF v_phone <> '' AND v_phone !~ '^\+[0-9]{6,15}$' THEN
    RAISE EXCEPTION 'Numéro de téléphone invalide.';
  END IF;

  v_phone_country := upper(trim(coalesce(p_settings ->> 'phone_country', 'DJ')));
  v_dial := v_dial_codes ->> v_phone_country;
  IF v_dial IS NULL THEN
    RAISE EXCEPTION 'Pays du téléphone non pris en charge : %', v_phone_country;
  END IF;
  IF v_phone <> '' AND v_phone NOT LIKE '+' || v_dial || '%' THEN
    RAISE EXCEPTION 'Le numéro de téléphone ne correspond pas à l''indicatif du pays choisi (+%).', v_dial;
  END IF;

  -- Limites de commande : les deux valeurs ensemble, ou aucune (pas de limite)
  IF coalesce(p_settings ->> 'order_limit_max', '') !~ '^[0-9]{0,6}$'
     OR coalesce(p_settings ->> 'order_limit_period_hours', '') !~ '^[0-9]{0,6}$' THEN
    RAISE EXCEPTION 'Les limites de commande doivent être des nombres entiers.';
  END IF;
  v_limit_max := nullif(p_settings ->> 'order_limit_max', '')::INTEGER;
  v_limit_hours := nullif(p_settings ->> 'order_limit_period_hours', '')::INTEGER;
  IF (v_limit_max IS NULL) <> (v_limit_hours IS NULL) THEN
    RAISE EXCEPTION 'Renseignez à la fois le nombre maximum de commandes et la période (ou laissez les deux vides).';
  END IF;
  IF v_limit_max IS NOT NULL AND (v_limit_max < 1 OR v_limit_max > 1000) THEN
    RAISE EXCEPTION 'Le nombre maximum de commandes doit être compris entre 1 et 1000.';
  END IF;
  IF v_limit_hours IS NOT NULL AND (v_limit_hours < 1 OR v_limit_hours > 720) THEN
    RAISE EXCEPTION 'La période doit être comprise entre 1 et 720 heures.';
  END IF;

  -- Réseaux sociaux : reconstruits à partir des seules données validées
  IF p_settings ? 'social_links' THEN
    IF jsonb_typeof(p_settings -> 'social_links') <> 'array' THEN
      RAISE EXCEPTION 'Format des réseaux sociaux invalide.';
    END IF;
    IF jsonb_array_length(p_settings -> 'social_links') > 20 THEN
      RAISE EXCEPTION 'Maximum 20 profils de réseaux sociaux.';
    END IF;

    FOR v_link IN SELECT * FROM jsonb_array_elements(p_settings -> 'social_links')
    LOOP
      IF jsonb_typeof(v_link) <> 'object' THEN
        RAISE EXCEPTION 'Format des réseaux sociaux invalide.';
      END IF;

      v_platform := lower(trim(coalesce(v_link ->> 'platform', '')));
      v_value := trim(coalesce(v_link ->> 'value', ''));
      v_link_id := left(trim(coalesce(v_link ->> 'id', '')), 64);

      IF v_platform NOT IN ('whatsapp', 'tiktok', 'instagram', 'facebook') THEN
        RAISE EXCEPTION 'Réseau social non pris en charge : %', v_platform;
      END IF;

      IF v_platform = 'whatsapp' THEN
        v_value := regexp_replace(v_value, '\D', '', 'g');
        IF v_value !~ '^[0-9]{8,15}$' THEN
          RAISE EXCEPTION 'Numéro WhatsApp invalide (indicatif pays + numéro, ex. 25377123456).';
        END IF;
      ELSIF v_value !~ '^https://[^\s]+$' OR length(v_value) > 500 THEN
        RAISE EXCEPTION 'Lien % invalide : il doit commencer par https://', initcap(v_platform);
      END IF;

      IF v_link_id = '' THEN
        v_link_id := gen_random_uuid()::TEXT;
      END IF;

      v_socials := v_socials || jsonb_build_object(
        'id', v_link_id,
        'platform', v_platform,
        'value', v_value,
        'is_active', coalesce((v_link ->> 'is_active')::BOOLEAN, true)
      );
    END LOOP;
  END IF;

  UPDATE public.restaurants
  SET name = v_name,
      description = v_description,
      -- V5.15 : traductions de la description (clé absente = traductions actuelles conservées)
      description_translations = CASE WHEN p_settings ? 'description_translations'
        THEN public.clean_translations(p_settings -> 'description_translations', 500)
        ELSE description_translations END,
      email = v_email,
      logo_url = v_logo,
      cover_url = v_cover,
      currency = v_currency,
      language = v_language,
      language_scopes = CASE WHEN p_settings ? 'language_scopes' THEN v_scopes ELSE language_scopes END,
      phone = nullif(v_phone, ''),
      phone_country = v_phone_country,
      order_limit_max = v_limit_max,
      order_limit_period_hours = v_limit_hours,
      social_links = CASE WHEN p_settings ? 'social_links' THEN v_socials ELSE social_links END,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_restaurant_settings FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_restaurant_settings TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.5 : Paramètres → Apparence (mode d'affichage, en-tête, thème, couleurs)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_restaurant_appearance(
  p_restaurant_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode TEXT;
  v_header TEXT;
  v_layout TEXT;
  v_primary TEXT;
  v_secondary TEXT;
  v_row public.restaurants%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  v_mode := lower(trim(coalesce(p_settings ->> 'display_mode', 'light')));
  IF v_mode NOT IN ('light', 'dark') THEN
    RAISE EXCEPTION 'Mode d''affichage non pris en charge : %', v_mode;
  END IF;

  v_header := lower(trim(coalesce(p_settings ->> 'header_style', 'modern')));
  IF v_header NOT IN ('modern', 'classic') THEN
    RAISE EXCEPTION 'Style d''en-tête non pris en charge : %', v_header;
  END IF;

  v_layout := lower(trim(coalesce(p_settings ->> 'layout_theme', 'modern')));
  IF v_layout NOT IN ('modern', 'minimal', 'grid') THEN
    RAISE EXCEPTION 'Thème non pris en charge : %', v_layout;
  END IF;

  v_primary := lower(trim(coalesce(p_settings ->> 'primary_color', '')));
  v_secondary := lower(trim(coalesce(p_settings ->> 'secondary_color', '')));
  IF v_primary !~ '^#[0-9a-f]{6}$' THEN
    RAISE EXCEPTION 'Couleur primaire invalide (format attendu : #RRGGBB).';
  END IF;
  IF v_secondary !~ '^#[0-9a-f]{6}$' THEN
    RAISE EXCEPTION 'Couleur secondaire invalide (format attendu : #RRGGBB).';
  END IF;

  UPDATE public.restaurants
  SET display_mode = v_mode,
      header_style = v_header,
      layout_theme = v_layout,
      primary_color = v_primary,
      secondary_color = v_secondary,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_restaurant_appearance FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_restaurant_appearance TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.6 : Paramètres → Entreprise (adresses, téléphones, fermeture exceptionnelle, fuseau horaire,
-- horaires d'ouverture, modes de commande). Réservé aux owners / admins du restaurant concerné.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_restaurant_company(
  p_restaurant_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Fuseaux autorisés : mêmes pays que les indicatifs / devises (à garder aligné avec lib/timezones.ts)
  v_allowed_tz CONSTANT TEXT[] := ARRAY[
    'Africa/Djibouti',
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles',
    'America/Anchorage', 'Pacific/Honolulu',
    'America/St_Johns', 'America/Halifax', 'America/Toronto', 'America/Winnipeg', 'America/Regina',
    'America/Edmonton', 'America/Vancouver',
    'Europe/London', 'Africa/Addis_Ababa', 'Africa/Mogadishu',
    'Europe/Berlin', 'Europe/Vienna', 'Europe/Brussels', 'Europe/Sofia', 'Asia/Nicosia', 'Europe/Zagreb',
    'Europe/Madrid', 'Atlantic/Canary', 'Europe/Tallinn', 'Europe/Helsinki', 'Europe/Paris', 'Europe/Athens',
    'Europe/Dublin', 'Europe/Rome', 'Europe/Riga', 'Europe/Vilnius', 'Europe/Luxembourg', 'Europe/Malta',
    'Europe/Amsterdam', 'Europe/Lisbon', 'Atlantic/Madeira', 'Atlantic/Azores', 'Europe/Bratislava', 'Europe/Ljubljana',
    'Africa/Porto-Novo', 'Africa/Ouagadougou', 'Africa/Abidjan', 'Africa/Bissau', 'Africa/Bamako', 'Africa/Niamey',
    'Africa/Dakar', 'Africa/Lome',
    'Africa/Douala', 'Africa/Bangui', 'Africa/Brazzaville', 'Africa/Libreville', 'Africa/Malabo', 'Africa/Ndjamena'
  ];
  v_addresses JSONB := '[]'::JSONB;
  v_phones JSONB := '[]'::JSONB;
  v_hours JSONB := '[]'::JSONB;
  v_elem JSONB;
  v_text TEXT;
  v_label TEXT;
  v_closure_enabled BOOLEAN;
  v_closure_start DATE;
  v_closure_end DATE;
  v_reason TEXT;
  v_tz TEXT;
  v_hours_enabled BOOLEAN;
  v_open TEXT;
  v_close TEXT;
  v_row public.restaurants%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  -- Adresses (10 maximum, 200 caractères chacune, lignes vides ignorées)
  IF jsonb_typeof(coalesce(p_settings -> 'addresses', '[]'::JSONB)) <> 'array' THEN
    RAISE EXCEPTION 'Adresses invalides.';
  END IF;
  FOR v_elem IN SELECT * FROM jsonb_array_elements(coalesce(p_settings -> 'addresses', '[]'::JSONB)) LOOP
    IF jsonb_typeof(v_elem) <> 'string' THEN
      RAISE EXCEPTION 'Adresses invalides.';
    END IF;
    v_text := trim(v_elem #>> '{}');
    CONTINUE WHEN v_text = '';
    IF length(v_text) > 200 THEN
      RAISE EXCEPTION 'Une adresse dépasse 200 caractères.';
    END IF;
    v_addresses := v_addresses || to_jsonb(v_text);
  END LOOP;
  IF jsonb_array_length(v_addresses) > 10 THEN
    RAISE EXCEPTION '10 adresses maximum.';
  END IF;

  -- Téléphones : format international « +XXXXXXXX » (validé par pays côté administration)
  IF jsonb_typeof(coalesce(p_settings -> 'phones', '[]'::JSONB)) <> 'array' THEN
    RAISE EXCEPTION 'Téléphones invalides.';
  END IF;
  FOR v_elem IN SELECT * FROM jsonb_array_elements(coalesce(p_settings -> 'phones', '[]'::JSONB)) LOOP
    IF jsonb_typeof(v_elem) <> 'object' THEN
      RAISE EXCEPTION 'Téléphones invalides.';
    END IF;
    v_text := trim(coalesce(v_elem ->> 'number', ''));
    v_label := trim(coalesce(v_elem ->> 'label', ''));
    IF v_text !~ '^\+[1-9][0-9]{6,14}$' THEN
      RAISE EXCEPTION 'Numéro de téléphone invalide : %', v_text;
    END IF;
    IF length(v_label) > 40 THEN
      RAISE EXCEPTION 'Libellé de téléphone trop long (40 caractères maximum).';
    END IF;
    v_phones := v_phones || jsonb_build_array(jsonb_build_object('label', v_label, 'number', v_text));
  END LOOP;
  IF jsonb_array_length(v_phones) > 10 THEN
    RAISE EXCEPTION '10 numéros maximum.';
  END IF;

  -- Fermeture exceptionnelle
  v_closure_enabled := coalesce((p_settings ->> 'closure_enabled')::BOOLEAN, false);
  BEGIN
    v_closure_start := nullif(p_settings ->> 'closure_start', '')::DATE;
    v_closure_end := nullif(p_settings ->> 'closure_end', '')::DATE;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Dates de fermeture exceptionnelle invalides.';
  END;
  IF v_closure_enabled THEN
    IF v_closure_start IS NULL OR v_closure_end IS NULL THEN
      RAISE EXCEPTION 'Renseignez la date de début et la date de fin de la fermeture exceptionnelle.';
    END IF;
    IF v_closure_end < v_closure_start THEN
      RAISE EXCEPTION 'La date de fin doit être identique ou postérieure à la date de début.';
    END IF;
  END IF;
  v_reason := trim(coalesce(p_settings ->> 'closure_reason', ''));
  IF length(v_reason) > 150 THEN
    RAISE EXCEPTION 'La raison de la fermeture ne doit pas dépasser 150 caractères.';
  END IF;

  -- Fuseau horaire
  v_tz := trim(coalesce(p_settings ->> 'timezone', ''));
  IF NOT (v_tz = ANY (v_allowed_tz)) THEN
    RAISE EXCEPTION 'Fuseau horaire non pris en charge : %', v_tz;
  END IF;

  -- Horaires d'ouverture : exactement 7 jours (lundi → dimanche)
  v_hours_enabled := coalesce((p_settings ->> 'opening_hours_enabled')::BOOLEAN, false);
  IF jsonb_typeof(p_settings -> 'opening_hours') IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_settings -> 'opening_hours') <> 7 THEN
    RAISE EXCEPTION 'Horaires d''ouverture invalides (7 jours attendus).';
  END IF;
  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_settings -> 'opening_hours') LOOP
    v_open := coalesce(v_elem ->> 'open', '');
    v_close := coalesce(v_elem ->> 'close', '');
    IF public.hhmm_to_minutes(v_open) IS NULL OR public.hhmm_to_minutes(v_close) IS NULL THEN
      RAISE EXCEPTION 'Horaire invalide (format attendu : HH:MM).';
    END IF;
    v_hours := v_hours || jsonb_build_array(jsonb_build_object(
      'closed', coalesce((v_elem ->> 'closed')::BOOLEAN, false),
      'open', v_open,
      'close', v_close
    ));
  END LOOP;

  UPDATE public.restaurants
  SET company_addresses = v_addresses,
      company_phones = v_phones,
      closure_enabled = v_closure_enabled,
      closure_start = v_closure_start,
      closure_end = v_closure_end,
      closure_reason = v_reason,
      timezone = v_tz,
      opening_hours_enabled = v_hours_enabled,
      opening_hours = v_hours,
      service_delivery = coalesce((p_settings ->> 'service_delivery')::BOOLEAN, true),
      service_dine_in = coalesce((p_settings ->> 'service_dine_in')::BOOLEAN, true),
      service_takeaway = coalesce((p_settings ->> 'service_takeaway')::BOOLEAN, true),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_restaurant_company FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_restaurant_company TO authenticated, service_role;
-- ------------------------------------------------------------------------------
-- V5.7 : Paramètres → Livraison (par branche). Réservé aux owners / admins du restaurant concerné.
-- Les zones et l'activation sont toujours rattachées à UN restaurant et à UNE de ses branches.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_branch_delivery(
  p_restaurant_id UUID,
  p_branch_slug TEXT,
  p_enabled BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.branches%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent modifier la livraison.';
  END IF;
  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'Valeur d''activation invalide.';
  END IF;

  UPDATE public.branches
  SET delivery_enabled = p_enabled
  WHERE restaurant_id = p_restaurant_id AND slug = lower(trim(coalesce(p_branch_slug, '')))
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
  END IF;
  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_delivery_zone(
  p_restaurant_id UUID,
  p_branch_slug TEXT,
  p_zone_id UUID,
  p_name TEXT,
  p_description TEXT,
  p_price INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_branch TEXT := lower(trim(coalesce(p_branch_slug, '')));
  v_name TEXT := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_desc TEXT := nullif(trim(coalesce(p_description, '')), '');
  v_row public.delivery_zones%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent modifier la livraison.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_branch) THEN
    RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'Le nom de la zone est obligatoire.';
  END IF;
  IF length(v_name) > 60 THEN
    RAISE EXCEPTION 'Le nom de la zone ne doit pas dépasser 60 caractères.';
  END IF;
  IF v_desc IS NOT NULL AND length(v_desc) > 200 THEN
    RAISE EXCEPTION 'La description ne doit pas dépasser 200 caractères.';
  END IF;
  IF p_price IS NULL OR p_price < 0 OR p_price > 1000000 THEN
    RAISE EXCEPTION 'Frais de livraison invalides (nombre entier entre 0 et 1 000 000).';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.delivery_zones
    WHERE restaurant_id = p_restaurant_id AND branch_slug = v_branch AND is_active = true
      AND lower(name) = lower(v_name) AND (p_zone_id IS NULL OR id <> p_zone_id)
  ) THEN
    RAISE EXCEPTION 'Une zone « % » existe déjà pour cette branche.', v_name;
  END IF;

  IF p_zone_id IS NULL THEN
    INSERT INTO public.delivery_zones (restaurant_id, zone_slug, name, description, branch_slug, price, is_active)
    VALUES (
      p_restaurant_id,
      'z_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
      v_name, v_desc, v_branch, p_price, true
    )
    RETURNING * INTO v_row;
  ELSE
    -- La zone doit appartenir au restaurant ET à la branche indiqués (aucune modification croisée)
    UPDATE public.delivery_zones
    SET name = v_name, description = v_desc, price = p_price
    WHERE id = p_zone_id AND restaurant_id = p_restaurant_id AND branch_slug = v_branch AND is_active = true
    RETURNING * INTO v_row;
    IF v_row.id IS NULL THEN
      RAISE EXCEPTION 'Zone introuvable pour cette branche.';
    END IF;
  END IF;
  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_delivery_zone(
  p_restaurant_id UUID,
  p_zone_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent modifier la livraison.';
  END IF;
  -- Les commandes passées conservent le nom de la zone (colonne texte) : rien n'est perdu.
  DELETE FROM public.delivery_zones WHERE id = p_zone_id AND restaurant_id = p_restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Zone introuvable pour ce restaurant.';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_branch_delivery(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_save_delivery_zone(UUID, TEXT, UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_delivery_zone(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_branch_delivery(UUID, TEXT, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_save_delivery_zone(UUID, TEXT, UUID, TEXT, TEXT, INTEGER) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_delivery_zone(UUID, UUID) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.8 : Paramètres → Livraison → Livraison gratuite. Enregistre en une seule transaction
-- l'interrupteur général du restaurant et le créneau de chacune de SES branches.
-- p_branches : [{ "slug": "<branche>", "enabled": true, "start": 660, "end": 900 }, ...]
-- (minutes depuis minuit ; start > end = créneau qui traverse minuit ; start = end = toute la journée)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_free_delivery(
  p_restaurant_id UUID,
  p_enabled BOOLEAN,
  p_branches JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_slug TEXT;
  v_enabled BOOLEAN;
  v_start INTEGER;
  v_end INTEGER;
  v_branch public.branches%ROWTYPE;
  v_seen TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent modifier la livraison gratuite.';
  END IF;
  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'Valeur d''activation invalide.';
  END IF;
  IF p_branches IS NULL OR jsonb_typeof(p_branches) <> 'array' THEN
    RAISE EXCEPTION 'Liste des branches invalide.';
  END IF;
  IF jsonb_array_length(p_branches) > 100 THEN
    RAISE EXCEPTION 'Trop de branches.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_branches) LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Réglage de branche invalide.';
    END IF;
    v_slug := lower(trim(coalesce(v_item ->> 'slug', '')));
    IF v_slug = ANY (v_seen) THEN
      RAISE EXCEPTION 'Branche en double : %', v_slug;
    END IF;
    v_seen := v_seen || v_slug;

    SELECT * INTO v_branch FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_slug;
    IF v_branch.id IS NULL THEN
      RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
    END IF;

    IF jsonb_typeof(v_item -> 'enabled') <> 'boolean' THEN
      RAISE EXCEPTION 'Valeur d''activation invalide pour la branche %.', v_branch.name;
    END IF;
    v_enabled := (v_item ->> 'enabled')::BOOLEAN;

    v_start := NULL;
    v_end := NULL;
    IF jsonb_typeof(v_item -> 'start') = 'number' THEN
      IF (v_item ->> 'start') !~ '^\d+$' THEN
        RAISE EXCEPTION 'Heure de début invalide pour la branche %.', v_branch.name;
      END IF;
      v_start := (v_item ->> 'start')::INTEGER;
    ELSIF coalesce(jsonb_typeof(v_item -> 'start'), 'null') <> 'null' THEN
      RAISE EXCEPTION 'Heure de début invalide pour la branche %.', v_branch.name;
    END IF;
    IF jsonb_typeof(v_item -> 'end') = 'number' THEN
      IF (v_item ->> 'end') !~ '^\d+$' THEN
        RAISE EXCEPTION 'Heure de fin invalide pour la branche %.', v_branch.name;
      END IF;
      v_end := (v_item ->> 'end')::INTEGER;
    ELSIF coalesce(jsonb_typeof(v_item -> 'end'), 'null') <> 'null' THEN
      RAISE EXCEPTION 'Heure de fin invalide pour la branche %.', v_branch.name;
    END IF;

    IF v_start IS NOT NULL AND (v_start < 0 OR v_start > 1439) THEN
      RAISE EXCEPTION 'Heure de début invalide pour la branche %.', v_branch.name;
    END IF;
    IF v_end IS NOT NULL AND (v_end < 0 OR v_end > 1439) THEN
      RAISE EXCEPTION 'Heure de fin invalide pour la branche %.', v_branch.name;
    END IF;
    IF v_enabled AND (v_start IS NULL OR v_end IS NULL) THEN
      RAISE EXCEPTION 'Indiquez l''heure de début et l''heure de fin de la gratuité pour la branche %.', v_branch.name;
    END IF;

    -- Une offre désactivée garde son dernier créneau (pratique pour la réactiver plus tard)
    UPDATE public.branches
    SET free_delivery_enabled = v_enabled,
        free_delivery_start = coalesce(v_start, free_delivery_start)::SMALLINT,
        free_delivery_end = coalesce(v_end, free_delivery_end)::SMALLINT
    WHERE id = v_branch.id;
  END LOOP;

  UPDATE public.restaurants SET free_delivery_enabled = p_enabled WHERE id = p_restaurant_id;

  RETURN jsonb_build_object(
    'enabled', p_enabled,
    'branches', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'slug', slug, 'enabled', free_delivery_enabled, 'start', free_delivery_start, 'end', free_delivery_end
      ) ORDER BY created_at, name), '[]'::JSONB)
      FROM public.branches WHERE restaurant_id = p_restaurant_id
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_save_free_delivery(UUID, BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_free_delivery(UUID, BOOLEAN, JSONB) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.9 : Paramètres → SEO (titre, description, mots-clés, favicon, image de partage,
-- Twitter/X, vérification Google Search Console). Réservé aux owners / admins du restaurant.
-- Ces valeurs ne servent qu'aux métadonnées (onglet du navigateur, moteurs de recherche,
-- réseaux sociaux, application installée) : elles ne modifient pas le contenu des pages.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_restaurant_seo(
  p_restaurant_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title TEXT;
  v_description TEXT;
  v_keywords JSONB := '[]'::JSONB;
  v_keyword TEXT;
  v_seen TEXT[] := ARRAY[]::TEXT[];
  v_favicon TEXT;
  v_og_image TEXT;
  v_handle TEXT;
  v_card TEXT;
  v_google TEXT;
  v_row public.restaurants%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  -- Titre du site (vide = nom du restaurant)
  v_title := nullif(regexp_replace(trim(coalesce(p_settings ->> 'seo_title', '')), '\s+', ' ', 'g'), '');
  IF v_title IS NOT NULL AND length(v_title) > 70 THEN
    RAISE EXCEPTION 'Le titre du site est trop long (70 caractères maximum).';
  END IF;

  -- Description (vide = description de Paramètres → Général)
  v_description := nullif(regexp_replace(trim(coalesce(p_settings ->> 'seo_description', '')), '\s+', ' ', 'g'), '');
  IF v_description IS NOT NULL AND length(v_description) > 300 THEN
    RAISE EXCEPTION 'La description est trop longue (300 caractères maximum).';
  END IF;

  -- Mots-clés : liste nettoyée, sans doublon (insensible à la casse)
  IF p_settings ? 'seo_keywords' AND jsonb_typeof(p_settings -> 'seo_keywords') <> 'null' THEN
    IF jsonb_typeof(p_settings -> 'seo_keywords') <> 'array' THEN
      RAISE EXCEPTION 'Format des mots-clés invalide.';
    END IF;
    FOR v_keyword IN SELECT jsonb_array_elements_text(p_settings -> 'seo_keywords')
    LOOP
      v_keyword := regexp_replace(trim(v_keyword), '\s+', ' ', 'g');
      CONTINUE WHEN v_keyword = '';
      IF length(v_keyword) > 60 THEN
        RAISE EXCEPTION 'Mot-clé trop long (60 caractères maximum) : %', left(v_keyword, 60);
      END IF;
      IF v_keyword ~ '[,<>"]' THEN
        RAISE EXCEPTION 'Un mot-clé ne peut pas contenir de virgule ni les caractères < > " : %', v_keyword;
      END IF;
      CONTINUE WHEN lower(v_keyword) = ANY (v_seen);
      v_seen := v_seen || lower(v_keyword);
      v_keywords := v_keywords || to_jsonb(v_keyword);
    END LOOP;
    IF jsonb_array_length(v_keywords) > 30 THEN
      RAISE EXCEPTION 'Maximum 30 mots-clés.';
    END IF;
  END IF;

  -- Favicon : PNG, JPG ou SVG (formats utilisables aussi pour l'icône de l'application installée)
  v_favicon := nullif(trim(coalesce(p_settings ->> 'favicon_url', '')), '');
  IF v_favicon IS NOT NULL AND (
    length(v_favicon) > 1000 OR v_favicon !~* '^(https://|/)[^\s"<>]+\.(png|jpe?g|svg)(\?[^\s"<>]*)?$'
  ) THEN
    RAISE EXCEPTION 'Favicon invalide : utilisez une image PNG, JPG ou SVG.';
  END IF;

  -- Image de partage social : PNG, JPG, WEBP ou GIF, adresse publique https
  v_og_image := nullif(trim(coalesce(p_settings ->> 'og_image_url', '')), '');
  IF v_og_image IS NOT NULL AND (
    length(v_og_image) > 1000 OR v_og_image !~* '^https://[^\s"<>]+\.(png|jpe?g|webp|gif)(\?[^\s"<>]*)?$'
  ) THEN
    RAISE EXCEPTION 'Image de partage invalide : utilisez une image PNG, JPG, WEBP ou GIF.';
  END IF;

  -- Identifiant Twitter/X : « @nom », « nom » ou lien du profil → « nom »
  v_handle := trim(coalesce(p_settings ->> 'twitter_handle', ''));
  v_handle := regexp_replace(v_handle, '^https?://(www\.)?(twitter|x)\.com/', '', 'i');
  v_handle := regexp_replace(v_handle, '[/?#].*$', '');
  v_handle := nullif(ltrim(v_handle, '@'), '');
  IF v_handle IS NOT NULL AND v_handle !~ '^[A-Za-z0-9_]{1,15}$' THEN
    RAISE EXCEPTION 'Identifiant Twitter/X invalide (15 caractères maximum : lettres, chiffres et _).';
  END IF;

  v_card := lower(trim(coalesce(p_settings ->> 'twitter_card', 'summary_large_image')));
  IF v_card NOT IN ('summary', 'summary_large_image') THEN
    RAISE EXCEPTION 'Type de Twitter Card non pris en charge : %', v_card;
  END IF;

  -- Google Search Console : code seul ou balise <meta ... content="CODE"> collée telle quelle
  v_google := trim(coalesce(p_settings ->> 'google_site_verification', ''));
  IF v_google ~* 'content\s*=\s*["'']' THEN
    v_google := substring(v_google FROM '(?i)content\s*=\s*["'']([^"'']*)["'']');
  END IF;
  v_google := nullif(trim(coalesce(v_google, '')), '');
  IF v_google IS NOT NULL AND v_google !~ '^[A-Za-z0-9_-]{10,120}$' THEN
    RAISE EXCEPTION 'Code de vérification Google invalide.';
  END IF;

  UPDATE public.restaurants
  SET seo_title = v_title,
      seo_description = v_description,
      seo_keywords = v_keywords,
      favicon_url = v_favicon,
      og_image_url = v_og_image,
      twitter_handle = v_handle,
      twitter_card = v_card,
      google_site_verification = v_google,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_restaurant_seo FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_restaurant_seo TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.10 : Paramètres → Livraison → Section Livraison de la page d'accueil.
-- Textes, image, boutons d'appel et contacts WhatsApp propres à chaque restaurant.
-- Réservé aux owners / admins du restaurant concerné.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_home_delivery(
  p_restaurant_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title TEXT;
  v_image TEXT;
  v_item JSONB;
  v_number TEXT;
  v_label TEXT;
  v_name TEXT;
  v_message TEXT;
  v_calls JSONB := '[]'::JSONB;
  v_whatsapps JSONB := '[]'::JSONB;
  v_links JSONB := '[]'::JSONB;
  v_result JSONB;
  v_row public.restaurants%ROWTYPE;
  v_key TEXT;
  v_limits CONSTANT JSONB := '{"badge": 60, "text": 400, "time_note": 40, "area_note": 40, "footnote": 120}'::JSONB;
  v_tr JSONB;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  v_title := regexp_replace(trim(coalesce(p_settings ->> 'title', '')), '\s+', ' ', 'g');
  IF v_title = '' THEN
    RAISE EXCEPTION 'Le titre de la section Livraison est obligatoire.';
  END IF;
  IF length(v_title) > 80 THEN
    RAISE EXCEPTION 'Le titre de la section Livraison est trop long (80 caractères maximum).';
  END IF;
  v_result := jsonb_build_object('title', v_title);

  -- Textes facultatifs (vide = non affiché)
  FOR v_key IN SELECT jsonb_object_keys(v_limits)
  LOOP
    v_label := trim(coalesce(p_settings ->> v_key, ''));
    IF v_key <> 'text' THEN
      v_label := regexp_replace(v_label, '\s+', ' ', 'g');
    END IF;
    IF length(v_label) > (v_limits ->> v_key)::INT THEN
      RAISE EXCEPTION 'Texte trop long dans la section Livraison (% caractères maximum).', v_limits ->> v_key;
    END IF;
    v_result := v_result || jsonb_build_object(v_key, v_label);
  END LOOP;

  -- Image (facultative) : adresse https ou chemin local, formats image courants
  v_image := nullif(trim(coalesce(p_settings ->> 'image_url', '')), '');
  IF v_image IS NOT NULL AND (
    length(v_image) > 1000 OR v_image !~* '^(https://|/)[^\s"<>]+\.(png|jpe?g|webp|gif|avif)(\?[^\s"<>]*)?$'
  ) THEN
    RAISE EXCEPTION 'Image de la section Livraison invalide : utilisez une image PNG, JPG, WEBP, GIF ou AVIF.';
  END IF;
  v_result := v_result || jsonb_build_object('image_url', v_image);

  -- Boutons d'appel : [{label, number}] (numéro au format international « +25377… »)
  IF p_settings ? 'calls' AND jsonb_typeof(p_settings -> 'calls') <> 'null' THEN
    IF jsonb_typeof(p_settings -> 'calls') <> 'array' OR jsonb_array_length(p_settings -> 'calls') > 6 THEN
      RAISE EXCEPTION 'Maximum 6 numéros d''appel.';
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_settings -> 'calls')
    LOOP
      IF jsonb_typeof(v_item) <> 'object' THEN RAISE EXCEPTION 'Format des numéros invalide.'; END IF;
      v_number := regexp_replace(coalesce(v_item ->> 'number', ''), '[\s().-]', '', 'g');
      v_label := regexp_replace(trim(coalesce(v_item ->> 'label', '')), '\s+', ' ', 'g');
      IF v_number !~ '^\+[0-9]{6,15}$' THEN
        RAISE EXCEPTION 'Numéro d''appel invalide : %', coalesce(v_item ->> 'number', '');
      END IF;
      IF length(v_label) > 40 THEN RAISE EXCEPTION 'Libellé de bouton trop long (40 caractères maximum).'; END IF;
      v_tr := public.clean_field_translations(v_item -> 'translations', '{"label": 40}'::JSONB);
      v_calls := v_calls || (jsonb_build_object('label', v_label, 'number', v_number)
        || CASE WHEN v_tr = '{}'::JSONB THEN v_tr ELSE jsonb_build_object('translations', v_tr) END);
    END LOOP;
  END IF;

  -- Contacts WhatsApp : [{label, name, number, message}]
  IF p_settings ? 'whatsapps' AND jsonb_typeof(p_settings -> 'whatsapps') <> 'null' THEN
    IF jsonb_typeof(p_settings -> 'whatsapps') <> 'array' OR jsonb_array_length(p_settings -> 'whatsapps') > 6 THEN
      RAISE EXCEPTION 'Maximum 6 contacts WhatsApp.';
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_settings -> 'whatsapps')
    LOOP
      IF jsonb_typeof(v_item) <> 'object' THEN RAISE EXCEPTION 'Format des contacts WhatsApp invalide.'; END IF;
      v_number := regexp_replace(coalesce(v_item ->> 'number', ''), '[\s().-]', '', 'g');
      v_label := regexp_replace(trim(coalesce(v_item ->> 'label', '')), '\s+', ' ', 'g');
      v_name := regexp_replace(trim(coalesce(v_item ->> 'name', '')), '\s+', ' ', 'g');
      v_message := trim(coalesce(v_item ->> 'message', ''));
      IF v_number !~ '^\+[0-9]{6,15}$' THEN
        RAISE EXCEPTION 'Numéro WhatsApp invalide : %', coalesce(v_item ->> 'number', '');
      END IF;
      IF length(v_label) > 40 OR length(v_name) > 40 THEN
        RAISE EXCEPTION 'Libellé de bouton trop long (40 caractères maximum).';
      END IF;
      IF length(v_message) > 300 THEN
        RAISE EXCEPTION 'Message WhatsApp trop long (300 caractères maximum).';
      END IF;
      v_tr := public.clean_field_translations(v_item -> 'translations', '{"label": 40, "name": 40, "message": 300}'::JSONB);
      v_whatsapps := v_whatsapps || (jsonb_build_object('label', v_label, 'name', v_name, 'number', v_number, 'message', v_message)
        || CASE WHEN v_tr = '{}'::JSONB THEN v_tr ELSE jsonb_build_object('translations', v_tr) END);
    END LOOP;
  END IF;

  -- Autres boutons (liens) : [{label, url}] — https://…, /page, #section ou mailto:
  IF p_settings ? 'links' AND jsonb_typeof(p_settings -> 'links') <> 'null' THEN
    IF jsonb_typeof(p_settings -> 'links') <> 'array' OR jsonb_array_length(p_settings -> 'links') > 4 THEN
      RAISE EXCEPTION 'Maximum 4 boutons de lien.';
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_settings -> 'links')
    LOOP
      IF jsonb_typeof(v_item) <> 'object' THEN RAISE EXCEPTION 'Format des boutons invalide.'; END IF;
      v_label := regexp_replace(trim(coalesce(v_item ->> 'label', '')), '\s+', ' ', 'g');
      v_number := trim(coalesce(v_item ->> 'url', ''));
      IF v_label = '' OR length(v_label) > 40 THEN
        RAISE EXCEPTION 'Chaque bouton doit avoir un texte (40 caractères maximum).';
      END IF;
      IF length(v_number) > 500 OR v_number !~ '^(https://[^\s"<>]+|/[^\s"<>]*|#[A-Za-z0-9_-]+|mailto:[^\s"<>]+)$' THEN
        RAISE EXCEPTION 'Lien de bouton invalide : %', v_number;
      END IF;
      v_tr := public.clean_field_translations(v_item -> 'translations', '{"label": 40}'::JSONB);
      v_links := v_links || (jsonb_build_object('label', v_label, 'url', v_number)
        || CASE WHEN v_tr = '{}'::JSONB THEN v_tr ELSE jsonb_build_object('translations', v_tr) END);
    END LOOP;
  END IF;

  v_result := v_result || jsonb_build_object('calls', v_calls, 'whatsapps', v_whatsapps, 'links', v_links);

  -- V5.15 : traductions des textes (clé absente = traductions actuelles conservées)
  IF p_settings ? 'translations' THEN
    v_tr := public.clean_field_translations(p_settings -> 'translations', v_limits || '{"title": 80}'::JSONB);
  ELSE
    SELECT coalesce(home_delivery -> 'translations', '{}'::JSONB) INTO v_tr
    FROM public.restaurants WHERE id = p_restaurant_id;
  END IF;
  v_result := v_result || jsonb_build_object('translations', coalesce(v_tr, '{}'::JSONB));

  UPDATE public.restaurants
  SET home_delivery = v_result,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_home_delivery FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_home_delivery TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.15 : Paramètres → Apparence → premier thème « Modern » : Hero, menu, en-tête et pied de page.
-- restaurants.home_content = {
--   texts: {"<champ>": "texte"}      champ absent = texte d'origine ; texte vide = élément masqué
--   translations: {"en": {"<champ>": "texte"}},
--   hero_image_url, hero_buttons: [{label, url, translations}] (NULL = bouton d'origine), terms_url }
-- Les champs autorisés et leurs longueurs sont les mêmes que dans lib/homeContent.ts.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_home_content(
  p_restaurant_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limits CONSTANT JSONB := '{
    "hero_tagline": 80, "hero_title": 80, "hero_title_highlight": 80, "hero_description": 300,
    "hero_info1_label": 40, "hero_info1_value": 40, "hero_info2_label": 40, "hero_info2_value": 40,
    "hero_info3_label": 40, "hero_info3_value": 40,
    "hero_badge1_label": 30, "hero_badge1_title": 40, "hero_badge1_text": 60,
    "hero_badge2_rating": 20, "hero_badge2_reviews": 40, "hero_badge2_title": 60, "hero_badge2_text": 60,
    "hero_badge3_text": 60,
    "nav_home": 30, "nav_menu": 30, "nav_delivery": 30,
    "menu_title": 80, "menu_subtitle": 200, "menu_search": 80, "menu_all": 30,
    "footer_tagline": 80, "footer_hours_title": 40, "footer_cart_title": 40, "footer_cart_ready": 120,
    "footer_cart_empty": 160, "footer_no_products": 120, "footer_discover": 60, "footer_checkout": 40,
    "footer_terms": 60, "footer_rights": 80
  }'::JSONB;
  v_url_format CONSTANT TEXT := '^(https://[^\s"<>]+|/[^\s"<>]*|#[A-Za-z0-9_-]+|mailto:[^\s"<>]+)$';
  v_texts JSONB := '{}'::JSONB;
  v_buttons JSONB := NULL;
  v_key TEXT;
  v_value JSONB;
  v_text TEXT;
  v_url TEXT;
  v_image TEXT;
  v_terms TEXT;
  v_item JSONB;
  v_tr JSONB;
  v_row public.restaurants%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;
  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  -- Textes
  IF jsonb_typeof(coalesce(p_settings -> 'texts', '{}'::JSONB)) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;
  FOR v_key, v_value IN SELECT key, value FROM jsonb_each(coalesce(p_settings -> 'texts', '{}'::JSONB))
  LOOP
    IF NOT (v_limits ? v_key) OR jsonb_typeof(v_value) <> 'string' THEN
      RAISE EXCEPTION 'Texte inconnu ou invalide : %', v_key;
    END IF;
    v_text := btrim(v_value #>> '{}', E' \n\r\t');
    IF length(v_text) > (v_limits ->> v_key)::INTEGER THEN
      RAISE EXCEPTION 'Texte trop long (% caractères maximum).', v_limits ->> v_key;
    END IF;
    v_texts := v_texts || jsonb_build_object(v_key, v_text);
  END LOOP;

  -- Image principale du Hero
  v_image := nullif(trim(coalesce(p_settings ->> 'hero_image_url', '')), '');
  IF v_image IS NOT NULL AND (
    length(v_image) > 1000 OR v_image !~* '^(https://|/)[^\s"<>]+\.(png|jpe?g|webp|gif|avif)(\?[^\s"<>]*)?$'
  ) THEN
    RAISE EXCEPTION 'Image du Hero invalide : utilisez une image PNG, JPG, WEBP, GIF ou AVIF.';
  END IF;

  -- Boutons du Hero (3 maximum ; NULL = bouton d'origine ; [] = aucun bouton)
  IF jsonb_typeof(coalesce(p_settings -> 'hero_buttons', 'null'::JSONB)) <> 'null' THEN
    IF jsonb_typeof(p_settings -> 'hero_buttons') <> 'array' OR jsonb_array_length(p_settings -> 'hero_buttons') > 3 THEN
      RAISE EXCEPTION 'Maximum 3 boutons dans le Hero.';
    END IF;
    v_buttons := '[]'::JSONB;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_settings -> 'hero_buttons')
    LOOP
      IF jsonb_typeof(v_item) <> 'object' THEN RAISE EXCEPTION 'Format des boutons invalide.'; END IF;
      v_text := regexp_replace(trim(coalesce(v_item ->> 'label', '')), '\s+', ' ', 'g');
      v_url := trim(coalesce(v_item ->> 'url', ''));
      IF v_text = '' OR length(v_text) > 40 THEN
        RAISE EXCEPTION 'Chaque bouton doit avoir un texte (40 caractères maximum).';
      END IF;
      IF length(v_url) > 500 OR v_url !~ v_url_format THEN
        RAISE EXCEPTION 'Lien de bouton invalide : %', v_url;
      END IF;
      v_tr := public.clean_field_translations(v_item -> 'translations', '{"label": 40}'::JSONB);
      v_buttons := v_buttons || (jsonb_build_object('label', v_text, 'url', v_url)
        || CASE WHEN v_tr = '{}'::JSONB THEN v_tr ELSE jsonb_build_object('translations', v_tr) END);
    END LOOP;
  END IF;

  -- Lien « Conditions d'utilisation » du pied de page (facultatif)
  v_terms := nullif(trim(coalesce(p_settings ->> 'terms_url', '')), '');
  IF v_terms IS NOT NULL AND (length(v_terms) > 500 OR v_terms !~ v_url_format) THEN
    RAISE EXCEPTION 'Lien des conditions d''utilisation invalide.';
  END IF;

  UPDATE public.restaurants
  SET home_content = jsonb_build_object(
        'texts', v_texts,
        'translations', public.clean_field_translations(p_settings -> 'translations', v_limits),
        'hero_image_url', v_image,
        'hero_buttons', v_buttons,
        'terms_url', v_terms
      ),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;
  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_home_content(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_home_content(UUID, JSONB) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.15 : Paramètres → Entreprise → Horaires d'ouverture → horaires par branche.
-- p_branches = [{slug, hours}] : seules les branches envoyées sont modifiées. hours = 7 jours, ou null
-- pour retirer les horaires (branche non configurée). Les horaires généraux ne sont jamais touchés.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_branch_hours(
  p_restaurant_id UUID,
  p_enabled BOOLEAN,
  p_branches JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_raw JSONB;
  v_day JSONB;
  v_hours JSONB;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;
  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'Valeur d''activation invalide.';
  END IF;
  IF jsonb_typeof(coalesce(p_branches, '[]'::JSONB)) <> 'array' THEN
    RAISE EXCEPTION 'Horaires des branches invalides.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(coalesce(p_branches, '[]'::JSONB))
  LOOP
    IF jsonb_typeof(v_item) <> 'object' OR NOT (v_item ? 'hours') THEN
      RAISE EXCEPTION 'Horaires des branches invalides.';
    END IF;
    v_raw := v_item -> 'hours';
    IF jsonb_typeof(v_raw) = 'null' THEN
      v_hours := NULL;
    ELSE
      IF jsonb_typeof(v_raw) <> 'array' OR jsonb_array_length(v_raw) <> 7 THEN
        RAISE EXCEPTION 'Horaires d''ouverture invalides (7 jours attendus).';
      END IF;
      v_hours := '[]'::JSONB;
      FOR v_day IN SELECT * FROM jsonb_array_elements(v_raw)
      LOOP
        IF jsonb_typeof(v_day) <> 'object'
           OR public.hhmm_to_minutes(coalesce(v_day ->> 'open', '')) IS NULL
           OR public.hhmm_to_minutes(coalesce(v_day ->> 'close', '')) IS NULL THEN
          RAISE EXCEPTION 'Horaire invalide (format attendu : HH:MM).';
        END IF;
        v_hours := v_hours || jsonb_build_array(jsonb_build_object(
          'closed', coalesce((v_day ->> 'closed')::BOOLEAN, false),
          'open', v_day ->> 'open',
          'close', v_day ->> 'close'
        ));
      END LOOP;
    END IF;

    UPDATE public.branches
    SET opening_hours = v_hours
    WHERE restaurant_id = p_restaurant_id
      AND slug = lower(trim(coalesce(v_item ->> 'slug', '')));
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
    END IF;
  END LOOP;

  UPDATE public.restaurants
  SET branch_hours_enabled = p_enabled,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  RETURN jsonb_build_object('success', true, 'enabled', p_enabled);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_save_branch_hours(UUID, BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_branch_hours(UUID, BOOLEAN, JSONB) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- V5.11 : Administration → Paiements. Méthodes de paiement PAR BRANCHE.
-- Lecture publique des méthodes actives (affichées au client pour SA branche uniquement) ;
-- écriture réservée aux owners / admins du restaurant, via les RPC ci-dessous.
-- ------------------------------------------------------------------------------
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public payment_methods read" ON public.payment_methods;
CREATE POLICY "Public payment_methods read" ON public.payment_methods
  FOR SELECT USING (
    (is_active = true AND EXISTS (
      SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.is_active = true
    ))
    OR public.is_restaurant_member(restaurant_id)
  );

DROP POLICY IF EXISTS "Admins manage payment_methods" ON public.payment_methods;
CREATE POLICY "Admins manage payment_methods" ON public.payment_methods
  FOR ALL USING (public.is_restaurant_admin(restaurant_id))
  WITH CHECK (public.is_restaurant_admin(restaurant_id));

CREATE OR REPLACE FUNCTION public.admin_save_payment_method(
  p_restaurant_id UUID,
  p_method_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_branch TEXT;
  v_type TEXT;
  v_name TEXT;
  v_code TEXT;
  v_qr TEXT;
  v_logo TEXT;
  v_instructions TEXT;
  v_active BOOLEAN;
  v_existing UUID;
  v_count INTEGER;
  v_row public.payment_methods%ROWTYPE;
  v_image_rule CONSTANT TEXT := '^(https://|/)[^\s"<>]+\.(png|jpe?g|webp|gif|avif|svg)(\?[^\s"<>]*)?$';
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'Paramètres invalides.';
  END IF;

  -- Modification : la méthode doit appartenir à ce restaurant
  IF p_method_id IS NOT NULL THEN
    SELECT restaurant_id INTO v_existing FROM public.payment_methods WHERE id = p_method_id;
    IF v_existing IS NOT NULL AND v_existing <> p_restaurant_id THEN
      RAISE EXCEPTION 'Accès refusé : cette méthode appartient à un autre restaurant.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Branche (obligatoire, du même restaurant)
  v_branch := lower(trim(coalesce(p_settings ->> 'branch_slug', '')));
  IF v_branch = '' THEN
    RAISE EXCEPTION 'Choisissez la branche de cette méthode de paiement.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_branch) THEN
    RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
  END IF;

  v_type := lower(trim(coalesce(p_settings ->> 'method_type', 'other')));
  IF v_type NOT IN ('cash_on_delivery', 'cinetpay', 'paytech', 'stripe', 'wave', 'money_fusion', 'other') THEN
    RAISE EXCEPTION 'Type de méthode de paiement non pris en charge.';
  END IF;

  v_name := regexp_replace(trim(coalesce(p_settings ->> 'name', '')), '\s+', ' ', 'g');
  IF v_name = '' THEN
    RAISE EXCEPTION 'Le nom de la méthode est obligatoire.';
  END IF;
  IF length(v_name) > 60 THEN
    RAISE EXCEPTION 'Le nom de la méthode est trop long (60 caractères maximum).';
  END IF;

  -- Code marchand : lettres, chiffres et * # + - . / _ espace (40 caractères maximum)
  v_code := nullif(regexp_replace(trim(coalesce(p_settings ->> 'merchant_code', '')), '\s+', ' ', 'g'), '');
  IF v_code IS NOT NULL AND (length(v_code) > 40 OR v_code !~ '^[A-Za-z0-9*#+._/-]([A-Za-z0-9 *#+._/-]*[A-Za-z0-9*#+._/-])?$') THEN
    RAISE EXCEPTION 'Code marchand invalide : utilisez uniquement des lettres, des chiffres et * # + - . / _ (40 caractères maximum).';
  END IF;

  v_qr := nullif(trim(coalesce(p_settings ->> 'qr_code_url', '')), '');
  IF v_qr IS NOT NULL AND (length(v_qr) > 1000 OR v_qr !~* v_image_rule) THEN
    RAISE EXCEPTION 'Image du QR code invalide.';
  END IF;

  v_logo := nullif(trim(coalesce(p_settings ->> 'logo_url', '')), '');
  IF v_logo IS NOT NULL AND (length(v_logo) > 1000 OR v_logo !~* v_image_rule) THEN
    RAISE EXCEPTION 'Image du logo invalide.';
  END IF;

  v_instructions := nullif(trim(coalesce(p_settings ->> 'instructions', '')), '');
  IF v_instructions IS NOT NULL AND length(v_instructions) > 500 THEN
    RAISE EXCEPTION 'La consigne est trop longue (500 caractères maximum).';
  END IF;

  -- Paiement électronique : le client doit pouvoir payer (code marchand ou QR code)
  IF v_type <> 'cash_on_delivery' AND v_code IS NULL AND v_qr IS NULL THEN
    RAISE EXCEPTION 'Indiquez le code marchand ou le QR code de paiement.';
  END IF;

  v_active := coalesce((p_settings ->> 'is_active')::BOOLEAN, true);

  SELECT count(*) INTO v_count FROM public.payment_methods
  WHERE restaurant_id = p_restaurant_id AND branch_slug = v_branch AND id IS DISTINCT FROM p_method_id;
  IF v_count >= 20 THEN
    RAISE EXCEPTION 'Maximum 20 méthodes de paiement par branche.';
  END IF;

  INSERT INTO public.payment_methods (
    id, restaurant_id, branch_slug, method_type, name, merchant_code, qr_code_url, logo_url,
    instructions, is_active, sort_order, updated_at
  ) VALUES (
    coalesce(p_method_id, gen_random_uuid()), p_restaurant_id, v_branch, v_type, v_name, v_code, v_qr, v_logo,
    v_instructions, v_active, v_count, timezone('utc'::text, now())
  )
  ON CONFLICT (id) DO UPDATE SET
    branch_slug = EXCLUDED.branch_slug,
    method_type = EXCLUDED.method_type,
    name = EXCLUDED.name,
    merchant_code = EXCLUDED.merchant_code,
    qr_code_url = EXCLUDED.qr_code_url,
    logo_url = EXCLUDED.logo_url,
    instructions = EXCLUDED.instructions,
    is_active = EXCLUDED.is_active,
    updated_at = EXCLUDED.updated_at
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_save_payment_method FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_payment_method TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_payment_method(p_method_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant UUID;
BEGIN
  SELECT restaurant_id INTO v_restaurant FROM public.payment_methods WHERE id = p_method_id;
  IF v_restaurant IS NULL THEN
    RAISE EXCEPTION 'Méthode de paiement introuvable.';
  END IF;
  IF NOT public.is_restaurant_admin(v_restaurant) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.payment_methods WHERE id = p_method_id;
  RETURN jsonb_build_object('success', true, 'id', p_method_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_payment_method FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_payment_method TO authenticated, service_role;

-- ==============================================================================
-- 20 ter. V5.12 : OPTIONS DE SERVICE PAR BRANCHE (Paramètres → Entreprise → Options de service)
-- Livraison / Sur place / À emporter, réglés indépendamment pour chaque branche d'UN restaurant.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.admin_set_branch_services(
  p_restaurant_id UUID,
  p_branch_slug TEXT,
  p_delivery BOOLEAN,
  p_dine_in BOOLEAN,
  p_takeaway BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.branches%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent modifier les options de service.' USING ERRCODE = '42501';
  END IF;
  IF p_delivery IS NULL OR p_dine_in IS NULL OR p_takeaway IS NULL THEN
    RAISE EXCEPTION 'Valeur d''activation invalide.';
  END IF;

  UPDATE public.branches
  SET delivery_enabled = p_delivery,
      service_dine_in = p_dine_in,
      service_takeaway = p_takeaway
  WHERE restaurant_id = p_restaurant_id AND slug = lower(trim(coalesce(p_branch_slug, '')))
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
  END IF;
  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_branch_services(UUID, TEXT, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_branch_services(UUID, TEXT, BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated, service_role;

-- ==============================================================================
-- 20 ter bis. V5.17 : GESTION DES BRANCHES (Paramètres → Entreprise → Contact, emplacement et branches)
-- public.branches est la source unique : fiches produits, panier, WhatsApp, horaires, zones, options de
-- service, paiements, personnel et alertes lisent tous cette table. Le slug est l'identifiant stable
-- d'une branche : il ne change jamais quand elle est renommée.
-- ==============================================================================

-- Suppression d'une branche : retrait de toutes ses données liées. Les commandes ne sont JAMAIS touchées
-- (elles gardent branch_slug et branch_name) ; ses moyens de paiement partent par clé étrangère.
-- Un produit ou un membre Staff qui n'avait que cette branche se retrouve sans aucune branche ({}),
-- jamais avec toutes (NULL).
CREATE OR REPLACE FUNCTION public.cleanup_deleted_branch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Suppression du restaurant entier : tout part déjà en cascade
  IF NOT EXISTS (SELECT 1 FROM public.restaurants WHERE id = OLD.restaurant_id) THEN
    RETURN NULL;
  END IF;

  UPDATE public.products
  SET branch_slugs = array_remove(branch_slugs, OLD.slug),
      availability_schedule = CASE
        WHEN jsonb_typeof(availability_schedule -> 'branches') = 'object'
          THEN availability_schedule #- ARRAY['branches', OLD.slug]
        ELSE availability_schedule
      END,
      updated_at = timezone('utc'::text, now())
  WHERE restaurant_id = OLD.restaurant_id
    AND (OLD.slug = ANY(branch_slugs) OR (availability_schedule -> 'branches') ? OLD.slug);

  UPDATE public.restaurant_staff
  SET branch_slugs = array_remove(branch_slugs, OLD.slug)
  WHERE restaurant_id = OLD.restaurant_id AND OLD.slug = ANY(branch_slugs);

  DELETE FROM public.delivery_zones
  WHERE restaurant_id = OLD.restaurant_id AND branch_slug = OLD.slug;

  -- Prévient les pages ouvertes (le temps réel ne transmet pas les suppressions filtrées par restaurant)
  UPDATE public.restaurants
  SET updated_at = timezone('utc'::text, now())
  WHERE id = OLD.restaurant_id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_deleted_branch() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_branches_cleanup ON public.branches;
CREATE TRIGGER trg_branches_cleanup
  AFTER DELETE ON public.branches
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_branch();

-- Création (p_branch_slug NULL) ou modification d'une branche. Seuls le nom et le numéro WhatsApp changent.
CREATE OR REPLACE FUNCTION public.admin_save_branch(
  p_restaurant_id UUID,
  p_branch_slug TEXT,
  p_name TEXT,
  p_whatsapp_phone TEXT,
  p_display_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone TEXT := regexp_replace(coalesce(p_whatsapp_phone, ''), '\D', '', 'g');
  v_display TEXT := trim(coalesce(p_display_phone, ''));
  v_slug TEXT := lower(trim(coalesce(p_branch_slug, '')));
  v_base TEXT;
  v_n INTEGER := 1;
  v_branch_hours BOOLEAN;
  v_general_hours JSONB;
  v_row public.branches%ROWTYPE;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent gérer les branches.' USING ERRCODE = '42501';
  END IF;

  IF v_name = '' THEN
    RAISE EXCEPTION 'Le nom de la branche est obligatoire.';
  END IF;
  IF char_length(v_name) > 60 OR v_name ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'Nom de branche invalide (60 caractères maximum).';
  END IF;
  IF coalesce(trim(p_whatsapp_phone), '') = '' THEN
    RAISE EXCEPTION 'Le numéro WhatsApp est obligatoire.';
  END IF;
  -- Numéro international complet : indicatif du pays + numéro (8 à 15 chiffres, norme E.164)
  IF p_whatsapp_phone ~ '[^0-9 ().+-]' OR v_phone !~ '^[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'Numéro WhatsApp invalide : indiquez l''indicatif du pays puis le numéro.';
  END IF;
  IF v_display = '' OR char_length(v_display) > 30 OR regexp_replace(v_display, '\D', '', 'g') <> v_phone THEN
    v_display := '+' || v_phone;
  END IF;

  -- Une seule modification de branches à la fois pour ce restaurant (noms et identifiants uniques)
  SELECT branch_hours_enabled, opening_hours INTO v_branch_hours, v_general_hours
  FROM public.restaurants WHERE id = p_restaurant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Restaurant introuvable.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.branches
    WHERE restaurant_id = p_restaurant_id AND slug <> v_slug
      AND lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = lower(v_name)
  ) THEN
    RAISE EXCEPTION 'Une branche porte déjà le nom « % ».', v_name;
  END IF;

  IF v_slug <> '' THEN
    UPDATE public.branches
    SET name = v_name, whatsapp_phone = v_phone, display_phone = v_display
    WHERE restaurant_id = p_restaurant_id AND slug = v_slug
    RETURNING * INTO v_row;
    IF v_row.id IS NULL THEN
      RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
    END IF;
    RETURN to_jsonb(v_row);
  END IF;

  -- Identifiant stable tiré du nom, jamais celui d'une branche existante ni d'une ancienne branche
  -- présente dans l'historique des commandes.
  v_base := trim(BOTH '_' FROM left(regexp_replace(
    translate(lower(v_name), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'),
    '[^a-z0-9]+', '_', 'g'), 40));
  IF v_base = '' THEN
    v_base := 'branche';
  END IF;
  v_slug := v_base;
  WHILE EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_slug)
     OR EXISTS (SELECT 1 FROM public.orders WHERE restaurant_id = p_restaurant_id AND branch_slug = v_slug) LOOP
    v_n := v_n + 1;
    v_slug := v_base || '_' || v_n;
  END LOOP;

  -- Horaires par branche actifs : la nouvelle branche reprend les horaires généraux (sinon elle
  -- resterait fermée tant que ses horaires ne sont pas configurés).
  INSERT INTO public.branches (restaurant_id, slug, name, whatsapp_phone, display_phone, opening_hours)
  VALUES (p_restaurant_id, v_slug, v_name, v_phone, v_display, CASE WHEN v_branch_hours THEN v_general_hours END)
  RETURNING * INTO v_row;
  RETURN to_jsonb(v_row);
END;
$$;

-- Ce que la suppression d'une branche va modifier (affiché dans la fenêtre de confirmation)
CREATE OR REPLACE FUNCTION public.admin_branch_usage(p_restaurant_id UUID, p_branch_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slug TEXT := lower(trim(coalesce(p_branch_slug, '')));
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent gérer les branches.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_slug) THEN
    RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
  END IF;
  RETURN jsonb_build_object(
    'zones', (SELECT count(*) FROM public.delivery_zones WHERE restaurant_id = p_restaurant_id AND branch_slug = v_slug AND is_active),
    'payments', (SELECT count(*) FROM public.payment_methods WHERE restaurant_id = p_restaurant_id AND branch_slug = v_slug),
    'products_only', (SELECT count(*) FROM public.products WHERE restaurant_id = p_restaurant_id AND branch_slugs = ARRAY[v_slug]),
    'staff_only', (SELECT count(*) FROM public.restaurant_staff WHERE restaurant_id = p_restaurant_id AND role = 'staff' AND branch_slugs = ARRAY[v_slug]),
    'orders', (SELECT count(*) FROM public.orders WHERE restaurant_id = p_restaurant_id AND branch_slug = v_slug),
    'open_orders', (SELECT count(*) FROM public.orders WHERE restaurant_id = p_restaurant_id AND branch_slug = v_slug
                      AND status NOT IN ('livree', 'annulee'))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_branch(p_restaurant_id UUID, p_branch_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slug TEXT := lower(trim(coalesce(p_branch_slug, '')));
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent gérer les branches.' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.restaurants WHERE id = p_restaurant_id FOR UPDATE;

  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_slug) THEN
    RAISE EXCEPTION 'Branche inconnue pour ce restaurant.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug <> v_slug) THEN
    RAISE EXCEPTION 'Impossible de supprimer la dernière branche : le site ne pourrait plus recevoir de commandes. Ajoutez d''abord une autre branche.';
  END IF;

  DELETE FROM public.branches WHERE restaurant_id = p_restaurant_id AND slug = v_slug;
  RETURN jsonb_build_object('success', true, 'slug', v_slug);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_save_branch(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_branch_usage(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_branch(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_branch(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_branch_usage(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_branch(UUID, TEXT) TO authenticated, service_role;

-- ==============================================================================
-- 20 quater. V5.12 : PAGE PERSONNEL (comptes Admin et Staff d'un restaurant)
-- - Réservé aux owners / admins du restaurant concerné (jamais un autre restaurant).
-- - Les comptes sont de vrais comptes Supabase Auth (mot de passe haché en bcrypt, jamais en clair),
--   confirmés d'office : la personne peut se connecter immédiatement avec ses identifiants.
-- - Les comptes owner ne sont ni listés, ni créés, ni supprimés ici (gestion via l'éditeur SQL).
-- - Un admin ne supprime que les comptes qu'il a créés ; un owner peut supprimer tout compte
--   Admin / Staff de son restaurant ; personne ne supprime son propre compte.
-- ==============================================================================
-- V5.17 : liste de branches d'un membre Staff. NULL = toutes ; sinon au moins une branche de CE restaurant.
CREATE OR REPLACE FUNCTION public.clean_staff_branches(p_restaurant_id UUID, p_branch_slugs TEXT[])
RETURNS TEXT[]
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_slugs TEXT[];
BEGIN
  IF p_branch_slugs IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT array_agg(DISTINCT lower(trim(s)) ORDER BY lower(trim(s))) INTO v_slugs
  FROM unnest(p_branch_slugs) AS s
  WHERE coalesce(trim(s), '') <> '';
  IF v_slugs IS NULL THEN
    RAISE EXCEPTION 'Sélectionnez au moins une branche pour ce membre Staff.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(v_slugs) AS s
    WHERE NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.restaurant_id = p_restaurant_id AND b.slug = s)
  ) THEN
    RAISE EXCEPTION 'Une des branches choisies n''existe pas dans ce restaurant.';
  END IF;
  RETURN v_slugs;
END;
$$;

REVOKE ALL ON FUNCTION public.clean_staff_branches(UUID, TEXT[]) FROM PUBLIC, anon, authenticated;

-- V5.17 : colonne branch_slugs ajoutée au résultat (le type de retour change : suppression puis création)
DROP FUNCTION IF EXISTS public.admin_list_staff(UUID);
CREATE OR REPLACE FUNCTION public.admin_list_staff(p_restaurant_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  email TEXT,
  role TEXT,
  created_by UUID,
  created_by_name TEXT,
  created_at TIMESTAMPTZ,
  can_delete BOOLEAN,
  is_self BOOLEAN,
  branch_slugs TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_uid UUID := auth.uid();
  v_is_owner BOOLEAN;
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent gérer le personnel.' USING ERRCODE = '42501';
  END IF;
  v_is_owner := public.is_restaurant_owner(p_restaurant_id);

  RETURN QUERY
  SELECT
    s.user_id,
    coalesce(nullif(s.display_name, ''), nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1))::TEXT,
    u.email::TEXT,
    s.role::TEXT,
    s.created_by,
    CASE
      WHEN s.created_by IS NULL THEN NULL
      WHEN cs.role = 'owner' THEN 'Propriétaire'
      ELSE coalesce(nullif(cs.display_name, ''), cu.email)::TEXT
    END,
    s.created_at,
    (s.user_id IS DISTINCT FROM v_uid AND (v_is_owner OR s.created_by = v_uid)),
    (s.user_id = v_uid),
    CASE WHEN s.role = 'staff' THEN s.branch_slugs END
  FROM public.restaurant_staff s
  JOIN auth.users u ON u.id = s.user_id
  LEFT JOIN public.restaurant_staff cs ON cs.restaurant_id = s.restaurant_id AND cs.user_id = s.created_by
  LEFT JOIN auth.users cu ON cu.id = s.created_by
  WHERE s.restaurant_id = p_restaurant_id
    AND s.role IN ('admin', 'staff')
  ORDER BY CASE s.role WHEN 'admin' THEN 0 ELSE 1 END, s.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_staff(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_staff(UUID) TO authenticated, service_role;

-- V5.17 : p_branch_slugs = branches d'un membre Staff (NULL = toutes ; ignoré pour un Admin)
DROP FUNCTION IF EXISTS public.admin_create_staff_account(UUID, TEXT, TEXT, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.admin_create_staff_account(
  p_restaurant_id UUID,
  p_name TEXT,
  p_email TEXT,
  p_password TEXT,
  p_role TEXT,
  p_branch_slugs TEXT[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_name TEXT := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_email TEXT := lower(trim(coalesce(p_email, '')));
  v_role TEXT := lower(trim(coalesce(p_role, '')));
  v_branches TEXT[] := NULL;
  v_user_id UUID := gen_random_uuid();
BEGIN
  IF v_caller IS NULL OR NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent créer des comptes.' USING ERRCODE = '42501';
  END IF;

  IF v_role NOT IN ('admin', 'staff') THEN
    RAISE EXCEPTION 'Rôle invalide : choisissez Admin ou Staff.';
  END IF;
  IF v_role = 'staff' THEN
    v_branches := public.clean_staff_branches(p_restaurant_id, p_branch_slugs);
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'Le nom est obligatoire.';
  END IF;
  IF char_length(v_name) > 80 OR v_name ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'Nom invalide (80 caractères maximum).';
  END IF;
  IF v_email = '' THEN
    RAISE EXCEPTION 'L''adresse e-mail est obligatoire.';
  END IF;
  IF char_length(v_email) > 254 OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@.]{2,}$' THEN
    RAISE EXCEPTION 'Adresse e-mail invalide (format attendu : nom@exemple.com).';
  END IF;
  IF p_password IS NULL OR char_length(p_password) < 8 THEN
    RAISE EXCEPTION 'Le mot de passe doit contenir au moins 8 caractères.';
  END IF;
  IF octet_length(p_password) > 72 THEN
    RAISE EXCEPTION 'Le mot de passe est trop long (72 caractères maximum).';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'Un compte existe déjà avec cette adresse e-mail.';
  END IF;

  BEGIN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated', v_email,
      crypt(p_password, gen_salt('bf', 10)), now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object('full_name', v_name), now(), now(),
      '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_user_id, v_user_id::TEXT,
      jsonb_build_object('sub', v_user_id::TEXT, 'email', v_email, 'email_verified', true, 'phone_verified', false),
      'email', now(), now(), now()
    );
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'Un compte existe déjà avec cette adresse e-mail.';
  END;

  INSERT INTO public.restaurant_staff (restaurant_id, user_id, role, display_name, created_by, branch_slugs)
  VALUES (p_restaurant_id, v_user_id, v_role, v_name, v_caller, v_branches);

  RETURN jsonb_build_object('success', true, 'user_id', v_user_id, 'email', v_email, 'role', v_role, 'display_name', v_name);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_staff_account(UUID, TEXT, TEXT, TEXT, TEXT, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_staff_account(UUID, TEXT, TEXT, TEXT, TEXT, TEXT[]) TO authenticated, service_role;

-- V5.17 : modifier les branches d'un membre Staff existant (owner / admin du restaurant)
CREATE OR REPLACE FUNCTION public.admin_set_staff_branches(
  p_restaurant_id UUID,
  p_user_id UUID,
  p_branch_slugs TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_branches TEXT[];
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent gérer le personnel.' USING ERRCODE = '42501';
  END IF;
  SELECT role INTO v_role FROM public.restaurant_staff
  WHERE restaurant_id = p_restaurant_id AND user_id = p_user_id
  FOR UPDATE;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Membre introuvable dans ce restaurant.';
  END IF;
  IF v_role <> 'staff' THEN
    RAISE EXCEPTION 'Les administrateurs ont toujours accès à toutes les branches.';
  END IF;

  v_branches := public.clean_staff_branches(p_restaurant_id, p_branch_slugs);
  UPDATE public.restaurant_staff SET branch_slugs = v_branches
  WHERE restaurant_id = p_restaurant_id AND user_id = p_user_id;
  RETURN jsonb_build_object('success', true, 'branch_slugs', to_jsonb(v_branches));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_staff_branches(UUID, UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_staff_branches(UUID, UUID, TEXT[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_staff_account(p_restaurant_id UUID, p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_row public.restaurant_staff%ROWTYPE;
  v_account_deleted BOOLEAN := false;
BEGIN
  IF v_caller IS NULL OR NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : seuls les administrateurs du restaurant peuvent supprimer des comptes.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.restaurant_staff
  WHERE restaurant_id = p_restaurant_id AND user_id = p_user_id
  FOR UPDATE;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Membre introuvable dans ce restaurant.';
  END IF;
  IF v_row.role = 'owner' THEN
    RAISE EXCEPTION 'Le compte propriétaire est protégé : il ne peut pas être supprimé depuis cette page.';
  END IF;
  IF v_row.user_id = v_caller THEN
    RAISE EXCEPTION 'Vous ne pouvez pas supprimer votre propre compte.';
  END IF;
  IF NOT public.is_restaurant_owner(p_restaurant_id) AND v_row.created_by IS DISTINCT FROM v_caller THEN
    RAISE EXCEPTION 'Suppression refusée : vous ne pouvez supprimer que les comptes que vous avez créés.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.restaurant_staff WHERE id = v_row.id;

  -- Le compte de connexion est supprimé s'il n'appartient à aucun autre restaurant
  -- (sinon seul l'accès à CE restaurant est retiré).
  IF NOT EXISTS (SELECT 1 FROM public.restaurant_staff WHERE user_id = p_user_id) THEN
    BEGIN
      DELETE FROM auth.users WHERE id = p_user_id;
      v_account_deleted := true;
    EXCEPTION WHEN foreign_key_violation THEN
      -- Compte référencé ailleurs : il est conservé mais n'a plus aucun accès à ce restaurant.
      v_account_deleted := false;
    END;
  END IF;

  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'account_deleted', v_account_deleted);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_staff_account(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_staff_account(UUID, UUID) TO authenticated, service_role;

-- ==============================================================================
-- 20 quinquies. V5.14 : ALERTES DE NOUVELLES COMMANDES (sonnerie + notifications du téléphone)
--   * orders.received_at / received_by : « réception confirmée » par le personnel (bouton de la page
--     Commandes). Distinct du statut de traitement (en attente, confirmée, …).
--   * restaurants.order_alert_enabled / order_alert_sound : Paramètres → Entreprise → Alertes.
--   * Notifications push : abonnements des appareils du personnel (push_subscriptions), file d'envoi
--     (push_queue) et configuration privée (push_config : adresse d'envoi + clés VAPID). Aucune de ces
--     tables n'est lisible depuis le site : tout passe par les fonctions ci-dessous.
-- ==============================================================================

-- Réception des commandes. À la création de la colonne, l'historique est marqué « reçu » (aucune
-- sonnerie pour les anciennes commandes) ; ensuite, plus jamais modifié par ce script.
DO $orders_received$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'received_at'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN received_at TIMESTAMPTZ;
    UPDATE public.orders SET received_at = created_at WHERE received_at IS NULL;
  END IF;
END $orders_received$;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS received_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_unreceived ON public.orders (restaurant_id) WHERE received_at IS NULL;

-- Réglages de l'alerte (Paramètres → Entreprise, tout en bas)
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS order_alert_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS order_alert_sound TEXT NOT NULL DEFAULT 'sonnerie';
DO $order_alert_sound$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'restaurants_order_alert_sound_check') THEN
    ALTER TABLE public.restaurants ADD CONSTRAINT restaurants_order_alert_sound_check
      CHECK (order_alert_sound IN ('sonnerie', 'alarme', 'carillon'));
  END IF;
END $order_alert_sound$;

-- pg_net : envoi de la requête « nouvelle commande » vers le site (route /api/order-push), après la
-- validation de la commande. Sans pg_net, la sonnerie dans l'administration fonctionne quand même.
DO $pg_net$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Extension pg_net indisponible : les notifications push ne seront pas envoyées (%).', SQLERRM;
END $pg_net$;

-- Configuration privée (une seule ligne). Renseignée une fois depuis l'éditeur SQL de Supabase :
--   UPDATE public.push_config SET webhook_url = 'https://<site>/api/order-push',
--     vapid_public_key = '…', vapid_private_key = '…', vapid_subject = 'mailto:…' WHERE id = 1;
-- Ne jamais mettre ces clés dans le code ni sur GitHub.
CREATE TABLE IF NOT EXISTS public.push_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  webhook_url TEXT,
  vapid_public_key TEXT,
  vapid_private_key TEXT,
  vapid_subject TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.push_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Appareils du personnel abonnés aux notifications (un abonnement = un navigateur / une application)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_restaurant ON public.push_subscriptions (restaurant_id);

-- File d'envoi : un jeton unique et à usage unique par notification (commande ou test)
CREATE TABLE IF NOT EXISTS public.push_queue (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id UUID UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  target_user UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  token UUID NOT NULL DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ
);

ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_config FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.push_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.push_queue FROM PUBLIC, anon, authenticated;

-- Envoie la requête « notification » vers le site (jamais bloquant pour la commande)
CREATE OR REPLACE FUNCTION public.send_push_request(p_queue_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url TEXT;
  v_token UUID;
BEGIN
  SELECT webhook_url INTO v_url FROM public.push_config WHERE id = 1;
  SELECT token INTO v_token FROM public.push_queue WHERE id = p_queue_id;
  IF coalesce(v_url, '') = '' OR v_token IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RETURN false;
  END IF;
  EXECUTE 'SELECT net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
    USING v_url,
          jsonb_build_object('id', p_queue_id, 'token', v_token),
          '{"Content-Type": "application/json"}'::jsonb;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.send_push_request(UUID) FROM PUBLIC, anon, authenticated;

-- Déclencheur : chaque nouvelle commande = une notification distincte (jamais deux pour la même)
CREATE OR REPLACE FUNCTION public.queue_order_push()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_queue_id UUID;
BEGIN
  BEGIN
    IF NOT coalesce((SELECT order_alert_enabled FROM public.restaurants WHERE id = NEW.restaurant_id), true) THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.push_subscriptions WHERE restaurant_id = NEW.restaurant_id) THEN
      RETURN NEW;
    END IF;

    DELETE FROM public.push_queue WHERE created_at < now() - interval '2 days';
    INSERT INTO public.push_queue (restaurant_id, order_id)
    VALUES (NEW.restaurant_id, NEW.id)
    ON CONFLICT (order_id) DO NOTHING
    RETURNING id INTO v_queue_id;

    IF v_queue_id IS NOT NULL THEN
      PERFORM public.send_push_request(v_queue_id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Notification de nouvelle commande non envoyée : %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_order_push() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_queue_push ON public.orders;
CREATE TRIGGER trg_orders_queue_push
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.queue_order_push();

-- Appelée par la route /api/order-push du site avec le jeton reçu : à usage unique, valable 15 minutes.
-- Renvoie les appareils à prévenir (personnel encore membre du restaurant) et les clés d'envoi.
CREATE OR REPLACE FUNCTION public.push_claim(p_id UUID, p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_queue RECORD;
  v_cfg RECORD;
  v_subs JSONB;
  v_branch TEXT;
BEGIN
  UPDATE public.push_queue
  SET claimed_at = now()
  WHERE id = p_id AND token = p_token AND claimed_at IS NULL AND created_at > now() - interval '15 minutes'
  RETURNING id, restaurant_id, order_id, target_user INTO v_queue;

  IF v_queue.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT vapid_public_key, vapid_private_key, vapid_subject INTO v_cfg FROM public.push_config WHERE id = 1;
  IF coalesce(v_cfg.vapid_public_key, '') = '' OR coalesce(v_cfg.vapid_private_key, '') = '' THEN
    RETURN NULL;
  END IF;

  -- V5.17 : un membre Staff n'est prévenu que des commandes de ses branches
  SELECT branch_slug INTO v_branch FROM public.orders WHERE id = v_queue.order_id;

  SELECT coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
  INTO v_subs
  FROM public.push_subscriptions s
  JOIN public.restaurant_staff rs ON rs.user_id = s.user_id AND rs.restaurant_id = s.restaurant_id
  WHERE s.restaurant_id = v_queue.restaurant_id
    AND (v_queue.target_user IS NULL OR s.user_id = v_queue.target_user)
    AND (v_queue.order_id IS NULL OR rs.role IN ('owner', 'admin') OR rs.branch_slugs IS NULL OR v_branch = ANY(rs.branch_slugs));

  RETURN jsonb_build_object(
    'kind', CASE WHEN v_queue.order_id IS NULL THEN 'test' ELSE 'order' END,
    'tag', CASE WHEN v_queue.order_id IS NULL THEN 'shakpot-test-' || v_queue.id ELSE 'shakpot-order-' || v_queue.order_id END,
    'vapid_public_key', v_cfg.vapid_public_key,
    'vapid_private_key', v_cfg.vapid_private_key,
    'vapid_subject', coalesce(nullif(v_cfg.vapid_subject, ''), 'mailto:notifications@shakpot.app'),
    'subscriptions', v_subs
  );
END;
$$;

-- Appareils désinscrits (réponse 404 / 410 du service de notification) : supprimés avec le même jeton
CREATE OR REPLACE FUNCTION public.push_remove_endpoints(p_id UUID, p_token UUID, p_endpoints TEXT[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant UUID;
  v_count INTEGER;
BEGIN
  SELECT restaurant_id INTO v_restaurant FROM public.push_queue
  WHERE id = p_id AND token = p_token AND claimed_at > now() - interval '15 minutes';
  IF v_restaurant IS NULL OR p_endpoints IS NULL THEN
    RETURN 0;
  END IF;
  DELETE FROM public.push_subscriptions WHERE restaurant_id = v_restaurant AND endpoint = ANY(p_endpoints);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.push_claim(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.push_remove_endpoints(UUID, UUID, TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.push_claim(UUID, UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.push_remove_endpoints(UUID, UUID, TEXT[]) TO anon, authenticated, service_role;

-- Clé publique d'abonnement (publique par nature) : NULL tant que les notifications ne sont pas configurées
CREATE OR REPLACE FUNCTION public.get_push_public_key()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT nullif(vapid_public_key, '') FROM public.push_config
  WHERE id = 1 AND coalesce(webhook_url, '') <> '' AND coalesce(vapid_private_key, '') <> '';
$$;

-- Abonnement de CET appareil pour le membre connecté (Admin ou Staff du restaurant)
CREATE OR REPLACE FUNCTION public.staff_register_push(
  p_restaurant_id UUID,
  p_endpoint TEXT,
  p_p256dh TEXT,
  p_auth TEXT,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_restaurant_member(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(p_endpoint, '') !~ '^https://' OR length(p_endpoint) > 1000
     OR coalesce(p_p256dh, '') = '' OR length(p_p256dh) > 200
     OR coalesce(p_auth, '') = '' OR length(p_auth) > 100 THEN
    RAISE EXCEPTION 'Abonnement aux notifications invalide.';
  END IF;

  INSERT INTO public.push_subscriptions (restaurant_id, user_id, endpoint, p256dh, auth, user_agent)
  VALUES (p_restaurant_id, auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  ON CONFLICT (endpoint) DO UPDATE SET
    restaurant_id = EXCLUDED.restaurant_id,
    user_id = EXCLUDED.user_id,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = EXCLUDED.user_agent,
    updated_at = now();

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Désabonnement de CET appareil (bouton Déconnexion ou désactivation)
CREATE OR REPLACE FUNCTION public.staff_unregister_push(p_endpoint TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Accès refusé.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = p_endpoint AND user_id = auth.uid();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'removed', v_count);
END;
$$;

-- Notification de test vers les appareils du membre connecté (au plus une toutes les 15 secondes)
CREATE OR REPLACE FUNCTION public.staff_send_test_push(p_restaurant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_queue_id UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_restaurant_member(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé.' USING ERRCODE = '42501';
  END IF;
  IF public.get_push_public_key() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_configured');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.push_subscriptions WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid()
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'no_subscription');
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.push_queue
    WHERE target_user = auth.uid() AND order_id IS NULL AND created_at > now() - interval '15 seconds'
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'too_soon');
  END IF;

  INSERT INTO public.push_queue (restaurant_id, target_user)
  VALUES (p_restaurant_id, auth.uid())
  RETURNING id INTO v_queue_id;

  RETURN jsonb_build_object('success', public.send_push_request(v_queue_id), 'reason', NULL);
END;
$$;

-- Confirmation de réception d'UNE commande (Admin ou Staff du restaurant). N'altère pas le statut.
CREATE OR REPLACE FUNCTION public.staff_acknowledge_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant UUID;
  v_branch TEXT;
  v_received TIMESTAMPTZ;
BEGIN
  SELECT restaurant_id, branch_slug INTO v_restaurant, v_branch FROM public.orders WHERE id = p_order_id;
  IF v_restaurant IS NULL OR auth.uid() IS NULL OR NOT public.can_access_branch(v_restaurant, v_branch) THEN
    RAISE EXCEPTION 'Accès refusé.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.orders
  SET received_at = coalesce(received_at, now()),
      received_by = coalesce(received_by, auth.uid())
  WHERE id = p_order_id
  RETURNING received_at INTO v_received;

  RETURN jsonb_build_object('success', true, 'received_at', v_received);
END;
$$;

-- Réglages de l'alerte (Paramètres → Entreprise) : Admin / propriétaire uniquement
CREATE OR REPLACE FUNCTION public.admin_update_order_alerts(
  p_restaurant_id UUID,
  p_enabled BOOLEAN,
  p_sound TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_restaurant_admin(p_restaurant_id) THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis.' USING ERRCODE = '42501';
  END IF;
  IF p_enabled IS NULL OR coalesce(p_sound, '') NOT IN ('sonnerie', 'alarme', 'carillon') THEN
    RAISE EXCEPTION 'Réglage de sonnerie invalide.';
  END IF;

  UPDATE public.restaurants
  SET order_alert_enabled = p_enabled, order_alert_sound = p_sound
  WHERE id = p_restaurant_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.get_push_public_key() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_register_push(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_unregister_push(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_send_test_push(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.staff_acknowledge_order(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_order_alerts(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_push_public_key() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.staff_register_push(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.staff_unregister_push(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.staff_send_test_push(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.staff_acknowledge_order(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_order_alerts(UUID, BOOLEAN, TEXT) TO authenticated, service_role;

-- ==============================================================================
-- 20 bis. PUBLICATION REALTIME (synchronisation instantanée site ⇄ administration)
-- ==============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['restaurants', 'categories', 'products', 'variation_groups', 'variation_options', 'orders', 'branches', 'delivery_zones', 'payment_methods', 'restaurant_staff'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  ELSE
    RAISE WARNING 'Publication supabase_realtime introuvable : activez Realtime dans le tableau de bord Supabase.';
  END IF;
END $$;

-- ==============================================================================
-- 21. SEED DU MENU OFFICIEL SHAKPOT (SYNCHRONISATION MULTI-TENANT)
-- Non destructif : les lignes déjà présentes ne sont PAS écrasées (ON CONFLICT DO NOTHING),
-- afin de préserver les modifications faites depuis l'administration.
-- ==============================================================================

-- Catégories officielles
INSERT INTO public.categories (id, restaurant_id, name, slug, display_order, is_active)
VALUES
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Burgers', 'burgers', 1, true),
  ('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Tacos', 'tacos', 2, true),
  ('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Sandwichs', 'sandwichs', 3, true),
  ('a0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'Boissons', 'boissons', 4, true)
ON CONFLICT (id) DO NOTHING;

-- Produits officiels
INSERT INTO public.products (id, restaurant_id, category_id, name, slug, description, price, promotion_price, image_url, is_available, is_promotion)
VALUES
  (
    'b0000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Classic Cheeseburger',
    'classic-cheeseburger',
    'Steak haché de bœuf, double cheddar fondu, salade, tomate, sauce maison.',
    600,
    NULL,
    '/images/hero-burger.jpg',
    true,
    false
  ),
  (
    'b0000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000002',
    'Tacos Maxi Viande',
    'tacos-maxi-viande',
    'Poulet mariné, viande hachée, frites, sauce fromagère onctueuse.',
    1800,
    1600,
    '/images/tacos-maxi.jpg',
    true,
    true
  ),
  (
    'b0000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Chicken Burger',
    'chicken-burger',
    'Poulet pané croustillant, cheddar, salade, mayonnaise.',
    500,
    NULL,
    '/images/hero-burger.jpg',
    true,
    false
  ),
  (
    'b0000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000003',
    'Sandwich Kefta',
    'sandwich-kefta',
    'Pain baguette, kefta grillée, oignons, frites, sauce au choix.',
    1000,
    NULL,
    '/images/sandwich-kefta.jpg',
    true,
    false
  ),
  (
    'b0000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000004',
    'Coca-Cola',
    'coca-cola',
    'Canette 33cl bien fraîche, servie avec glaçons et citron.',
    300,
    NULL,
    '/images/coca-cola.jpg',
    true,
    false
  )
ON CONFLICT (id) DO NOTHING;

-- Groupes de variations (seul l'ordre d'affichage est initialisé s'il ne l'a jamais été)
INSERT INTO public.variation_groups (id, restaurant_id, title, type, is_required, category_ids, sort_order)
VALUES
  (
    'c0000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    'TYPES DE BURGER',
    'single',
    true,
    ARRAY['a0000000-0000-0000-0000-000000000001'],
    1
  ),
  (
    'c0000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000001',
    'FORMAT DU TACOS',
    'single',
    true,
    ARRAY['a0000000-0000-0000-0000-000000000002'],
    2
  ),
  (
    'c0000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000001',
    'TYPE DE PAIN',
    'single',
    true,
    ARRAY['a0000000-0000-0000-0000-000000000003'],
    3
  ),
  (
    'c0000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'SAUCES',
    'multiple_with_quantity',
    false,
    ARRAY[
      'a0000000-0000-0000-0000-000000000001',
      'a0000000-0000-0000-0000-000000000002',
      'a0000000-0000-0000-0000-000000000003'
    ],
    4
  ),
  (
    'c0000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000001',
    'EXTRAS ET SUPPLÉMENTS',
    'multiple_with_quantity',
    false,
    ARRAY[
      'a0000000-0000-0000-0000-000000000001',
      'a0000000-0000-0000-0000-000000000002'
    ],
    5
  )
ON CONFLICT (id) DO UPDATE SET
  sort_order = EXCLUDED.sort_order
WHERE public.variation_groups.sort_order = 0;

-- Options de variations (seul l'ordre d'affichage est initialisé s'il ne l'a jamais été)
INSERT INTO public.variation_options (id, variation_group_id, group_id, name, price_adjustment, price, base_price, sort_order)
VALUES
  -- Types de Burger
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Chicken', 0, 0, 500, 1),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Beef burger', 100, 100, 600, 2),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Zinger', 200, 200, 700, 3),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Double chicken', 400, 400, 900, 4),
  ('d0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Double beef', 400, 400, 900, 5),
  ('d0000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Double Zinger', 500, 500, 1000, 6),

  -- Sauces
  ('d0000000-0000-0000-0000-000000000011', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Sauce Algérienne', 0, 0, NULL, 1),
  ('d0000000-0000-0000-0000-000000000012', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Sauce Samouraï', 0, 0, NULL, 2),
  ('d0000000-0000-0000-0000-000000000013', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Sauce Barbecue', 0, 0, NULL, 3),
  ('d0000000-0000-0000-0000-000000000014', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Sauce Andalouse', 0, 0, NULL, 4),
  ('d0000000-0000-0000-0000-000000000015', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Sauce Fromagère', 0, 0, NULL, 5),
  ('d0000000-0000-0000-0000-000000000016', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Sauce Shakpot', 0, 0, NULL, 6),
  ('d0000000-0000-0000-0000-000000000017', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Mayonnaise', 0, 0, NULL, 7),
  ('d0000000-0000-0000-0000-000000000018', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Ketchup', 0, 0, NULL, 8),

  -- Extras et Suppléments
  ('d0000000-0000-0000-0000-000000000021', 'c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Double Cheddar fondu', 200, 200, NULL, 1),
  ('d0000000-0000-0000-0000-000000000022', 'c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Frites croustillantes', 300, 300, NULL, 2),
  ('d0000000-0000-0000-0000-000000000023', 'c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Oignons caramélisés', 150, 150, NULL, 3),
  ('d0000000-0000-0000-0000-000000000024', 'c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Jalapeños piments', 100, 100, NULL, 4),
  ('d0000000-0000-0000-0000-000000000025', 'c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Gratiné Cheddar au four', 250, 250, NULL, 5),
  ('d0000000-0000-0000-0000-000000000026', 'c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Canette fraîche 33cl', 300, 300, NULL, 6),

  -- Formats Tacos
  ('d0000000-0000-0000-0000-000000000031', 'c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'Format Simple (L)', 0, 0, 1500, 1),
  ('d0000000-0000-0000-0000-000000000032', 'c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'Format Maxi (XL)', 300, 300, 1800, 2),
  ('d0000000-0000-0000-0000-000000000033', 'c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'Format Giga (XXL)', 700, 700, 2200, 3),

  -- Type de Pain
  ('d0000000-0000-0000-0000-000000000041', 'c0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000005', 'Pain Baguette traditionnel', 0, 0, 1000, 1),
  ('d0000000-0000-0000-0000-000000000042', 'c0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000005', 'Galette Tortilla', 0, 0, 1000, 2)
ON CONFLICT (id) DO UPDATE SET
  sort_order = EXCLUDED.sort_order
WHERE public.variation_options.sort_order = 0;

-- ==============================================================================
-- 22. CRÉATION DU PREMIER ADMINISTRATEUR (À FAIRE UNE SEULE FOIS)
-- ==============================================================================
-- 1) Supabase > Authentication > Users > « Add user » : créez votre compte (email + mot de passe,
--    cochez « Auto Confirm User »).
-- 2) Exécutez ensuite dans le SQL Editor (en remplaçant l'email) :
--
--    SELECT public.register_restaurant_owner(
--      (SELECT id FROM auth.users WHERE email = 'votre-email@exemple.com'),
--      '00000000-0000-0000-0000-000000000001'
--    );
--
-- 3) Les comptes Admin et Staff se créent ensuite depuis le site : Administration → Personnel.
-- ==============================================================================

