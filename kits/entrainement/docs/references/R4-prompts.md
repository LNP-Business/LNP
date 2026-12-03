# Les prompts du Simulateur (Découverte et Maîtrise de l'offre n'appellent aucun modèle)

> Extrait écrit par `outils/extraire_docs.py` depuis la documentation de LNP ; ne pas modifier à la main.
> Les chemins cités (`app/…`, `web/…`, `supabase/…`) sont ceux du dépôt LNP : voir `docs/03-correspondances.md`
> pour leur place dans le kit. Le code fait foi en cas d'écart.


---

*Source : `docs/replication/11-prompts.md`, « 2. Règles communes »*

## 2. Règles communes

- **Le modèle extrait et cite, le code décide et note.** Aucun prompt de l'analyse d'appel ne demande une note, un niveau ou
  un verdict : le modèle répond à des questions fermées, en JSON, chaque réponse positive appuyée sur une citation exacte
  d'une réplique ; le code vérifie chaque citation (sous-chaîne exacte, bon rôle, bonne phase : Partie C, C3) et calcule
  tout le reste. Même principe pour la qualification (le modèle rapporte des faits, `qualification_lnp.py` décide) et pour
  la grille du Simulateur (les P2 « collectent des signaux », le moteur d'agrégation `grille/moteur/` note).
- **Les prompts de l'analyse d'appel restent en anglais** : les traduire changerait la lecture du modèle (`CLAUDE.md` du
  dépôt, `call-analysis/lite/README.md`). Le code lit le français des appels (`engine/lnp_callqa/core/lang_fr.py`). Les
  exemples des prompts sont inventés.
- **Les prompts du Simulateur viennent de la source, neutralisés** : copiés mot pour mot du service d'origine, sauf le nom
  de la méthode (« grille d'analyse »), les noms des étapes, les noms de personnes, d'entreprises et de produits des
  exemples ; aucun autre nom d'entreprise que LNP, jamais le mot anglais pour le commercial qui conclut ni pour la
  conclusion d'une vente. Deux tests le contrôlent (§ 11).
- **Les prompts sont versionnés avec le code.** Une modification de prompt est une modification du moteur : elle va avec
  une version de règles (`RULES` de `lite/callqa_lite/engine.py` : `SPIN-1.3`, `GAP-1.5`, `PITCH-2.0`, `OBJ-1.1` ;
  `rules_version` de chaque compétence du moteur de référence), la version du moteur (`LITE_VERSION = "callqa-lite-1.1"`,
  gardée dans `crm_ca_jobs.engine_version`), la version de la qualification (`PROMPT_VERSION =
  "lnp-sql-v2.3-2026-11-21"`, `RULES_VERSION = "qualification_lnp-v2.3"`, gardées dans `crm_lead_qualifications`), le
  référentiel du Simulateur (`referentiel-version.ts`). Chaque appel au modèle de l'analyse garde l'empreinte de son prompt
  (`prompt_hash`, 16 caractères du SHA-256 de `system + prompt`) dans `crm_ca_audit`.
- **Après un changement de prompt ou de règle, les analyses gardées sont à relancer** (C8, chapitre 09, § 16) : une note
  d'une version ne se compare jamais à une note d'une autre.
- **Ne jamais régler un prompt sur les appels de contrôle** (C7) : le jeu de référence a des appels `tuning` (pour trouver
  et corriger) et `control` (jamais regardés pendant un réglage ; ils disent si la correction se généralise).
- Une réponse qui n'est pas un JSON valide est redemandée **une fois** avec l'erreur (analyse d'appel et qualification), ou
  jusqu'à trois fois (offres, miroir du Simulateur) ; la grille du Simulateur ne redemande pas.


---

*Source : `docs/replication/11-prompts.md`, « 7. Simulateur »*

## 7. Simulateur

Client : `supabase/functions/_shared/simulateur/llm.ts`. `appeler` (réponse entière) et `diffuser` (flux) n'envoient pas de
température et coupent la réflexion (`sansReflexion` : Sonnet `thinking: between_tools` + effort `low`, Haiku `thinking:
disabled`, Opus effort `low`) ; `appeler` met la consigne système en cache sauf `cacheSystem: false` et refait deux essais
sur `429` / `5xx`.

### 7.1 Le prospect

| Fichier | Quand | Modèle · `max_tokens` | Entrée | Sortie attendue | Lu par |
|---|---|---|---|---|---|
| `build-gated-prompt.ts › buildGatedDiagnosticPrompt` | chaque réplique du commercial, modes `diagnostic` et `full` (phase diagnostic) | `crm_sim_config.claude_model` si dans `MODELES_PROSPECT` (Sonnet, Haiku, Opus), sinon `claude-sonnet-5-5` · 900 · en flux | système (mis en cache) assemblé à chaque tour depuis le prospect (`crm_sim_personas.full_persona_data`), l'offre (`crm_sim_offers.data`), l'état du moteur (confiance, contenus débloqués, résistance), `RÈGLES DE RÉPONSE` (longueurs mesurées sur les vrais appels R1), `LOQUACITE`, `PCM_BLOCS` (`pcm-blocs.ts`), le bloc « AUJOURD'HUI » de la variante (`variantes.ts › blocVariante`) ; messages : la conversation (commercial = `user`, prospect = `assistant`), 60 au plus (`fenetreGlissante`), l'avant-dernier mis en cache | du texte : la réponse parlée du prospect, sans didascalie | `routes.ts` (`crm_sim_messages`, `simulation_state`) ; à la voix, `voix.ts` la prépare pour ElevenLabs |
| `build-gated-objections-prompt.ts › buildGatedObjectionsPrompt` | mode `objections`, et la phase objections du mode `full` | idem | idem, avec l'état des objections (objection active, résistance, tours) | idem | idem |
| `build-gated-full-prompt.ts` | mode `full` | idem | choisit l'un des deux gabarits selon la phase | idem | idem |
| `prospect.ts › consignesProspect` (repli) | une offre introuvable | idem | « Tu es <nom>, un prospect. Profil : … » | idem | idem |

À la voix, la réponse est redemandée jusqu'à deux fois si elle fait moins de 10 caractères, et les analyses de signaux
tournent pendant la réponse (le prospect répond avec l'état du tour d'avant). Les premières répliques du prospect
(`buildFirstMessage`, `buildObjectionsFirstMessage`) sont écrites par le code, sans modèle.

### 7.2 Les analyses de signaux, tour par tour

Toutes par `prospect.ts › appelRapide` : `claude-haiku-5-5` (`MODELE_RAPIDE`), `max_tokens` 300, consigne système mise en
cache, un échec a toujours un repli (jamais d'erreur à l'écran). Usage compté sous `usage.signaux`.

| Prompt (système · message) | Quand | Sortie attendue (JSON compact) | Lu par |
|---|---|---|---|
| `haiku-commercial-quality.ts` : `HAIKU_A_SYSTEM` · `buildHaikuAInput` | chaque réplique en phase diagnostic, en parallèle du suivant | `{"cq", "r", "e", "dr", "f", "rp", "pd", "pc"?}` (qualité, reformulation, empathie, type de réplique, présentation détectée) | `etat/haiku-diagnostic-mapper.ts`, `simulation-state-manager.ts` (confiance, passage aux objections) |
| `haiku-signal-extractor.ts` : `HAIKU_SIGNAL_EXTRACTOR_SYSTEM` · `buildHaikuSignalExtractorInput` | idem | `{"qt", "qd", "ph", "rv", "sy", "gp", "eg", "vl", "f"}` (type de question, profondeur, contenus révélés) | `etat/haiku-c-postprocess.ts`, `applyHaikuCResult` |
| `haiku-objection-handler.ts` : `HAIKU_OBJECTION_HANDLER_SYSTEM` · `buildHaikuObjectionHandlerInput` | chaque réplique en phase objections | `{"od", "ot", "ac", "is", "ch", "ug", "us", "at", "f", "ao"}` | `etat/haiku-objection-mapper.ts`, `objection-resistance-engine.ts` |
| `haiku-pcm-scorer.ts` : `HAIKU_PCM_SCORER_SYSTEM` · `buildHaikuPcmScorerInput` | une présentation détectée, si le prospect a un type PCM | `{"score": 0 à 10}` | `scorePitchPcm` → résistance initiale des objections |
| `prospect.ts › verdictConclusion` (système et message écrits dans la fonction) | quand le moteur d'état juge le prospect prêt à décider | une phrase à la première personne (« tu y vas ou pas ? ») | `simulation_state.verdictConclusion` |

### 7.3 La grille d'analyse de fin d'appel

`grille/pipeline.ts › analyserGrille`, lancée par `POST simulations/:id/end` (en arrière-plan, plafond quotidien
`crm_sim_config.daily_analysis_limit`, reprise par `balayer` toutes les 10 minutes). Les prompts sont dans
`grille/prompts.ts`, **dans le message de la personne, sans consigne système** ; emplacements `{{…}}` remplis par
`remplir` (chacun doit être présent, vérifié au chargement par `EMPLACEMENTS_ATTENDUS`). JSON lu du premier `{` au dernier
`}`, sans nouvel essai. Le prétraitement (`pretraitement.ts`) rejette un format inconnu ou un seul interlocuteur **avant**
tout prompt.

| Constante | Étape · quand | Modèle · `max_tokens` | Emplacements | Sortie attendue | Lu par |
|---|---|---|---|---|---|
| `P1_SEGMENTATION` | P1 · toujours (échec bloquant) | `claude-haiku-5-5` · 8 192 | `TRANSCRIPT`, `CONTEXTE` (vide, sauf mode objections : `contexteSimulationObjections`) | `SortieP1` : segments C, L, E, A, R et leurs bornes, moments, objections, issue | `moteur/moteur.ts › agreger` |
| `P2_CONNEXION`, `P2_ECOUTE`, `P2_EXPOSITION`, `P2_RESOLUTION` | P2-C, P2-L, P2-E, P2-R en parallèle (mode objections : P2-R seul) | `claude-haiku-5-5` · 4 096 | `TRANSCRIPT`, le segment (`SEGMENT_C`…), `MOMENTS` (C, E), `OBJECTIONS` et `CONTEXTE` (R) | les signaux de l'étape (`Collecte.c`, `.l`, `.e`, `.r`) | `agreger` |
| `P2_ALIGNEMENT` | P2-A, après P2-E | `claude-haiku-5-5` · 4 096 | `TRANSCRIPT`, `SEGMENTS`, `MOMENTS`, `GAP` (l'écart `e1` de P2-E) | `Collecte.a` | `agreger` |
| `P3_VERIFICATEUR` | P3 · après la collecte (échec → aucune contestation) | `claude-sonnet-5-5` · 4 096 | `TRANSCRIPT`, `COLLECTE`, `SEGMENTATION` | `SortieVerifieur.signaux_contestes` | `agreger` |
| `P4_EXERCICE` | P4 · la cible choisie par le code (`choisirCibleDrill`) | `claude-haiku-5-5` · 2 048 | `CIBLE`, `VERBATIMS` (5 au plus) | `{titre, duree_estimee (1min, 2min, 3min), contexte, consigne, exemple_reponse}` | `redigerDrill` → `result.drill` |
| `MIROIR_SYSTEME` (système, non mis en cache) + `messageMiroir` | le retour d'expérience de la personne (`POST analyses/:id/aar`), ou à la fin de l'analyse s'il est déjà là ; 3 essais | `claude-sonnet-5-5` · 16 384 | transcription, notes des cinq dimensions, point fort et faible, les quatre réponses de la personne | `{"miroir": {moment_bien_gere, moment_difficile, ce_que_je_referais, niveau}}` | `calculerMiroir` → `crm_sim_analyses.miroir` |

Sorties gardées dans `crm_sim_analyses` (`raw` : P1, collecte, vérification, mesures ; `result` ; `cost` par prompt) :
`rejouerMoteur` rejoue le moteur sans modèle. `realisme.ts` (mesure de réalisme) est un calcul, sans prompt.

### 7.4 Les offres et les prospects générés

Source : les `.md` de `_shared/simulateur/prompts/` ; `prompts.ts` est **généré** (les fonctions Edge sont empaquetées, un
fichier lu au démarrage ne se déploie pas toujours) : après chaque changement d'un `.md`, lancer
`node supabase/functions/_shared/simulateur/prompts/build.mjs` (il exige 10 modules d'extraction et découpe les deux
consignes de prospects en `SYSTEM PROMPT` / `USER PROMPT TEMPLATE`). Appels de `offres.ts`, tous en `claude-sonnet-5-5`
(`MODELE_OFFRES`, écrit dans le code), administrateurs seulement, en tâche de fond après `POST offres`, `POST
offres/:id/reanalyser` ou `POST offres/:id/prospects`.

| Fichier | Quand | `max_tokens` · essais | Entrée | Sortie attendue | Lu par |
|---|---|---|---|---|---|
| `extraction-1-identity.md` … `extraction-10-content-for-simulation.md` (10 modules : identité, proposition de valeur, public, structure, prix, preuve sociale, objections courantes, parcours d'achat, contexte de vente, contenu pour la simulation) | les 10 en parallèle sur le texte des sources (site, PDF, texte collé) | 4 096 · 3 | le module entier comme message, `${content}` = les sources ; pas de consigne système | un JSON par module, avec `_meta` (`confidence`, `source` explicite ou déduite, `needs_review`) | `extraire` → `crm_sim_offers.data` (et `extraction_summary`) ; modules critiques : 1, 2, 3, 5, 7, 10 |
| `persona-matrix.md` | après l'extraction | 2 000 · 3 | système + message (`${offerData}`, `${targetAudience}`) | `{"personas": [6 lignes : prénom, genre, âge, ville, métier, conscience, difficulté…]}` | `genererProspects` |
| `persona-complete.md` | un appel par ligne de la matrice, en parallèle | 8 000 · 3 | système + message, 27 emplacements `${…}` (offre, prix, fondateur, témoignages, chiffres clés, objections typiques, ligne de la matrice) | le prospect complet (`id`, `identite`, `objections`, douleurs, style, briefing…) | `calculerEcarts` → `crm_sim_personas.full_persona_data` |


---

*Source : `docs/replication/11-prompts.md`, « 12. Modifier un prompt »*

## 12. Modifier un prompt

**Analyse d'appel et qualification**

1. Lire `call-analysis/CLAUDE.md` et la règle concernée de `call-analysis/docs/methodology/` : le prompt applique une règle,
   il ne la crée pas. Un changement de règle se fait dans le même changement dans la méthodologie, le moteur, les tests (et
   le mémo concerné).
2. Modifier le `.md` **en anglais**, garder le schéma JSON, ne jamais demander une note, un niveau ni un verdict, garder les
   emplacements (`{window}`, `{units}`…, `{{date_appel}}`…). Exemples inventés seulement, aucune transcription.
3. Ajouter ou adapter un test du moteur allégé ou de référence (réponse simulée de la nouvelle forme).
4. Mesurer sur les appels `tuning` seulement (`qa_run.py --split tuning --mode live`), puis lire les appels `control`
   **sans rien régler dessus** (C7). Comparer au rapport précédent : justesse, reproductibilité, coût.
5. Monter la version : la règle (`RULES` de `engine.py` ou `rules_version` de la compétence), `LITE_VERSION` si la chaîne
   change, `PROMPT_VERSION` de la qualification ; documenter dans `lite/README.md` ou `qualification/README.md`.
6. Après accord de Romain sur la PR et le déploiement, relancer les analyses gardées (C8, chapitre 09, § 16), R1 avant R2.

**Simulateur**

1. Prospect et analyses de signaux : modifier le `.ts` concerné ; garder le français, aucun nom d'entreprise autre que LNP,
   jamais le mot anglais pour le commercial qui conclut.
2. Offres et prospects : modifier le `.md`, puis relancer `prompts/build.mjs` et livrer le `prompts.ts` régénéré avec lui.
3. Grille : modifier `grille/prompts.ts` en gardant chaque emplacement `{{…}}` de `EMPLACEMENTS_ATTENDUS` (le chargement
   échoue sinon) ; une nouvelle version de la grille va avec `referentiel-version.ts` et `docs/crm/20-simulateur.md`.
4. Lancer `deno test --allow-env --allow-read supabase/tests` ; déployer la fonction `simulateur`
   (`.github/workflows/crm-functions.yml`).

Dans tous les cas : ne jamais coller une clé ni une transcription réelle dans un prompt, un test ou une conversation.
