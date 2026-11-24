-- ==============================================================================
-- SCRIPT SQL HAUTEMENT SÉCURISÉ & IDEMPOTENT : SHAKPOT SAAS MULTI-RESTAURANTS
-- Version 5.1 (Production Ready : Protection Owners, Tarifs Frontend, Zero-Trust Storage)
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

-- Insertion idempotente du restaurant principal SHAKPOT
INSERT INTO public.restaurants (id, name, slug, phone, currency, is_active)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'SHAKPOT',
  'shakpot',
  '+253 773 77 50 2',
  'FDJ',
  true
)
ON CONFLICT (id) DO UPDATE SET 
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  phone = EXCLUDED.phone;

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

-- Insertion idempotente des zones officielles de SHAKPOT (tarifs certifiés côté serveur)
INSERT INTO public.delivery_zones (restaurant_id, zone_slug, name, price, estimated_time, is_active)
VALUES 
  ('00000000-0000-0000-0000-000000000001', 'centre_ville', 'Centre-Ville / Plateau / Einguella', 300, '20-30 min', true),
  ('00000000-0000-0000-0000-000000000001', 'heron_marabout', 'Héron / Marabout', 400, '25-35 min', true),
  ('00000000-0000-0000-0000-000000000001', 'haramous', 'Haramous', 500, '30-40 min', true),
  ('00000000-0000-0000-0000-000000000001', 'gabode', 'Gabode / Aéroport', 400, '25-35 min', true),
  ('00000000-0000-0000-0000-000000000001', 'boulaos', 'Boulaos / Stade', 350, '20-30 min', true),
  ('00000000-0000-0000-0000-000000000001', 'balbala_centre', 'Balbala (Carrefour / Cité Cheik Osman)', 500, '30-45 min', true),
  ('00000000-0000-0000-0000-000000000001', 'balbala_sud', 'Balbala Sud / Cheik Moussa', 600, '35-50 min', true),
  ('00000000-0000-0000-0000-000000000001', 'pk12_doraleh', 'PK12 / Doraleh', 700, '40-55 min', true)
ON CONFLICT (restaurant_id, zone_slug) 
DO UPDATE SET 
  name = EXCLUDED.name,
  price = EXCLUDED.price,
  estimated_time = EXCLUDED.estimated_time;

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
  p_delivery_fee INTEGER DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'waafi',
  p_instructions TEXT DEFAULT NULL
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
BEGIN
  -- 1. Validation de l'activité du restaurant
  SELECT is_active INTO v_restaurant_active
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF v_restaurant_active IS NULL OR v_restaurant_active = false THEN
    RAISE EXCEPTION 'Restaurant inexistant ou temporairement fermé.';
  END IF;

  -- 2. Validation stricte des informations client
  IF coalesce(trim(p_customer_phone), '') = '' THEN
    RAISE EXCEPTION 'Le numéro de téléphone du client est obligatoire.';
  END IF;

  IF length(p_customer_phone) > 30 THEN
    RAISE EXCEPTION 'Numéro de téléphone invalide.';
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

  IF p_mode = 'sur_place' AND coalesce(trim(p_table_number), '') = '' THEN
    RAISE EXCEPTION 'Le numéro de table est obligatoire pour les commandes sur place.';
  END IF;

  IF (p_mode = 'a_emporter' OR p_mode = 'en_route') AND coalesce(trim(p_pickup_time), '') = '' THEN
    RAISE EXCEPTION 'L''heure de retrait est obligatoire pour les commandes à emporter.';
  END IF;

  -- 4. Validation des moyens de paiement autorisés
  v_clean_payment := lower(trim(coalesce(p_payment_method, 'waafi')));
  IF v_clean_payment NOT IN ('waafi', 'dmoney', 'exipay', 'sabapay', 'kakpay', 'cacpay', 'cash', 'especes') THEN
    RAISE EXCEPTION 'Moyen de paiement « % » non reconnu ou non supporté.', p_payment_method;
  END IF;

  -- 5. Tarification stricte de la livraison (CÔTÉ SERVEUR)
  IF p_mode = 'livraison' THEN
    IF coalesce(trim(p_delivery_address), '') = '' THEN
      RAISE EXCEPTION 'L''adresse de livraison est obligatoire.';
    END IF;

    IF coalesce(trim(p_delivery_zone), '') = '' THEN
      RAISE EXCEPTION 'La zone de livraison est obligatoire.';
    END IF;

    -- Recherche du tarif officiel dans la table delivery_zones
    SELECT price, name INTO v_zone_price, v_zone_name
    FROM public.delivery_zones
    WHERE restaurant_id = p_restaurant_id 
      AND (
        zone_slug = lower(trim(p_delivery_zone)) 
        OR name ILIKE trim(p_delivery_zone)
        OR id::text = trim(p_delivery_zone)
      )
      AND is_active = true;

    IF v_zone_price IS NULL THEN
      RAISE EXCEPTION 'La zone de livraison « % » n''est pas desservie par ce restaurant.', p_delivery_zone;
    END IF;

    v_final_delivery_fee := v_zone_price;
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
    SELECT id, category_id, name, price, is_promotion, promotion_price, is_available
    INTO v_product_record
    FROM public.products
    WHERE id = v_product_id AND restaurant_id = p_restaurant_id;

    IF v_product_record.id IS NULL THEN
      RAISE EXCEPTION 'Produit ID % invalide ou n''appartenant pas à ce restaurant.', v_product_id;
    END IF;

    IF v_product_record.is_available = false THEN
      RAISE EXCEPTION 'Le produit « % » est actuellement en rupture de stock.', v_product_record.name;
    END IF;

    -- Prix de base officiel (priorité promotion)
    IF v_product_record.is_promotion AND v_product_record.promotion_price IS NOT NULL AND v_product_record.promotion_price > 0 THEN
      v_item_unit_price := v_product_record.promotion_price;
    ELSE
      v_item_unit_price := v_product_record.price;
    END IF;

    -- Réinitialisation du contrôle des options pour cet article
    v_options_extra_total := 0;
    v_has_single_base_override := false;
    v_sanitized_options := '[]'::JSONB;
    v_seen_options := '{}'::TEXT[];
    v_seen_single_groups := '{}'::TEXT[];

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
          -- Borner les quantités des extras multiples entre 1 et 5
          v_opt_qty := LEAST(GREATEST(coalesce((v_option_obj ->> 'quantity')::INTEGER, 1), 1), 5);
          v_options_extra_total := v_options_extra_total + (v_opt_price * v_opt_qty);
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
    instructions,
    status,
    guest_token
  ) VALUES (
    v_order_id,
    p_restaurant_id,
    coalesce(trim(p_customer_name), 'Client'),
    trim(p_customer_phone),
    p_mode,
    trim(p_table_number),
    coalesce(v_zone_name, trim(p_delivery_zone)),
    trim(p_delivery_address),
    trim(p_pickup_time),
    v_final_delivery_fee,
    v_subtotal,
    v_total,
    v_clean_payment,
    trim(p_instructions),
    'en_attente',
    v_guest_token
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
    'restaurants', 'delivery_zones', 'restaurant_domains', 'restaurant_staff', 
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

CREATE POLICY "Admins can insert staff" ON public.restaurant_staff
  FOR INSERT WITH CHECK (
    public.is_restaurant_admin(restaurant_id)
    AND (role <> 'owner' OR public.is_restaurant_owner(restaurant_id))
  );

CREATE POLICY "Admins update staff" ON public.restaurant_staff
  FOR UPDATE USING (
    public.is_restaurant_admin(restaurant_id)
    AND (role <> 'owner' OR public.is_restaurant_owner(restaurant_id))
  )
  WITH CHECK (
    public.is_restaurant_admin(restaurant_id)
    AND (role <> 'owner' OR public.is_restaurant_owner(restaurant_id))
  );

CREATE POLICY "Admins delete staff" ON public.restaurant_staff
  FOR DELETE USING (
    public.is_restaurant_admin(restaurant_id)
    AND (role <> 'owner' OR public.is_restaurant_owner(restaurant_id))
  );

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
CREATE POLICY "Public products read" ON public.products
  FOR SELECT USING (
    (
      is_available = true 
      AND EXISTS (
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
CREATE POLICY "Staff view orders" ON public.orders
  FOR SELECT USING (public.is_restaurant_member(restaurant_id));

CREATE POLICY "Staff update orders" ON public.orders
  FOR UPDATE USING (public.is_restaurant_member(restaurant_id))
  WITH CHECK (public.is_restaurant_member(restaurant_id));

CREATE POLICY "Admins delete orders" ON public.orders
  FOR DELETE USING (public.is_restaurant_admin(restaurant_id));

-- I. ARTICLES DE COMMANDE : FERMÉS AU PUBLIC DIRECT
CREATE POLICY "Staff view order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o 
      WHERE o.id = order_items.order_id 
        AND public.is_restaurant_member(o.restaurant_id)
    )
  );

CREATE POLICY "Staff manage order items" ON public.order_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.orders o 
      WHERE o.id = order_items.order_id 
        AND public.is_restaurant_member(o.restaurant_id)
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
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin', 'staff'])
  );

-- 3. Mise à jour (UPDATE) : réservée aux membres autorisés dans le dossier de leur restaurant
CREATE POLICY "Staff update Restaurant Media" ON storage.objects
  FOR UPDATE TO authenticated USING (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin', 'staff'])
  )
  WITH CHECK (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin', 'staff'])
  );

-- 4. Suppression (DELETE) : réservée aux administrateurs / propriétaires du restaurant
CREATE POLICY "Admins delete Restaurant Media" ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'restaurant-media'
    AND public.can_manage_storage_object(name, ARRAY['owner', 'admin'])
  );
