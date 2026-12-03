# La fonction Edge `simulateur` : routes, modèle, voix, tâche planifiée, tests

> Extrait écrit par `outils/extraire_docs.py` depuis la documentation de LNP ; ne pas modifier à la main.
> Les chemins cités (`app/…`, `web/…`, `supabase/…`) sont ceux du dépôt LNP : voir `docs/03-correspondances.md`
> pour leur place dans le kit. Le code fait foi en cas d'écart.


---

*Source : `docs/replication/04-integrations-et-fonctions.md`, « 10. `simulateur` »*

## 10. `simulateur` (Entraînement › Simulateur)

Spécification : `docs/crm/20-simulateur.md` ; écran : chapitre 02 ; tables `crm_sim_*` : chapitre 03 (migrations 057, 058, 061).
Point d'entrée `supabase/functions/simulateur/index.ts`, routes `_shared/simulateur/routes.ts › app(deps)`, offres
`_shared/simulateur/offres.ts › routesOffres`, analyse de fin d'appel `_shared/simulateur/grille/index.ts › creerAnalyse`, voix
`_shared/simulateur/voix.ts › elevenLabs`. La page l'appelle par `window.claude.use("simulateur")` (`web/public/lnp-web.js`,
chapitre 05), toujours avec le jeton de la personne.

### 10.1 Accès et base

- `OPTIONS` → `200 ok` ; CORS `Access-Control-Allow-Origin: *`, en-têtes `authorization, x-client-info, apikey, content-type`,
  méthodes `GET, POST, PUT, PATCH, DELETE, OPTIONS`.
- Le chemin après `/simulateur/` donne la route. Jeton : `Authorization: Bearer <jeton>` ; pour `POST simulations/:id/end`, un
  corps `{beacon: true, token}` le remplace (fin envoyée par `sendBeacon` quand la page se ferme).
- `auth(jeton)` : la clé de service (`SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_SECRET_KEY`) agit en administrateur ; sinon
  `appelant` (`base.ts`) : `GET <SUPABASE_URL>/auth/v1/user` avec le jeton, puis la ligne `crm_members` (`role`, `active`) : sans
  rôle actif → `401 Non authentifié`. `admin` = rôle CRM `admin`.
- Une simulation n'est lisible et modifiable que par la personne qui l'a lancée, ou par un administrateur (`403`).
- La base est lue et écrite avec la clé de service par PostgREST (`dbRest`, filtres d'égalité seulement).
- Les erreurs du flux sont rendues en codes (`codeErreurFlux`) : `SCENARIO_UNAVAILABLE`, `PROVIDER_UNAVAILABLE`, `SESSION_EXPIRED`,
  `RESPONSE_FAILED`, `STREAM_INCOMPLETE` ; l'écran les traduit.

### 10.2 Routes

| Route | Qui | Effet |
|---|---|---|
| `POST balayer` | Aucune authentification (tâche `crm-simulateur-balayer`) | Comme `analyses/reprendre`, en administrateur : une analyse `processing` sans nouvelle depuis 30 min passe `failed` (« Analyse interrompue »), puis 5 analyses `deferred` au plus (les plus anciennes) repartent |
| `GET moi` | Membre | `{id, email, role, admin, voixElevenLabs, voix, config}` |
| `PUT config` | Administrateur | Réglages `crm_sim_config` (ligne `id = 1`) : `claude_model` ∈ `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-opus-5-5` ; `eleven_labs_stability` et `eleven_labs_style` 0 à 1 ; `eleven_labs_speed` 0,7 à 1,2 ; `silence_timeout_ms` 300 à 5000 ; `daily_analysis_limit` 0 à 1000 ; `voice_mode_enabled` ; `eleven_labs_model_id` |
| `POST tts` | Membre | `{text (1 à 1500), voiceId}` → flux `audio/mpeg` d'ElevenLabs ; sans clé ou voix coupée → `{fallback: "speechSynthesis", speed}` (le navigateur parle) ; texte trop court → `204` |
| `POST simulations` | Membre | Lance une simulation : `personaId` obligatoire, `simulationMode` ∈ `full`, `diagnostic`, `objections` (défaut `full`) ; tire la variante du jour (`variantes.ts`) ; écrit la simulation et la première réplique du prospect |
| `DELETE simulations/:id` | Propriétaire ou administrateur | Supprime la simulation |
| `POST simulations/:id/messages` | Idem | Une réplique du commercial ; la réponse du prospect arrive en flux (`text/event-stream`) ; une erreur du modèle retire la réplique du commercial |
| `DELETE simulations/:id/messages/undo` | Idem | Retire le dernier échange |
| `POST simulations/:id/voix` | Idem | Un tour à la voix (flux ; texte nettoyé pour la voix) |
| `POST simulations/:id/end` | Idem | Termine (`completed`, durée, mesure de réalisme `mesurerRealisme` gardée dans `usage.realisme`) puis lance l'analyse, sauf `skipAnalysis` ou fin par beacon |
| `POST simulations/:id/feedback` | Propriétaire | Note 1 à 5 et commentaire (2 000 caractères au plus), une seule fois (`409`) |
| `POST analyses/:id/aar` | Propriétaire ou administrateur | Le retour d'expérience de la personne (`aar`) et son miroir |
| `POST analyses/reprendre` | Administrateur | Idem que `balayer` |
| `POST offres` | Administrateur | Crée une offre depuis un texte, une adresse de site ou des PDF (10 au plus par envoi, 20 Mo chacun) ; répond `202` (`extracting`), extraction puis 6 prospects en tâche de fond (`generating` → `ready`, ou `failed`) |
| `POST offres/:id/prospects` | Administrateur | Régénère les 6 prospects (les anciens sont effacés) |
| `POST offres/:id/reanalyser` | Administrateur | Relit les sources sans toucher aux prospects |
| `PATCH offres/:id` | Administrateur | `{archived}` |
| `DELETE offres/:id` | Administrateur | Supprime l'offre et ses prospects |
| `PATCH personas/:id` | Administrateur | `active`, `voice_id`, `difficulty` (`moyen`, `difficile`, `expert`), `loquacite` (`bref`, `moyen`, `bavard`) |
| `DELETE personas/:id` | Administrateur | Supprime le prospect |
| autre | — | `404 Route inconnue` ; exception → `500 Erreur du simulateur` |

L'historique des simulations est lu par la page avec la fonction SQL `crm_sim_history(p_user, p_limit)` (057, redéfinie en 061),
pas par cette fonction Edge.

### 10.3 Modèles et services appelés

| Usage | Modèle ou service | Fichier |
|---|---|---|
| La voix du prospect | `crm_sim_config.claude_model`, défaut `claude-sonnet-5-5` (`MODELE_PROSPECT`) ; réflexion coupée (`sansReflexion`) | `llm.ts`, `routes.ts` |
| Les analyses de signaux, tour par tour | `claude-haiku-5-5` (`MODELE_RAPIDE`) | `prospect.ts` |
| L'analyse de fin d'appel (grille sur 100) | P1 segmentation, P2-C, P2-L, P2-E, P2-R, P2-A, P4 exercice : `claude-haiku-5-5` ; P3 vérificateur : `claude-sonnet-5-5` | `grille/pipeline.ts` |
| Les offres et les prospects générés | `claude-sonnet-5-5` (`MODELE_OFFRES`) | `offres.ts` |
| Voix (facultatif) | ElevenLabs `POST https://api.elevenlabs.io/v1/text-to-speech/<voix>/stream`, en-tête `xi-api-key`, modèle `eleven_flash_v2_5` par défaut, une nouvelle tentative sur 429 / 5xx | `voix.ts` |
| Lecture d'un site pour une offre | Lecteur de pages externe `https://r.jina.ai/<adresse>` (sans clé), borné dans le temps ; PDF lus par la bibliothèque `unpdf` | `offres.ts` |

Toutes les requêtes à Anthropic vont à `https://api.anthropic.com/v1/messages` avec `ANTHROPIC_API_KEY`, sans `temperature`, les
consignes système marquées pour le cache. Les consignes envoyées au modèle viennent de `_shared/simulateur/prompts/` (offres et
prospects, construites par `prompts/build.mjs` en `prompts.ts`) et `grille/prompts.ts`.

Analyse de fin d'appel (`creerAnalyse`) : une ligne `crm_sim_analyses` par simulation ; type d'appel `R1` (mode `full`),
`diagnostic` ou `objections` (phase R seule ramenée sur 100, depuis le 2026-11-15) ; conversation trop courte ou à un seul
interlocuteur → refusée avec la raison ; plafond quotidien `crm_sim_config.daily_analysis_limit` (défaut 10) par jour
d'Europe/Paris, compté dans `cost.lances` : au-delà, l'analyse est `deferred` et reprise par `balayer` ; chaîne en arrière-plan
(`EdgeRuntime.waitUntil`) ; sans nouvelle depuis 30 min → `failed` à la reprise suivante.

---


---

*Source : `docs/crm/20-simulateur.md`, « 20 · Entraînement › Simulateur »*

# 20 · Entraînement › Simulateur

Le simulateur d'appel de vente de LNP (Romain, 2026-11-11) : un prospect joué par Claude, en texte ou à la voix, que le commercial
doit faire avancer de la découverte jusqu'à la décision. Il reprend, fonctionnalité par fonctionnalité, le simulateur décrit par le
kit de réplication fourni (documentation et code source), adapté à LNP : français partout, charte LNP, données dans Supabase, aucun
nom d'une autre entreprise, jamais « closer ».

## 1. Ce que voit la personne

Barre latérale › Entraînement › **Simulateur** (clé d'accès `simulateur`, Paramètres › Accès ; ouverte à qui a déjà un
entraînement). L'écran (`app/training/simulateur.html`, dans un cadre comme Maîtrise de l'offre) a quatre vues :

- **Nouvelle simulation** : l'entraînement (Appel complet, Diagnostic, Objections), l'offre, le prospect (sa difficulté : Moyen,
  Difficile, Expert, vient du prospect), Texte ou Voix, « Lancer la simulation » ; les appels en cours, à reprendre.
- **L'appel** : la fiche du prospect selon le mode, les 7 étapes et 25 critères à cocher, le minuteur de 45 minutes, la conversation
  en flux, la dictée, « Annuler le dernier échange », la voix mains libres (le prospect parle, on peut lui couper la parole),
  « Terminer ». Fin automatique au bout de 2 heures ; une page fermée termine l'appel sans analyse.
- **Fin d'appel** : la note de la simulation (1 à 5 étoiles), l'auto-analyse en quatre questions, puis l'analyse : une note sur 100,
  cinq dimensions (Connexion, Écoute, Exposition, Alignement, Résolution), chaque point avec sa citation, le point fort, le point
  faible, un exercice, la lecture ligne à ligne, les conditions éliminatoires, le miroir de l'auto-analyse et la progression.
- **Historique** : chaque simulation (filtres, tri, recherche, transcription à télécharger, suppression confirmée) ; les
  administrateurs voient celles de toute l'équipe.
- Administrateurs : **Offres et prospects** (créer une offre depuis un texte, un site ou des PDF ; générer, régénérer, désactiver,
  supprimer les prospects ; leur voix) et **Réglages** (modèle du prospect, voix, silence de fin de tour, plafond quotidien d'analyses).

## 2. Comment ça marche

```
Écran (cadre) ── window.claude.use("crm")         → lecture des tables crm_sim_* (RLS : chacun les siennes, l'admin toutes)
              └─ window.claude.use("simulateur")  → fonction Edge `simulateur` (jeton de la personne)
Fonction Edge `simulateur` (supabase/functions/simulateur)
   ├─ moteur d'état du prospect (_shared/simulateur) : confiance 1-10, conscience 0-10, résistance par objection, difficulté
   ├─ à chaque réplique : 2 analyses de signaux (claude-haiku-5-5), puis la réponse du prospect en flux (claude-sonnet-5-5)
   ├─ voix : un tour de parole par réplique (nombres dits en toutes lettres), la voix ElevenLabs si ELEVENLABS_API_KEY existe,
   │         sinon la voix du navigateur (speechSynthesis) ; la reconnaissance vocale est celle du navigateur (fr-FR)
   ├─ fin : l'analyse (grille/) en arrière-plan, plafond quotidien (heure de Paris), file d'attente relancée toutes les 10 min
   └─ offres (offres.ts) : extraction de l'offre (10 modules), matrice de 6 prospects, 6 prospects complets, voix attribuées
Tables : crm_sim_offers, crm_sim_personas, crm_sim_simulations, crm_sim_messages, crm_sim_feedback, crm_sim_analyses,
         crm_sim_config (057) ; l'offre LNP (058) ; l'historique avec la mesure de réalisme (061).
```

Le prospect ne se livre que si on gagne sa confiance : une bonne question ouverte, une reformulation juste ou de l'empathie la font
monter (plafonnée par tour et par fenêtre de 5 tours, ralentie après une faute) ; un prix annoncé trop tôt, de la pression, une
suite de questions fermées ou une mauvaise écoute la font baisser. Ses douleurs ne sortent qu'à certains seuils de confiance et de
nombre de tours. Quand le commercial présente l'offre, le prospect passe aux objections : chacune a une résistance (de 6 à 9 selon la
difficulté) qui baisse avec la méthode Accueillir, Isoler, Challenger et monte avec la pression ; elle ne peut pas tomber avant un
nombre minimal de tours. Les règles et seuils sont ceux de la source, sans changement (`difficulty-config.ts`, `etat/`), vérifiés par
les 18 tests de caractérisation d'origine (`supabase/tests/simulateur_etat.test.ts`).

## 3. Mise en service

1. Base : `web/supabase/057_crm_simulateur.sql` puis `058_crm_simulateur_offre_lnp.sql` (après accord sur la PR).
2. Fonction : déployée par `.github/workflows/crm-functions.yml` (liste des fonctions) depuis `main`.
3. Secrets des fonctions : `ANTHROPIC_API_KEY` (déjà là pour l'analyse d'appel) ; `ELEVENLABS_API_KEY` facultatif (compte LNP). Les
   4 voix (Hugo, Jérémy, Claire, Jade) sont des voix de la bibliothèque ElevenLabs : les ajouter au compte LNP si elles n'y sont pas.
4. Un administrateur ouvre Simulateur › Offres et prospects et lance « Générer les prospects » sur l'offre LNP.

## 4. Fidèle, adapté, écarté

Fidèle à la source : modes, difficultés, moteur d'état et ses seuils, prompts du prospect et des analyses (verbatim, neutralisés),
fenêtre de 60 messages (30 à l'origine, voir § 5), annulation du dernier échange, fin par la page fermée, plafond et file des analyses, chaîne et moteur de la
grille d'analyse, auto-analyse et miroir, note de la simulation, génération des offres et des prospects, attribution des voix,
textes de l'écran (traduits en français correct quand la source était en anglais ou sans accents).

Adapté (avec raison) :
- modèles actuels (`claude-sonnet-5-5`, `claude-haiku-5-5`) : ceux de la source sont retirés le 2026-11-30 ; pas de température
  (refusée par l'API) ;
- la voix mains libres passait par un agent vocal externe configuré hors du code (non exporté) : elle est refaite dans le navigateur
  (reconnaissance vocale, fin de tour au silence réglable, coupure de parole) avec le même tour de parole côté serveur ;
- les routes vérifient toutes le jeton de la personne (le point d'entrée vocal d'origine n'était pas protégé) ;
- les rôles du transcript de l'analyse sont toujours « COMMERCIAL / PROSPECT » (la source pouvait les inverser) ;
- la difficulté des prospects générés est enregistrée en `moyen` / `difficile` / `expert` (la source enregistrait 2, 4, 5 et
  affichait toujours « Moyen ») ;
- les données de l'offre lues par le prospect (entreprise, promesse, prix, durée, financements) sont remplies (la source ne les
  trouvait jamais et prenait des valeurs par défaut) ;
- l'auto-analyse n'est plus effacée par la fin de l'analyse ; le mode objections démarre sur sa première étape visible.

Écarté (hors simulateur) : Bootcamp, recrutement, pilotage, CRM et analytique de la source, débogage, envoi du rapport par e-mail.

Non vérifié ici : les réponses réelles du modèle et de la voix (aucun appel réel pendant le portage, les tests simulent le modèle),
l'accès aux voix ElevenLabs depuis le compte LNP, les temps de réponse en production.

## 5. Référentiel v0.13 : un prospect qui parle comme dans les vrais appels (Romain, 2026-11-14)

Constat : le prospect simulé parlait très peu (réponses de 5 à 15 mots, aucune question), loin des vrais appels de vente. Les 549 appels
R1 de LNP enregistrés par Fathom de mai à novembre 2026 (10 minutes ou plus) donnent la référence, identique pour les ventes conclues et
perdues :

| Mesure (vrais appels)                         | Valeur                         |
|-----------------------------------------------|--------------------------------|
| Part de parole du prospect                    | 46 % des mots (37 à 56 %)      |
| Répliques par appel                           | 134, dont 67 du prospect       |
| Mots par réponse du prospect                  | 55 en moyenne, 26 en médiane   |
| Réponses du prospect de plus de 80 mots       | 20 % (environ 14 par appel)    |
| Réponses du prospect avec une question        | 1 sur 4 (18 questions par appel) |
| Part de parole au début, pendant la présentation, aux objections | 67 %, 34-38 %, 44-45 % |

Ce qui change (`VERSION_REFERENTIEL_SIMULATION = "v0.13"`, gardé sur chaque simulation) :
- **Longueurs calibrées** (`build-gated-prompt.ts`, `build-gated-objections-prompt.ts`) : 55 mots par réponse en moyenne ; au début
  le prospect raconte sa situation (80 à 200 mots) ; question fermée 5 à 15 mots, factuelle 20 à 50, ouverte 30 à 80, profonde 100 à
  250 ; pendant la présentation 10 à 40 ; objections 30 à 80, un récit de 100 à 200 quand le commercial creuse.
- **Des questions** : environ une réponse sur quatre en contient une (pratique, sur l'offre, sur le commercial) ; l'ancienne
  interdiction (« tu ne poses jamais de question ») est retirée.
- **La difficulté joue sur le contenu, plus sur la longueur** : un prospect fermé parle autant mais ne livre rien d'utile (vague,
  généralités, digressions) ; les plafonds « MAX 20 mots », « MAX 2 phrases » des blocs de confiance, de difficulté et PCM sont
  retirés. Un prospect difficile se contredit une fois dans l'appel, un expert deux fois (116 contradictions relevées sur 71 vrais
  appels qualifiés).
- **Loquacité** (`persona.loquacite` : bref, moyen, bavard) : attribuée à la génération (deux bavards, trois moyens, un bref sur six),
  modifiable par un administrateur dans le tableau des prospects (`PATCH personas/:id {loquacite}`). Les prospects déjà générés sont
  « moyen » tant qu'on ne les change pas.
- **Ce que le prospect sait de l'offre** : les sections `prospect_already_knows`, `prospect_unclear_about` et les mots des prospects
  de l'extraction de l'offre entrent dans le prompt (avant, le prospect ne savait rien de l'offre et ne pouvait pas poser de question
  dessus).
- **Style oral** en texte aussi (hésitations, phrases qui repartent), pas de didascalie.
- `maxTokens` 900 (300 avant), fenêtre d'historique 60 messages (30 avant) pour tenir un appel de 130 répliques.
- **Après le rejeu à la main** (`simulations/2026-11-14-camille-v0.13-option-B.md`, réalisme 80, seul écart : 43 % de réponses avec
  une question) : le quota de questions passe à « une réponse sur quatre ou cinq, jamais deux de suite, deux réponses sans question
  après une question sur l'offre », et les questions de l'offre et du style du prospect comptent dedans ; les faits de famille
  (conjoint, enfant, projet, horaires) peuvent venir à confiance basse comme chez un vrai prospect, seul ce que ça leur coûte reste
  verrouillé ; les derniers plafonds en mots hérités de la source (objectif « une phrase, pas plus », ancienneté et disponibilité
  « 5 mots max », synthèse « 5-10 mots », réactions à l'écart « 5-15 mots ») deviennent des fourchettes de 10 à 40 mots avec un
  repère concret.
- **Plus de résistance par défaut** : sans analyse de signaux (mode voix, où elle n'est pas faite ; premier tour ; Haiku en échec), le
  prospect recevait à chaque tour « le commercial vient de poser une question faible » et répondait à côté (`getResistanceBehavior`).
  Trouvé en rejouant un appel à la main (`simulations/2026-11-14-camille-v0.13-option-B.md`) ; corrigé.
- **Mesure de réalisme** (`realisme.ts`) : à la fin de chaque simulation, les quatre mesures ci-dessus sont calculées sur la
  conversation et comparées aux cibles ; une note sur 100 et les écarts en français sont gardés dans `crm_sim_simulations.usage.realisme`
  et rendus par `crm_sim_history` (061). L'historique affiche « réalisme N % », la page de résultat une carte « Réalisme de la
  simulation » (cette simulation contre les vrais appels). Les simulations d'avant v0.13 n'ont pas de mesure.

Tests : `supabase/tests/simulateur_realisme.test.ts` (mesure, prompts), `web/supabase/tests/simulateur_test.sql` (historique),
`app/training/simulateur_test.js` (colonne Loquacité, réalisme à l'écran). Non vérifié ici : le comportement réel du modèle avec les
nouvelles consignes ; la mesure de réalisme des premières simulations en production dira si les cibles sont atteintes.

## 6. Le mode Objections est analysé (Romain, 2026-11-15)

Jusqu'ici le mode Objections rendait l'échange sans note. Il passe par la même grille, avec un gabarit « objections »
(`TEMPLATES.objections`, `typeAppelDuMode("objections")`) :
- seule la phase R est notée (R1 accueil, R2 isolement, R3 clarification, R4 retour à la douleur, R5 demande de décision :
  18 points), ramenée sur 100 ; C, L, E et A sont « hors du périmètre de ce mode de simulation » et sortent du dénominateur ;
- le diagnostic, l'écart et l'offre ont été joués avant le premier tour (briefing du prospect) : le segment L n'est pas exigé,
  12 prises de parole suffisent (20 pour un appel complet), R5 est noté même sans offre dans le transcript, les conditions
  « cadre jamais posé » et « offre présentée avant l'écart » ne se déclenchent pas (`cadre_hors_perimetre_objections`,
  `gap_valide_avant_la_simulation`) ;
- P1 (segmentation) et P2-R (collecte) reçoivent un **contexte** (`{{CONTEXTE}}`, vide pour les autres modes) : le prix qui vient
  d'être annoncé, les segments absents, et les paroles du prospect d'avant le transcript tirées du briefing (situation,
  conséquences, émotion, objectif, écart validé), pour que le retour à la douleur (R4) avec ces mots compte ; le contexte est gardé
  avec une analyse mise en attente (`result.contexte`) et rejoué à la reprise ;
- l'exercice ciblé peut viser chaque geste R (R5, R4, R2, R3, R1), pas seulement la décision ;
- écran : la fenêtre « Terminer l'appel ? » annonce le rapport dans les trois modes ; la page de résultat porte une ligne
  « Mode Objections : noté sur le traitement des objections et la décision ».

Tests : `supabase/tests/simulateur_grille.test.ts` (« objections · … » : gabarit, moteur, contexte, chaîne P1 → R → P3 → P4 et
reprise), `simulateur_routes.test.ts`, `app/training/simulateur_test.js`. Non vérifié ici : la segmentation réelle de Haiku
avec ce contexte sur une vraie simulation.

## 7. La variante du jour : un prospect différent à chaque appel (Romain, 2026-11-15)

Six prospects par offre, c'est vite appris par cœur. À chaque lancement, `variantes.ts` tire au sort ce qui change pour cet
appel et le copie dans `crm_sim_simulations.persona_data.variante` ; le commercial ne le connaît pas avant l'appel (comme dans la
vraie vie), il le découvre dans la page de résultat (« Aujourd'hui, le prospect : … ») et dans l'historique (`crm_sim_history`,
061) :
- **une humeur** (65 % des appels) : manque de temps (25 minutes au lieu de 45), journée épuisante, une formation déjà payée pour
  rien, enthousiasme qui retombe au prix, interruptions, doute sur soi ;
- **un contexte** (50 %) : dans la voiture, en salle des profs, le conjoint à côté qui écoute, dix minutes de retard ;
- **une objection de plus** (60 %), ajoutée aux objections du prospect et traitée par le moteur comme les autres : la collègue
  dont la formation n'a rien donné, attendre septembre, les avis sur Internet, les quatre heures par semaine, « un mois pour
  voir », le statut ;
- **la loquacité** : celle réglée par l'administrateur six fois sur dix, une autre sinon.
Les consignes du prospect reçoivent un bloc « AUJOURD'HUI » (`blocVariante`) dans les deux modes. L'appelant peut refuser la
variante (`variante: false` à la création : tests, démonstrations). Tests : `supabase/tests/simulateur_variantes.test.ts`,
`web/supabase/tests/simulateur_test.sql`, `app/training/simulateur_test.js`.
