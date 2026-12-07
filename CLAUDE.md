@AGENTS.md

# Règles de travail — projet SHAKPOT (nom affiché : NAAN STOP)

Les règles générales de collaboration sont dans `~/.claude/CLAUDE.md` (autonomie maximale, contrôle du PC, gestion des erreurs, protection du projet, compte rendu final). Elles s'appliquent ici. Précisions propres à ce projet :

## Autonomie
- L'utilisateur est débutant : faire soi-même les opérations, y compris dans le navigateur (Chrome, où l'utilisateur est connecté à Supabase, GitHub et Netlify) en prenant le contrôle du PC (captures d'écran + clics + copier-coller via le presse-papier).
- Supabase : le fichier `.env.local` ne contient que la clé publique (anon). Pour exécuter du SQL, utiliser l'éditeur SQL du tableau de bord Supabase dans Chrome (coller le script, cliquer sur Run, confirmer l'avertissement s'il apparaît, lire le résultat à l'écran).
- La traduction automatique de Chrome fait planter le tableau de bord Supabase : elle est désactivée pour supabase.com ; la laisser ainsi.
- Saisie clavier simulée : la touche Verr. Maj peut être active ; préférer le copier-coller via le presse-papier à la frappe.

## Mise en ligne : UNIQUEMENT sur demande explicite
- Ne pas commit, ne pas push sur GitHub et ne pas déclencher de déploiement Netlify tant que l'utilisateur ne le demande pas (« mets-le en ligne », « pousse », etc.).
- Quand c'est demandé : commit clair → push → vérifier le déploiement Netlify (journaux en cas d'échec, corriger soi-même) → donner le lien public vérifié du site.
- Si le schéma de base change, mettre à jour `supabase.sql` (idempotent, non destructif : `ON CONFLICT DO NOTHING`, pas de suppression de données) et l'appliquer dans Supabase, puis relancer `tests_verification_v5.sql`.

## Accès propriétaire (owner) : JAMAIS dans le site
- L'utilisateur revend cette solution à des fast-foods : lui seul gère les comptes owner (création, mot de passe, droits).
- Ne jamais ajouter dans le site de formulaire ou de page permettant de changer mot de passe, email, rôles ou accès owner.
- Ces opérations se font uniquement depuis Supabase (éditeur SQL ; requête enregistrée « OWNER - Changer mot de passe proprietaire »).

## Sécurité
- Ne jamais exposer ni commiter : `.env.local`, clés Supabase, mots de passe, tokens. Ne pas les afficher dans les réponses.
- Ne pas modifier les clés internes de stockage (`shakpot_cart`, `shakpot_*`) : les renommer ferait perdre les paniers des clients.

## Vérifications avant de dire « c'est fait »
- `npx tsc --noEmit` et `npx eslint .` doivent passer ; `npm run build` avant toute mise en ligne.
- Toujours terminer par le compte rendu en 6 points (travail, erreurs, GitHub, Supabase, Netlify, lien du site).
