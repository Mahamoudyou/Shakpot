-- ==============================================================================
-- SHAKPOT : SEED DU MENU OFFICIEL (NON DESTRUCTIF)
--
-- Ce fichier ne contient QUE les données de départ du menu. Il est déjà inclus dans
-- supabase.sql (section 21) : vous n'avez besoin de l'exécuter que pour ré-ajouter
-- le menu officiel dans une base existante.
--
-- Les fonctions RPC d'administration sont définies UNIQUEMENT dans supabase.sql
-- (versions sécurisées V5.2). Ne pas les redéfinir ici.
--
-- Les lignes déjà présentes ne sont jamais écrasées (ON CONFLICT DO NOTHING) :
-- les modifications faites dans l'administration sont préservées.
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
