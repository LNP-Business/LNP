# 01 · Architecture et contrat

## 1. Vue d'ensemble

```
navigateur
  hote/index.html + hote.js            ← la coquille de LNP : barre latérale, titre, « Mode d'emploi », connexion
    ├─ cadre Découverte          (ecrans/decouverte.html)
    ├─ cadre Maîtrise de l'offre (ecrans/maitrise-offre.html)
    ├─ cadre Simulateur          (ecrans/simulateur.html)
    ├─ cadre Mes résultats       (ecrans/mes-resultats.html)
    └─ cadre Entraînement de l'équipe (ecrans/suivi-commerciaux.html, administrateurs)
         │  window.parent.claude.use("user" | "crm" | "simulateur")
         ▼
Supabase
  Auth (e-mail et mot de passe, sur invitation)
  Postgres : members, crm_members, crm_training_results, crm_academy_progress, crm_sim_* (+ le schéma CRM complet)
  Fonction Edge simulateur ──► API Anthropic (prospect, analyses, offres) ; ElevenLabs (voix, facultatif)
  pg_cron : crm-simulateur-balayer toutes les 10 min (analyses en attente)
```

Chaque écran est un **document HTML autonome**, chargé dans un cadre (`iframe` en `srcdoc`), exactement comme dans LNP où ces
documents sont inscrits dans `app/lnp.html` (`LNP_TRAINING_DOC`, `LNP_ACADEMIE_DOC`, `LNP_SIMULATEUR_DOC`, `LNP_RESULTATS_DOC`,
`LNP_SUIVI_DOC`). Les documents ne connaissent ni Supabase ni l'adresse du projet : ils demandent tout à la page qui les
contient, par `window.parent.claude`. C'est ce contrat que `hote.js` reproduit ; le code des écrans n'est pas modifié.

## 2. Le contrat entre la page et les écrans

`hote.js` définit `window.claude`, recopié de `web/public/lnp-web.js` (mêmes noms, même comportement) :

| Appel | Rend | Qui s'en sert |
|---|---|---|
| `claude.web` | `true` : les écrans savent qu'ils tournent en ligne (sinon ils passent en aperçu hors ligne, résultats gardés sur l'appareil) | tous |
| `claude.use("user")` | `{ id(), me(), isOwner(), canEdit(), can("data.write"), profiles(ids) }` ; administrateur = rôle `admin` de `members` | Maîtrise de l'offre (Formateur), Simulateur |
| `claude.use("crm")` | `{ from(table), rpc(fn, args), me(), subscribe(tables, fn) }`, limité aux tables et fonctions `crm_*`, avec le jeton de la personne (les règles d'accès aux lignes s'appliquent) | tous |
| `claude.use("simulateur")` | `{ url, token(), fetch(route, init) }` : appelle `<projet>/functions/v1/simulateur/<route>` avec `Authorization: Bearer <jeton de la personne>` et `apikey` | Simulateur |

Les écrans envoient aussi `postMessage({ lnp: "scrim", on })` quand ils ouvrent une fenêtre : la page grise alors sa barre
latérale, comme LNP.

Ce que lit et écrit chaque écran :

| Écran | Lit | Écrit |
|---|---|---|
| Découverte | `crm_training_results` (ses coups et lettres) | `crm_training_results` (`module` `coup` ou `lettre`, `mode` `regles`) |
| Maîtrise de l'offre | `crm_academy_progress` ; Formateur : celles de l'équipe et `crm_members` | `crm_academy_progress` (meilleure note par cas), `crm_training_results` (`academie`, `auto`) |
| Mes résultats | `crm_training_dashboard(p_days)` | rien |
| Entraînement de l'équipe | `crm_training_dashboard(p_days)` (toute l'équipe si administrateur) | rien |
| Simulateur | `crm_sim_config`, `crm_sim_offers`, `crm_sim_personas`, `crm_sim_history()` | tout le reste par la fonction `simulateur` (simulations, messages, analyses, offres, prospects, réglages) |

## 3. Rôles et accès

- `public.members.role` : `admin`, `member` ou `viewer`. Le déclencheur `members_to_crm` (migration 011) crée la ligne
  `crm_members` (admin → `admin`, member → `sales_lead`, viewer → `viewer`). `crm_role()` la lit : c'est elle qui ouvre les
  lignes (RLS) et qui fait l'administrateur du Simulateur.
- Écrans ouverts (`accessOf` dans `hote.js`, mêmes règles que `web/api/_screens.js` et `web/api/me.js` de LNP) : sans liste
  `app_metadata.screens`, Découverte, Maîtrise de l'offre et Simulateur ; « Mes résultats » s'ouvre avec n'importe lequel ;
  « Entraînement de l'équipe » est réservé aux administrateurs. Une adresse `#suivi` ouverte par un non-administrateur ramène
  au premier écran permis.
- Une personne sans ligne `members` voit « Pas encore d’accès » après la connexion ; une personne sans écran ouvert, « Aucun écran
  ouvert pour l’instant ».

## 4. Pourquoi tout le schéma du CRM

`crm_training_dashboard` met, à côté de l'entraînement de chaque commercial, ses chiffres de vente (appels, R1 tenus, ventes,
CA signé, encaissé : colonnes d'« Entraînement de l'équipe ») ; il lit pour cela `crm_sales_cockpit_window`, donc les cycles,
appels, ventes, paiements, personnes et événements du CRM. Un schéma réduit à la main divergerait de LNP à la première
migration ; le kit applique donc les 62 migrations telles quelles. Sur un projet sans données de vente, ces colonnes valent 0.
Les tâches planifiées qui appellent les autres fonctions du CRM (imports, alertes) sont retirées par
`base/configuration-entrainement.sql`.

## 5. La fonction `simulateur`

Point d'entrée `supabase/functions/simulateur/index.ts`, routes `_shared/simulateur/routes.ts`. Elle vérifie elle-même le jeton
de la personne (membre actif de `crm_members`), d'où `verify_jwt = false` au déploiement. Le prospect, l'analyse de fin d'appel
(grille sur 100, cinq dimensions), la mesure de réalisme, les variantes du jour, la création des offres et des six prospects :
`docs/references/R3-fonction-simulateur.md`. Les prompts : `docs/references/R4-prompts.md` et les fichiers de
`_shared/simulateur/prompts/`, `_shared/simulateur/grille/prompts.ts`, `_shared/simulateur/build-gated-*.ts`.

## 6. Ce qui est identique, ce qui ne l'est pas

| Élément | Dans le kit |
|---|---|
| Les cinq documents des écrans | Identiques à l'octet (`assembler.py --verifier`) |
| Barre latérale, logo, en-tête, bouton « i » et textes des « Mode d'emploi » | Repris de `app/lnp.html` par `outils/extraire_coquille.py` |
| Fenêtre de connexion, mot de passe à choisir après une invitation | Mêmes textes et mêmes styles que `lnp-web.js` (logo « LNP Entraînement ») |
| `window.claude` | Recopié de `lnp-web.js` |
| Schéma, droits, fonctions SQL | Les 62 migrations de LNP |
| Fonction `simulateur`, prompts, tests | Le code de LNP, sans modification |
| Configuration du Simulateur | Relevé de la production du 28 novembre 2026 |
| Bas de la barre latérale | « Se déconnecter » au lieu de « Paramètres » (seule différence voulue) |
| Autres écrans de LNP (Cockpit, Cycle de vente, Leads, Paramètres) | Absents |
| Données | Aucune : ni résultats, ni simulations, ni personnes de LNP |
