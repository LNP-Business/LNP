# Tables et fonctions SQL de l'entraînement et du Simulateur

> Extrait écrit par `outils/extraire_docs.py` depuis la documentation de LNP ; ne pas modifier à la main.
> Les chemins cités (`app/…`, `web/…`, `supabase/…`) sont ceux du dépôt LNP : voir `docs/03-correspondances.md`
> pour leur place dans le kit. Le code fait foi en cas d'écart.


---

*Source : `docs/replication/03-base-de-donnees.md`, « 6.1 Deux rôles par personne »*

### 6.1 Deux rôles par personne

| Où | Valeurs | Sert à |
|---|---|---|
| `members.role` (001) | `admin`, `member`, `viewer` | Rôle d'application : écrire `docs`, gérer l'équipe (`/api/team`, administrateurs), accès par écran (`app_metadata.screens`, `web/api/_screens.js`). Lu par `my_role()`. |
| `crm_members.role` (003, 054) | `admin`, `sales_lead`, `sales`, `viewer`, `setter` | Rôle dans le CRM : quelles lignes on lit, quelles RPC on peut appeler. Lu par `crm_role()` (seulement si `active`). |

Correspondance automatique (011, `crm_member_from_team`) à l'arrivée d'un membre : `admin` → `admin`, `viewer` → `viewer`,
toute autre valeur (`member`) → `sales_lead`. Une ligne `crm_members` déjà présente n'est jamais modifiée par ce mécanisme ; les
rôles `sales` (commercial) et `setter` se posent ensuite par `crm_set_member_role` (054, rôle de service, appelée par
`web/api/team.js` : seulement entre `sales`, `setter` et `viewer`, jamais pour un administrateur) ou à la main. Un changement de
`members.role` après coup **ne se répercute pas** sur `crm_members.role` (le déclencheur ne réagit qu'à l'insertion).

Depuis 048, **seul `admin` voit tous les prospects** ; `sales_lead`, `sales` et `viewer` ne voient que les cycles dont ils sont
propriétaires (un `viewer` n'en possède aucun) ; depuis 054, un `setter` voit les personnes dont il est le setter
(`crm_people.setter_id`) et leurs cycles.


---

*Source : `docs/replication/03-base-de-donnees.md`, « 6.2 Fonctions d'aide à la sécurité »*

### 6.2 Fonctions d'aide à la sécurité

Toutes `language sql stable security definer set search_path = public`.

| Fonction | Renvoie | Définition |
|---|---|---|
| `my_role()` (001) | `text` | `members.role` de `auth.uid()`, `null` si la personne n'est pas membre. |
| `crm_role()` (003) | `member_role` | `crm_members.role` de `auth.uid()` si `active`, sinon `null`. |
| `crm_sees_all()` (003, définition finale 048) | `boolean` | `coalesce(crm_role() = 'admin', false)`. Depuis 048 (Romain, 5 novembre 2026), seul un administrateur voit tous les prospects ; commercial, responsable commercial et lecteur ne voient que les cycles dont ils sont propriétaires (avant : tout rôle sauf `sales`). |
| `crm_sets_person(p uuid)` (054) | `boolean` | La personne `p` a `setter_id = auth.uid()`. |
| `crm_owns_cycle(c uuid)` (003, 054) | `boolean` | Le cycle `c` a `owner_id = auth.uid()`, **ou** (054) sa personne a l'appelant pour setter (`crm_sets_person`). |
| `crm_sees_person(p uuid)` (003, 054) | `boolean` | `crm_sees_all()`, ou l'appelant est le setter de `p` (054), ou la personne a un cycle dont l'appelant est propriétaire. |
| `crm_ca_can_read(p_call uuid)` (020) | `boolean` | `crm_role() = 'admin'` ou l'appelant est le **propriétaire** (`owner_id`) du cycle de l'appel. N'utilise pas `crm_owns_cycle` : un setter ne lit pas l'analyse d'appel des leads qu'il suit (alors qu'il peut y ajouter une transcription, §9.7). |
| `crm_person_internal(p_person uuid)` (039) | `boolean` | La personne a un e-mail d'un domaine de `crm_settings.internal_domains` (fiche de test de l'équipe, exclue des chiffres). Retirée à `public` et `anon`. |

`crm_require(p_roles member_role[], p_cycle uuid default null) → crm_members` (004, définition finale 054,
`plpgsql stable security definer`) est le contrôle d'accès de presque toutes les écritures : erreur `42501` « Vous n'êtes pas
membre du CRM » si l'appelant n'a pas de ligne active ; passe si son rôle est dans `p_roles` ; passe aussi pour un `sales` si
`p_cycle` est donné et qu'il en est propriétaire, et (054) pour un `setter` si `p_cycle` est donné et qu'il est le setter de la
personne du cycle ; sinon erreur `42501` « Action non autorisée pour le rôle … ». Un `viewer` n'écrit donc jamais.


---

*Source : `docs/replication/03-base-de-donnees.md`, « 7.2 Équipe du CRM »*

### 7.2 Équipe du CRM

#### `crm_members` (003)

Une ligne par compte qui prend part aux ventes. `member_key` est l'identifiant de membre utilisé partout dans LNP (par exemple
`'sales'` ou `'romain'` dans les commentaires de 003).

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `uuid` | oui | | PK ; FK `members(user_id)` `on delete restrict` |
| `member_key` | `text` | oui | | unique |
| `full_name` | `text` | oui | | |
| `email` | `citext` | oui | | unique |
| `role` | `member_role` | oui | `'sales'` | |
| `lead_id` | `uuid` | non | | FK `crm_members(id)` (responsable d'escalade) |
| `iclosed_email` | `citext` | non | | e-mail du compte iClosed |
| `fathom_email` | `citext` | non | | e-mail d'enregistrement Fathom |
| `whatsapp_number` | `text` | non | | numéro WhatsApp Business de la personne (E.164, `+33612345678`) : rattache ses messages (`crm_events.member_id`) ; index unique partiel `team_members_whatsapp_uq` `where whatsapp_number is not null` ; créée sous ce nom par 003 (une base plus ancienne avait `sendblue_number`, renommée par 052) ; écrite par `crm_set_member_whatsapp` (Paramètres › Compte › Accès de l'équipe) |
| `timezone` | `text` | oui | `'Asia/Dubai'` | |
| `active` | `boolean` | oui | `true` | |
| `created_at` | `timestamptz` | oui | `now()` | |

Déclencheur : `crm_members_take_leads` (015).

#### `crm_sales_team` (019)

Les commerciaux affichés dans le tableau « équipe » du Cockpit commercial et reconnus comme enregistreurs Fathom de ventes (FL-1).
Clé `rep` = clé de membre du CRM, ou partie locale de l'e-mail de l'enregistreur Fathom ou de l'hôte iClosed. Ensemencée avec
`('valentino', 'Valentino')` ; 22 lignes en production. Plusieurs clés d'une même personne (adresses iClosed et Fathom) portent
le même `name` et ne font qu'une ligne du Cockpit (036).

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `rep` | `text` | oui | | PK |
| `name` | `text` | oui | | |
| `added_at` | `timestamptz` | oui | `now()` | |
| `active` | `boolean` | oui | `true` | 039 : un ancien commercial (`false`) n'a plus de ligne au Cockpit, ses enregistrements Fathom restent reconnus (FL-1) et ses cycles comptent dans les totaux |

#### `crm_member_prefs` (031)

Réglages d'écran propres à chaque personne. Clés utilisées : `crm.pipeline.cols` (ordre des colonnes du Pipeline, document du
CRM de `app/lnp.html`) et `salesday.<jour>` (prospects faits, passés ou reportés ce jour-là dans Cycle de vente › « Aujourd'hui »,
`LNP_SB_DOC` de `app/lnp.html` ; avant la fusion du 10 novembre 2026, `app/salesday_module.js`).

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `user_id` | `uuid` | oui | `auth.uid()` | PK (`user_id`, `key`) |
| `key` | `text` | oui | | `check (length(key) between 1 and 80)` |
| `value` | `jsonb` | oui | | |
| `updated_at` | `timestamptz` | oui | `now()` | |


---

*Source : `docs/replication/03-base-de-donnees.md`, « 7.13 Entraînement »*

### 7.13 Entraînement

#### `crm_academy_progress` (049)

L'état de travail de Maîtrise de l'offre (« Académie sales LNP », 100 cas), une ligne par personne, pour le retrouver d'un appareil à
l'autre. Écrite en direct par `app/training/academie.html` (insertion et mise à jour de sa ligne).

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `user_id` | `uuid` | oui | `auth.uid()` | PK ; FK `auth.users(id)` `on delete cascade` |
| `exos` | `jsonb` | oui | `'{}'` | `{"A12": {best, last, tries, mode, answer, answer2, feedback, at}, …}` |
| `updated_at` | `timestamptz` | oui | `now()` | |

#### `crm_academy_corrections` (049)

Prévue pour compter les corrections par Claude (« web/api/academie.js », dit l'en-tête de 049) et limiter les corrections d'affilée.
**Aucun code ne l'écrit** : `web/api/academie.js` n'existe pas et la correction par Claude a été retirée (Romain, 8 novembre 2026 :
la réponse est validée puis auto-corrigée). RLS sans politique.

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `bigint` | oui | identité | PK |
| `user_id` | `uuid` | oui | | FK `auth.users(id)` `on delete cascade` ; index `academy_corrections_user (user_id, created_at desc)` |
| `case_id` | `text` | oui | | |
| `usage` | `jsonb` | non | | jetons |
| `created_at` | `timestamptz` | oui | `now()` | |

#### `crm_training_results` (049)

Un exercice terminé, gardé pour toujours (ajout seulement). Écrite par `app/training/results_log.js` (Découverte : « Le coup
suivant », « La lettre imposée » ; Maîtrise de l'offre) ; lue par « Mes résultats » et « Suivi des commerciaux »
(`app/training/resultats.html` via `crm_training_dashboard`). **Pas de FK vers `auth.users`** : retirer quelqu'un de l'équipe
n'efface jamais ce qu'il a fait. Déclencheurs : `crm_training_results_stamp` (l'heure du serveur, jamais celle de la page),
`crm_training_results_keep` et `crm_training_results_keep_all` (§10).

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `bigint` | oui | identité | PK |
| `user_id` | `uuid` | oui | `auth.uid()` | unique (`user_id`, `cid`) ; index `training_results_user (user_id, module, created_at desc)` |
| `cid` | `text` | oui | | `check (length(cid) between 8 and 64)` : identifiant écrit par la page, un résultat envoyé deux fois n'est gardé qu'une fois |
| `module` | `text` | oui | | `check (module in ('coup', 'lettre', 'academie'))` |
| `case_id` | `text` | oui | | `check (length(case_id) between 1 and 12)` |
| `score` | `numeric(4,1)` | oui | | `check (score >= 0 and score <= max and score * 2 = round(score * 2))` (demi-points) |
| `max` | `numeric(4,1)` | oui | | `check (max = case module when 'coup' then 1 when 'lettre' then 3 else 10 end)` |
| `mode` | `text` | oui | | `check (mode in ('regles', 'auto', 'claude'))` et `check ((module = 'academie') = (mode in ('auto', 'claude')))` |
| `duration_s` | `int` | oui | `0` | `check (duration_s between 0 and 3600)` : temps actif |
| `details` | `jsonb` | oui | `'{}'` | `check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 32000)` : les réponses |
| `created_at` | `timestamptz` | oui | `now()` | reposé par le déclencheur |


---

*Source : `docs/replication/03-base-de-donnees.md`, « 7.14 Simulateur »*

### 7.14 Simulateur

Sept tables (057) écrites seulement par la fonction Edge `simulateur` (clé de service ; moteur dans
`supabase/functions/_shared/simulateur/`) ; le navigateur les lit par la RLS (§6.5) et l'historique par `crm_sim_history`.

#### `crm_sim_offers` (057, 058)

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `uuid` | oui | `gen_random_uuid()` | PK |
| `name` | `text` | oui | | `check (length(name) between 1 and 200)` |
| `description`, `price`, `sector` | `text` | non | | |
| `data` | `jsonb` | oui | `'{}'` | `check (jsonb_typeof(data) = 'object')` : modules de l'offre lus par le prospect (`identity`, `value_proposition`… et `offer_identity`, `offer_details`, `tools_taught`) |
| `sources` | `jsonb` | oui | `'[]'` | |
| `fingerprint` | `text` | non | | empreinte des sources ; index unique partiel `crm_sim_offers_fingerprint (fingerprint) where fingerprint is not null and not archived` |
| `status` | `text` | oui | `'ready'` | `check (status in ('extracting', 'generating', 'ready', 'failed'))` |
| `error` | `text` | non | | |
| `archived` | `boolean` | oui | `false` | |
| `created_by` | `uuid` | non | | |
| `created_at`, `updated_at` | `timestamptz` | oui | `now()` | |

058 y insère l'offre de LNP « Accompagnement Les Nouveaux Profs » (prix « 3 000 € », secteur `coaching`, écrite d'après
`app/training/academie_contenu.json`, `on conflict do nothing`) ; aucun prospect : un administrateur les génère depuis l'écran.

#### `crm_sim_personas` (057)

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `text` | oui | | PK ; `check (id ~ '^[a-z0-9_-]{3,80}$')` |
| `offer_id` | `uuid` | non | | FK `crm_sim_offers(id)` `on delete cascade` ; index `crm_sim_personas_offer (offer_id, position)` |
| `first_name` | `text` | oui | | |
| `age` | `int` | non | | |
| `city`, `profession`, `situation` | `text` | non | | |
| `difficulty` | `text` | oui | `'moyen'` | `check (difficulty in ('moyen', 'difficile', 'expert'))` |
| `consciousness_level` | `int` | non | | `check (consciousness_level between 1 and 5)` |
| `pcm_type` | `text` | non | | `check (pcm_type in ('travaillomane', 'empathique', 'promoteur', 'perseverant'))` |
| `voice_id` | `text` | non | | voix ElevenLabs |
| `full_persona_data` | `jsonb` | oui | `'{}'` | `check (jsonb_typeof(...) = 'object')` : identité, douleurs, objections, style, briefing |
| `position` | `int` | oui | `0` | |
| `active` | `boolean` | oui | `true` | |
| `created_at`, `updated_at` | `timestamptz` | oui | `now()` | |

#### `crm_sim_simulations` (057)

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `bigint` | oui | identité | PK |
| `user_id` | `uuid` | oui | | index `crm_sim_simulations_user (user_id, started_at desc)`, index partiel `crm_sim_simulations_active (user_id) where status = 'active'` |
| `status` | `text` | oui | `'active'` | `check (status in ('active', 'completed', 'cancelled'))` |
| `started_at` | `timestamptz` | oui | `now()` | |
| `ended_at` | `timestamptz` | non | | |
| `duration_seconds` | `int` | non | | |
| `prospect_name` | `text` | oui | | |
| `prospect_profile` | `text` | oui | `''` | |
| `persona_id` | `text` | non | | FK `crm_sim_personas(id)` `on delete set null` |
| `offer_id` | `uuid` | non | | FK `crm_sim_offers(id)` `on delete set null` |
| `difficulty` | `text` | oui | `'moyen'` | `check (difficulty in ('moyen', 'difficile', 'expert'))` |
| `simulation_mode` | `text` | oui | `'full'` | `check (simulation_mode in ('full', 'diagnostic', 'objections'))` |
| `call_structure` | `text` | oui | `'lnp'` | |
| `persona_data` | `jsonb` | non | | dont `variante` (humeur, contexte, objection de plus, loquacité : `variantes.ts`) |
| `simulation_state` | `jsonb` | non | | état du moteur (confiance, conscience, résistance) |
| `use_modular_prompt` | `boolean` | oui | `true` | |
| `version_referentiel` | `text` | non | | |
| `voice` | `boolean` | oui | `false` | démarrée à la voix |
| `usage` | `jsonb` | oui | `'{}'` | jetons consommés ; `usage.realisme` = mesure de réalisme (061, `realisme.ts`) |
| `created_at` | `timestamptz` | oui | `now()` | |

#### `crm_sim_messages` (057)

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `bigint` | oui | identité | PK |
| `simulation_id` | `bigint` | oui | | FK `crm_sim_simulations(id)` `on delete cascade` ; index `crm_sim_messages_sim (simulation_id, id)` |
| `role` | `text` | oui | | `check (role in ('commercial', 'prospect'))` |
| `content` | `text` | oui | | |
| `created_at` | `timestamptz` | oui | `clock_timestamp()` | |

#### `crm_sim_feedback` (057)

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `uuid` | oui | `gen_random_uuid()` | PK |
| `simulation_id` | `bigint` | oui | | unique ; FK `crm_sim_simulations(id)` `on delete cascade` |
| `user_id` | `uuid` | oui | | |
| `user_email` | `text` | non | | |
| `rating` | `int` | oui | | `check (rating between 1 and 5)` |
| `comment` | `text` | non | | `check (comment is null or length(comment) <= 2000)` |
| `created_at` | `timestamptz` | oui | `now()` | |

#### `crm_sim_analyses` (057)

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `uuid` | oui | `gen_random_uuid()` | PK |
| `simulation_id` | `bigint` | oui | | FK `crm_sim_simulations(id)` `on delete cascade` ; index unique `crm_sim_analyses_sim` (une analyse par simulation) |
| `user_id` | `uuid` | oui | | |
| `status` | `text` | oui | | `check (status in ('processing', 'deferred', 'completed', 'failed', 'rejected'))` ; index `crm_sim_analyses_status (status, created_at)` |
| `reason` | `text` | non | | |
| `type_appel` | `text` | non | | |
| `transcript` | `text` | non | | |
| `result` | `jsonb` | non | | dont `score_total` (sur 100) et `niveau` |
| `raw` | `jsonb` | non | | |
| `aar` | `jsonb` | non | | retour d'expérience |
| `miroir` | `jsonb` | non | | |
| `cost` | `jsonb` | oui | `'{}'` | |
| `attempts` | `int` | oui | `0` | |
| `created_at`, `updated_at` | `timestamptz` | oui | `now()` | |
| `completed_at` | `timestamptz` | non | | |

#### `crm_sim_config` (057)

Une seule ligne (`id = 1`, insérée par 057).

| Colonne | Type | N | Défaut | Contraintes |
|---|---|---|---|---|
| `id` | `int` | oui | `1` | PK ; `check (id = 1)` |
| `claude_model` | `text` | oui | `'claude-sonnet-5-5'` | `check (claude_model in ('claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'))` : modèle du prospect |
| `voice_mode_enabled` | `boolean` | oui | `true` | |
| `eleven_labs_model_id` | `text` | oui | `'eleven_flash_v2_5'` | |
| `eleven_labs_stability` | `numeric(3,2)` | oui | `0.20` | entre 0 et 1 |
| `eleven_labs_style` | `numeric(3,2)` | oui | `0.20` | entre 0 et 1 |
| `eleven_labs_speed` | `numeric(3,2)` | oui | `1.20` | entre 0,7 et 1,2 |
| `silence_timeout_ms` | `int` | oui | `800` | entre 300 et 5 000 |
| `daily_analysis_limit` | `int` | oui | `10` | entre 0 et 1 000 : au-delà, l'analyse est `deferred` et repart avec `crm-simulateur-balayer` |
| `updated_at` | `timestamptz` | oui | `now()` | |
| `updated_by` | `uuid` | non | | |

---


---

*Source : `docs/replication/03-base-de-donnees.md`, « 9.14 Entraînement »*

### 9.14 Entraînement (049)

| Fonction | Droits | Ce qu'elle fait | Appelants | Définition finale |
|---|---|---|---|---|
| `crm_training_person(p_user uuid, p_from timestamptz) → jsonb` | interne | Les chiffres d'une personne (§12.28) : `{score, parts {coup, lettre, academie}, academie {validated, tried}, period {n, time_s, modules, last_at}, total {n, time_s, first_at, last_at}, sales {calls, r1_held, won, signed, collected, cash}}`. | `crm_training_dashboard`. | 049 |
| `crm_training_dashboard(p_days int default 30) → jsonb` | auth | Refuse sans rôle CRM. `p_days` 0 ou `null` = depuis le début (au plus 3 650 jours). Un administrateur reçoit chaque membre actif `sales`, `sales_lead` ou `admin` et toute personne qui s'est entraînée ; les autres, leur seule ligne. `{generated_at, days, admin, people: [{id, name ('Ancien membre' sans fiche), role, active, me} ‖ crm_training_person]}`. | `app/training/resultats.html` (« Mes résultats », « Suivi des commerciaux »). | 049 |
| `crm_training_results_stamp() → trigger` | — | `new.created_at := now()`. | Déclencheur `crm_training_results_stamp`. | 049 |
| `crm_training_results_keep() → trigger` | — | Lève `42501` « Les résultats d'entraînement ne peuvent être ni modifiés ni effacés. » | Déclencheurs `crm_training_results_keep`, `crm_training_results_keep_all`. | 049 |


---

*Source : `docs/replication/03-base-de-donnees.md`, « 9.15 Simulateur »*

### 9.15 Simulateur (057, 061)

| Fonction | Droits | Ce qu'elle fait | Appelants | Définition finale |
|---|---|---|---|---|
| `crm_sim_history(p_user uuid default null, p_limit int default 200) → jsonb` | auth | Une ligne par simulation visible (la sienne, ou toutes pour un administrateur ; une personne avec `p_user`), la plus récente d'abord, 1 à 1 000 : `{id, user_id, name, status, started_at, ended_at, duration_seconds, prospect_name, persona_id, offer_id, offer_name, mode, difficulty, voice, version_referentiel, messages (nombre), analysis {id, status, reason, score (result.score_total), niveau}, rating, realisme (usage.realisme), variante (persona_data.variante)}`. | `app/training/simulateur.html`. | 061 ; version 057 |

Le reste du Simulateur (offres, prospects, conversation, analyse) est écrit par la fonction Edge `simulateur` directement dans les
tables, avec la clé de service.
