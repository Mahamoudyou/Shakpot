-- ==============================================================================
-- SUITE DE TESTS DE SÉCURITÉ & DE VALIDATION : SHAKPOT V5.2 (mis à jour V5.12 : commandes avec branche)
-- À exécuter après l'application de supabase.sql pour valider chaque protection.
-- ==============================================================================

DO $$
DECLARE
  v_test_rest1 UUID := '00000000-0000-0000-0000-000000000001'::uuid; -- SHAKPOT
  v_test_rest2 UUID := '11111111-1111-1111-1111-111111111111'::uuid; -- Restaurant B (Test)
  v_user_owner UUID;
  v_temp_user_created BOOLEAN := false;
  v_cat1 UUID := gen_random_uuid();
  v_cat2 UUID := gen_random_uuid();
  v_prod1 UUID := gen_random_uuid();
  v_prod2 UUID := gen_random_uuid();
  v_vg1 UUID := gen_random_uuid();
  v_vo1 UUID := gen_random_uuid();
  v_vg2 UUID := gen_random_uuid();
  v_vo2 UUID := gen_random_uuid();
  v_vg3 UUID := gen_random_uuid();
  v_vo3 UUID := gen_random_uuid();
  v_order_result JSONB;
  v_order_id UUID;
  v_guest_token UUID;
  v_pm UUID; -- méthode de paiement de la branche de test (Administration → Paiements)
  v_pm_temp BOOLEAN := false;
  v_svc RECORD; -- réglages d'origine des modes de la branche de test (restaurés à la fin)
  v_branch TEXT; -- V5.17 : première branche active du restaurant (aucune branche codée en dur)
  v_zone UUID := gen_random_uuid();
BEGIN
  RAISE NOTICE '==================================================';
  RAISE NOTICE 'DÉBUT DES TESTS DE SÉCURITÉ SHAKPOT V5.2';
  RAISE NOTICE '==================================================';

  -- ----------------------------------------------------------------------------
  -- SETUP : Utilisateur de test avec clé étrangère auth.users(id) valide
  -- ----------------------------------------------------------------------------
  SELECT id INTO v_user_owner FROM auth.users ORDER BY created_at ASC LIMIT 1;

  IF v_user_owner IS NULL THEN
    v_user_owner := gen_random_uuid();
    INSERT INTO auth.users (id, aud, role, email, encrypted_password, created_at, updated_at)
    VALUES (
      v_user_owner, 
      'authenticated', 
      'authenticated', 
      'test_security_owner@shakpot.local', 
      crypt('TestPassword123!', gen_salt('bf')), 
      now(), 
      now()
    );
    v_temp_user_created := true;
  END IF;

  -- ----------------------------------------------------------------------------
  -- SETUP : Création des environnements de test pour 2 restaurants distincts
  -- ----------------------------------------------------------------------------
  INSERT INTO public.restaurants (id, name, slug, phone, currency, is_active)
  VALUES (v_test_rest2, 'Restaurant Test B', 'test-b', '+253 77 00 00 00', 'FDJ', true)
  ON CONFLICT (id) DO NOTHING;

  -- Création de catégories distinctes
  INSERT INTO public.categories (id, restaurant_id, name, slug, is_active)
  VALUES 
    (v_cat1, v_test_rest1, 'Catégorie Resto 1', 'cat-resto-1', true),
    (v_cat2, v_test_rest2, 'Catégorie Resto 2', 'cat-resto-2', true);

  -- Création de produits distincts
  INSERT INTO public.products (id, restaurant_id, category_id, name, slug, price, is_available)
  VALUES 
    (v_prod1, v_test_rest1, v_cat1, 'Burger Resto 1', 'burger-resto-1', 600, true),
    (v_prod2, v_test_rest2, v_cat2, 'Burger Resto 2', 'burger-resto-2', 800, true);

  -- Création de groupes et options de variation
  INSERT INTO public.variation_groups (id, restaurant_id, title, type, is_required, category_ids)
  VALUES 
    (v_vg1, v_test_rest1, 'Extras Resto 1', 'multiple_with_quantity', false, ARRAY[v_cat1::text]),
    (v_vg2, v_test_rest2, 'Format Resto 2', 'single', true, ARRAY[v_cat2::text]);

  INSERT INTO public.variation_options (id, variation_group_id, name, price_adjustment, price)
  VALUES 
    (v_vo1, v_vg1, 'Fromage R1', 100, 100),
    (v_vo2, v_vg2, 'Taille Maxi R2', 300, 300);

  -- Assignation du propriétaire unique sur le restaurant de test B
  INSERT INTO public.restaurant_staff (restaurant_id, user_id, role)
  VALUES (v_test_rest2, v_user_owner, 'owner')
  ON CONFLICT (restaurant_id, user_id) DO NOTHING;

  SELECT slug INTO v_branch FROM public.branches
  WHERE restaurant_id = v_test_rest1 AND is_active ORDER BY created_at, slug LIMIT 1;
  IF v_branch IS NULL THEN
    RAISE EXCEPTION 'Aucune branche active : ajoutez une branche dans Paramètres → Entreprise avant de lancer ces tests.';
  END IF;

  -- V5.12 : si le restaurant utilise ses propres moyens de paiement, les commandes de test utilisent
  -- une méthode de la branche de test (ou une méthode temporaire, créée et supprimée dans cette même
  -- transaction : elle n'est jamais visible sur le site).
  IF EXISTS (SELECT 1 FROM public.payment_methods WHERE restaurant_id = v_test_rest1 AND is_active = true) THEN
    SELECT id INTO v_pm FROM public.payment_methods
    WHERE restaurant_id = v_test_rest1 AND branch_slug = v_branch AND is_active = true LIMIT 1;
    IF v_pm IS NULL THEN
      INSERT INTO public.payment_methods (restaurant_id, branch_slug, method_type, name, merchant_code, is_active)
      VALUES (v_test_rest1, v_branch, 'other', 'TEST VERIFICATION', '000', true)
      RETURNING id INTO v_pm;
      v_pm_temp := true;
    END IF;
  END IF;

  -- V5.13 : les tests passent des commandes Sur place / Livraison / À emporter à la branche de test.
  -- Les 3 modes y sont activés le temps du test, puis les réglages d'origine sont restaurés
  -- (tout le script est une seule transaction : rien n'est visible sur le site).
  SELECT delivery_enabled, service_dine_in, service_takeaway, free_delivery_enabled INTO v_svc
  FROM public.branches WHERE restaurant_id = v_test_rest1 AND slug = v_branch;
  UPDATE public.branches SET delivery_enabled = true, service_dine_in = true, service_takeaway = true, free_delivery_enabled = false
  WHERE restaurant_id = v_test_rest1 AND slug = v_branch;

  -- Zone de livraison temporaire (200 FDJ), supprimée à la fin
  INSERT INTO public.delivery_zones (id, restaurant_id, zone_slug, name, branch_slug, price, is_active)
  VALUES (v_zone, v_test_rest1, 'test_verification_v5', 'ZONE TEST VERIFICATION', v_branch, 200, true);

  RAISE NOTICE '✅ [SETUP] Environnements et données de test initialisés.';

  -- ----------------------------------------------------------------------------
  -- TEST 1 : Isolation des variations entre restaurants
  -- ----------------------------------------------------------------------------
  BEGIN
    -- Tentative illégale d'associer une catégorie du Resto 2 à un groupe du Resto 1
    INSERT INTO public.variation_groups (restaurant_id, title, type, category_ids)
    VALUES (v_test_rest1, 'Fraude Cross-Restaurant', 'single', ARRAY[v_cat2::text]);
    RAISE EXCEPTION 'ÉCHEC TEST 1 : La violation multi-tenant des catégories n''a pas été bloquée !';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%Violation multi-tenant%' THEN
      RAISE NOTICE '✅ [TEST 1 RÉUSSI] L''association d''une catégorie d''un autre restaurant a été bloquée par le trigger.';
    ELSE
      RAISE EXCEPTION 'ÉCHEC TEST 1 : Erreur inattendue : %', SQLERRM;
    END IF;
  END;

  -- ----------------------------------------------------------------------------
  -- TEST 2 : Protection des propriétaires contre révocation / rétrogradation
  -- ----------------------------------------------------------------------------
  BEGIN
    -- Tentative de suppression du dernier propriétaire du restaurant test B
    -- Le trigger protect_restaurant_owners doit empêcher de laisser un restaurant sans owner
    DELETE FROM public.restaurant_staff 
    WHERE restaurant_id = v_test_rest2 AND role = 'owner';
    RAISE EXCEPTION 'ÉCHEC TEST 2 : La suppression du dernier propriétaire aurait dû être bloquée !';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%un restaurant doit obligatoirement conserver au moins un propriétaire%' THEN
      RAISE NOTICE '✅ [TEST 2 RÉUSSI] Protection du dernier propriétaire vérifiée et active.';
    ELSE
      RAISE EXCEPTION 'ÉCHEC TEST 2 : Erreur inattendue : %', SQLERRM;
    END IF;
  END;

  -- ----------------------------------------------------------------------------
  -- TEST 3 : Commande avec falsification de prix (Zero-Trust Client)
  -- ----------------------------------------------------------------------------
  -- Le client tente de déclarer un prix de 50 FDJ alors que le burger coûte 600 FDJ
  v_order_result := public.create_order_with_items(
    p_restaurant_id := v_test_rest1,
    p_customer_name := 'Test Hacker',
    p_customer_phone := '+253 77 99 99 99',
    p_mode := 'sur_place',
    p_table_number := 'T12',
    p_branch := v_branch, -- V5.12 : branche obligatoire
    p_payment_method := coalesce(v_pm::text, 'waafi'), -- V5.12 : méthode de la branche si le restaurant a configuré ses paiements
    p_items := jsonb_build_array(
      jsonb_build_object(
        'product_id', v_prod1,
        'quantity', 2,
        'selected_options', jsonb_build_array(
          jsonb_build_object(
            'optionId', v_vo1,
            'quantity', 1,
            'price', 0 -- tentative de rendre l'option payante (100 FDJ) gratuite
          )
        )
      )
    )
  );

  v_order_id := (v_order_result ->> 'order_id')::UUID;
  v_guest_token := (v_order_result ->> 'guest_token')::UUID;

  -- Vérification du total calculé côté serveur :
  -- 1 burger = 600 FDJ + option fromage = 100 FDJ -> unitaire = 700 FDJ
  -- Quantité = 2 -> sous-total = 1400 FDJ
  -- Mode sur_place -> frais de livraison = 0 FDJ -> Total attendu = 1400 FDJ
  IF (v_order_result ->> 'total')::INTEGER = 1400 THEN
    RAISE NOTICE '✅ [TEST 3 RÉUSSI] Prix falsifié ignoré par le serveur. Total officiel certifié : 1400 FDJ.';
  ELSE
    RAISE EXCEPTION 'ÉCHEC TEST 3 : Total erroné : % (attendu : 1400 FDJ)', (v_order_result ->> 'total');
  END IF;

  -- ----------------------------------------------------------------------------
  -- TEST 4 : Tarification serveur des frais de livraison
  -- ----------------------------------------------------------------------------
  -- Le client demande une livraison dans la zone de test (tarif officiel = 200 FDJ)
  -- et tente d'injecter des frais de 0 FDJ
  v_order_result := public.create_order_with_items(
    p_restaurant_id := v_test_rest1,
    p_customer_name := 'Test Livraison',
    p_customer_phone := '+253 77 11 22 33',
    p_mode := 'livraison',
    p_delivery_zone := v_zone::text,
    p_delivery_address := 'Avenue 13, Immeuble 4',
    p_delivery_fee := 0, -- tentative de livraison gratuite frauduleuse
    p_branch := v_branch,
    p_payment_method := coalesce(v_pm::text, 'waafi'), -- V5.12 : méthode de la branche si le restaurant a configuré ses paiements
    p_items := jsonb_build_array(
      jsonb_build_object('product_id', v_prod1, 'quantity', 1)
    )
  );

  -- 1 burger à 600 FDJ + frais de livraison certifiés à 200 FDJ = 800 FDJ
  IF (v_order_result ->> 'delivery_fee')::INTEGER = 200 AND (v_order_result ->> 'total')::INTEGER = 800 THEN
    RAISE NOTICE '✅ [TEST 4 RÉUSSI] Frais de livraison certifiés côté serveur (200 FDJ appliqués).';
  ELSE
    RAISE EXCEPTION 'ÉCHEC TEST 4 : Frais de livraison non conformes : %', (v_order_result ->> 'delivery_fee');
  END IF;

  -- ----------------------------------------------------------------------------
  -- TEST 5 : Tentative de commander avec un produit d'un autre restaurant
  -- ----------------------------------------------------------------------------
  BEGIN
    -- Commande chez Resto 1 contenant le produit du Resto 2
    PERFORM public.create_order_with_items(
      p_restaurant_id := v_test_rest1,
      p_customer_name := 'Test Cross Product',
      p_customer_phone := '+253 77 00 00 00',
      p_mode := 'sur_place',
      p_table_number := 'T1',
      p_branch := v_branch, -- V5.12 : branche obligatoire
      p_payment_method := coalesce(v_pm::text, 'waafi'), -- V5.12 : méthode de la branche si le restaurant a configuré ses paiements
      p_items := jsonb_build_array(
        jsonb_build_object('product_id', v_prod2, 'quantity', 1)
      )
    );
    RAISE EXCEPTION 'ÉCHEC TEST 5 : L''injection d''un produit d''un autre restaurant aurait dû échouer !';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%n''appartenant pas à ce restaurant%' THEN
      RAISE NOTICE '✅ [TEST 5 RÉUSSI] Injection d''un produit inter-restaurant bloquée.';
    ELSE
      RAISE EXCEPTION 'ÉCHEC TEST 5 : Erreur inattendue : %', SQLERRM;
    END IF;
  END;

  -- ----------------------------------------------------------------------------
  -- TEST 6 : Storage Zero-Trust (Vérification des chemins)
  -- ----------------------------------------------------------------------------
  -- 1. Chemin sans UUID -> Doit retourner FALSE (pas de fallback)
  IF public.can_manage_storage_object('products/burger.jpg') = false THEN
    RAISE NOTICE '✅ [TEST 6.1 RÉUSSI] Chemin sans UUID rejeté (zéro fallback).';
  ELSE
    RAISE EXCEPTION 'ÉCHEC TEST 6.1 : Le chemin sans UUID a été accepté !';
  END IF;

  -- ----------------------------------------------------------------------------
  -- TEST 7 : Rejet des formats invalides de p_items (null ou objet non-array)
  -- ----------------------------------------------------------------------------
  BEGIN
    PERFORM public.create_order_with_items(
      p_restaurant_id := v_test_rest1,
      p_customer_name := 'Test Format',
      p_customer_phone := '+253 77 00 00 00',
      p_mode := 'sur_place',
      p_table_number := 'T1',
      p_branch := v_branch, -- V5.12 : branche obligatoire
      p_payment_method := coalesce(v_pm::text, 'waafi'), -- V5.12 : méthode de la branche si le restaurant a configuré ses paiements
      p_items := '{"invalid": true}'::jsonb
    );
    RAISE EXCEPTION 'ÉCHEC TEST 7 : L''objet JSON au lieu d''un tableau aurait dû être rejeté !';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%tableau JSON valide%' THEN
      RAISE NOTICE '✅ [TEST 7 RÉUSSI] Format non-tableau rejeté proprement avant tout parsing.';
    ELSE
      RAISE EXCEPTION 'ÉCHEC TEST 7 : Erreur inattendue : %', SQLERRM;
    END IF;
  END;

  -- ----------------------------------------------------------------------------
  -- TEST 8 : Les RPC d'administration refusent un appelant non authentifié
  -- ----------------------------------------------------------------------------
  BEGIN
    PERFORM public.admin_delete_product(v_prod1);
    RAISE EXCEPTION 'ÉCHEC TEST 8 : admin_delete_product a accepté un appelant non administrateur !';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%Accès refusé%' THEN
      RAISE NOTICE '✅ [TEST 8 RÉUSSI] RPC admin_* bloquées sans session administrateur.';
    ELSE
      RAISE EXCEPTION 'ÉCHEC TEST 8 : Erreur inattendue : %', SQLERRM;
    END IF;
  END;

  -- ----------------------------------------------------------------------------
  -- TEST 9 : Règle des sauces (2 unités offertes, puis 50 FDJ l'unité)
  -- ----------------------------------------------------------------------------
  INSERT INTO public.variation_groups (id, restaurant_id, title, type, is_required, category_ids)
  VALUES (v_vg3, v_test_rest1, 'SAUCES TEST', 'multiple_with_quantity', false, ARRAY[v_cat1::text]);
  INSERT INTO public.variation_options (id, variation_group_id, name, price_adjustment, price)
  VALUES (v_vo3, v_vg3, 'Sauce Test', 0, 0);

  v_order_result := public.create_order_with_items(
    p_restaurant_id := v_test_rest1,
    p_customer_name := 'Test Sauces',
    p_customer_phone := '+253 77 55 55 55',
    p_mode := 'sur_place',
    p_table_number := '3',
    p_branch := v_branch, -- V5.12 : branche obligatoire
    p_payment_method := coalesce(v_pm::text, 'waafi'), -- V5.12 : méthode de la branche si le restaurant a configuré ses paiements
    p_items := jsonb_build_array(
      jsonb_build_object(
        'product_id', v_prod1,
        'quantity', 1,
        'selected_options', jsonb_build_array(
          jsonb_build_object('optionId', v_vo3, 'quantity', 4)
        )
      )
    )
  );

  -- 600 FDJ + (4 - 2) × 50 FDJ = 700 FDJ
  IF (v_order_result ->> 'total')::INTEGER = 700 THEN
    RAISE NOTICE '✅ [TEST 9 RÉUSSI] Règle des sauces appliquée côté serveur (700 FDJ).';
  ELSE
    RAISE EXCEPTION 'ÉCHEC TEST 9 : Total erroné : % (attendu : 700 FDJ)', (v_order_result ->> 'total');
  END IF;

  -- ----------------------------------------------------------------------------
  -- NETTOYAGE : Suppression des données éphémères de test
  -- ----------------------------------------------------------------------------
  DELETE FROM public.orders
  WHERE restaurant_id = v_test_rest1
    AND customer_phone IN ('+253 77 99 99 99', '+253 77 11 22 33', '+253 77 55 55 55');
  IF v_pm_temp THEN
    DELETE FROM public.payment_methods WHERE id = v_pm;
  END IF;
  UPDATE public.branches
  SET delivery_enabled = v_svc.delivery_enabled, service_dine_in = v_svc.service_dine_in, service_takeaway = v_svc.service_takeaway,
      free_delivery_enabled = v_svc.free_delivery_enabled
  WHERE restaurant_id = v_test_rest1 AND slug = v_branch;
  DELETE FROM public.delivery_zones WHERE id = v_zone;
  DELETE FROM public.variation_options WHERE id IN (v_vo1, v_vo2, v_vo3);
  DELETE FROM public.variation_groups WHERE id IN (v_vg1, v_vg2, v_vg3);
  DELETE FROM public.products WHERE id IN (v_prod1, v_prod2);
  DELETE FROM public.categories WHERE id IN (v_cat1, v_cat2);
  DELETE FROM public.restaurants WHERE id = v_test_rest2;

  IF v_temp_user_created THEN
    DELETE FROM auth.users WHERE id = v_user_owner;
  END IF;

  RAISE NOTICE '==================================================';
  RAISE NOTICE 'TOUS LES TESTS DE SÉCURITÉ V5.2 ONT RÉUSSI ! 🎉';
  RAISE NOTICE '==================================================';
END $$;
