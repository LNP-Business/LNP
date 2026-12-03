# Les cinq écrans d'entraînement, et le cadre commun qu'ils partagent

> Extrait écrit par `outils/extraire_docs.py` depuis la documentation de LNP ; ne pas modifier à la main.
> Les chemins cités (`app/…`, `web/…`, `supabase/…`) sont ceux du dépôt LNP : voir `docs/03-correspondances.md`
> pour leur place dans le kit. Le code fait foi en cas d'écart.


---

*Source : `docs/replication/02-ecrans-et-fonctionnalites.md`, « 1.2 Barre latérale »*

### 1.2 Barre latérale

Source dans la page : chaque gabarit porte sa barre (`<nav aria-label="Navigation principale">`, 232 px, fond `#1E2A5E`) ;
générateur en retard : `app/nav.py`.

- En tête : logo 38 px, « Les **Nouveaux** Profs », sous-titre « Ventes ».
- Groupe « Ventes » (`data-navgrp="ss-sales-system"`) : **Cockpit commercial**, **Cycle de vente** (avec la pastille
  `data-badge="alertes"`), **Leads** (l'écran `crm`).
- Groupe « Entraînement » (`ss-training`) : **Découverte**, **Maîtrise de l'offre**, **Simulateur**, **Mes résultats**,
  **Entraînement de l’équipe** (`data-admin-only`).
- Groupe « Paramètres » (`settings-settings`), affiché seulement sur les écrans de Paramètres : **Alertes et notifications**,
  **Compte**, **Accès** (`data-admin-only`).
- En bas : bouton « Paramètres » (roue dentée) vers `Settings.dc.html`.
- Plus d'entrée « Ma journée » ni « Alertes ».
- L'entrée courante porte `aria-current="page"`. Chaque groupe se replie sur son titre (« Replier ou déplier <groupe> ») ; le
  choix est gardé dans `localStorage["lnp-nav-fold"]` ; le groupe de l'écran courant se rouvre à chaque changement d'écran.
  `html:not(.lnp-admin) [data-admin-only]{display:none}`.
- **Pastille de Cycle de vente** (`decorate`) : le nombre de prospects « Agir maintenant » envoyé par le bureau (`{lnp:"now"}`) ;
  tant que le bureau n'a pas compté, le nombre d'alertes ouvertes (`LNP_ALERTS.store`). Fond `#B42318` s'il y a un critique,
  sinon `#143A8D` ; cachée à zéro ; infobulle et nom du lien « Cycle de vente : N prospects à traiter maintenant, dont K
  critiques ».


---

*Source : `docs/replication/02-ecrans-et-fonctionnalites.md`, « 1.3 En-tête des écrans »*

### 1.3 En-tête des écrans

Barre `header[data-topbar]` de 54 px : `h1` (classe `ph`), contrôle segmenté des vues à gauche (`role="group"
aria-label="Vues"`), contexte ou actions à droite, 72 px réservés pour le bouton « i ». Quand l'en-tête porte des onglets
(Cockpit, Paramètres), il reste collé en haut au défilement (`position: sticky`, ombre quand `html.lnp-scrolled`).


---

*Source : `docs/replication/02-ecrans-et-fonctionnalites.md`, « 1.4 « Mode d'emploi » »*

### 1.4 « Mode d'emploi » (bouton « i »)

Bouton rond 52 px en haut à droite (« i » italique, `aria-label="Mode d’emploi de la page"`). Il ouvre une fenêtre
(`role="dialog"`, 820 px, voile `rgba(30,42,94,.55)`) : sur-titre « Mode d’emploi », titre, sections numérotées « À quoi sert cette
page », « Ce qu’elle apporte… » (le titre varie selon l'écran), « Comment l’utiliser », et pour Cycle de vente une quatrième
« Lexique » (R1, R2, R3 ; Issue ; Délai (SLA) ; En retard, Critique ; Setter) ; bouton « Compris » et « × ». Échap ferme. Les
textes de chaque écran sont résumés dans sa section. `web/kb/build_kb.mjs` les reprend pour le connecteur Claude (§ 17 : il lit
d'abord les gabarits périmés).


---

*Source : `docs/replication/02-ecrans-et-fonctionnalites.md`, « 2. Connexion et mots de passe »*

## 2. Connexion et mots de passe (édition web)

Fichier : `web/public/lnp-web.js` (`showGate`, `enter`, `authFr`) ; API : `web/api/me.js`, `web/api/team.js`.

### 2.1 Fenêtre de connexion (`#lnp-gate`)

Plein écran, carte 420 px, en-tête « LNP Ventes », `role="dialog"` « Connexion à LNP » ; onglet « LNP · Connexion ». Une erreur
est annoncée (`role="alert"`).

| Vue | Quand | Contenu |
|---|---|---|
| `config` | `LNP_WEB_CONFIG.url` ou `anonKey` absent | « Pas encore configuré » · « La connexion à la base de données manque. Renseignez SUPABASE_URL et SUPABASE_ANON_KEY dans le projet Vercel, puis rechargez la page. » |
| `loading` | pendant `enter()` | « Connexion en cours… » |
| `signin` | pas de session | « Connexion » · « LNP est réservé à l’équipe LNP. Utilisez l’adresse e-mail avec laquelle vous avez été invité. » · « E-mail » (`vous@exemple.fr`), « Mot de passe » · « Se connecter » (« Connexion… ») · « Mot de passe oublié ? Demandez un lien de réinitialisation à un administrateur (Accès de l’équipe). » ; l'e-mail saisi reste après une erreur |
| `setpw` | lien d'invitation ou de réinitialisation | « Bienvenue sur LNP » ou « Choisissez un nouveau mot de passe » · « Choisissez le mot de passe qui vous servira à vous connecter avec <e-mail>. 8 caractères au moins. » · « Mot de passe », « Répétez le mot de passe » · « Enregistrer mon mot de passe » |
| `denied` | session sans ligne `members` | « Pas encore d’accès » · « Vous êtes connecté avec <e-mail>, mais ce compte ne fait pas partie de l’équipe LNP. Demandez à un administrateur de vous inviter. » · « Se déconnecter » |
| `noscreens` | rôle, mais aucun écran | « Aucun écran ouvert pour l’instant » · « Vous faites partie de l’équipe LNP, mais aucun écran ne vous est encore ouvert. Demandez à un administrateur d’en ouvrir dans Paramètres › Accès. » · « Se déconnecter » |

### 2.2 Déroulé

1. `boot()` crée le client Supabase (`persistSession`, `autoRefreshToken`, `detectSessionInUrl`, `flowType: "implicit"`). Un
   `#error_description=` affiche `signin` avec le message traduit. Un `#lnp-link=<token_hash>&type=invite|recovery` est gardé,
   retiré de l'URL, et ouvre `setpw` : **le jeton n'est dépensé qu'à l'enregistrement du mot de passe**.
2. `setpw` : « Utilisez au moins 8 caractères. », « Les deux mots de passe ne sont pas identiques. » ; puis
   `auth.verifyOtp({type, token_hash})` (échec : `signin` avec « Ce lien a déjà servi ou a expiré. Demandez-en un nouveau à un
   administrateur (Accès de l’équipe › Nouveau lien d’invitation). »), `auth.updateUser({password})`, `enter()`.
3. `signin` : `auth.signInWithPassword` ; « invalid » → « E-mail ou mot de passe incorrect. », sinon `authFr`.
4. `enter()` : `GET /api/me` → `{role, access}`. Pas de rôle → `denied` ; liste vide → `noscreens` ; sinon `applyAccess()`
   (§ 15), retrait du voile, résolution de `claude.use`, dessin du Compte.
5. Déconnexion : `auth.signOut()` puis `location.replace(pathname)` ; un `SIGNED_OUT` venu d'un autre onglet fait de même.

`authFr` traduit : mot de passe identique à l'ancien, trop court ou trop simple, trop facile à deviner, adresse non confirmée,
trop de tentatives, lien expiré, réseau ; sinon « La connexion a échoué. Réessayez, ou demandez de l’aide à un administrateur. »

`/api/me` : 401 « Connectez-vous d’abord. » ; `{role:null, access:[]}` hors équipe ; sinon `access = accessOf(user, role)`, plus
`"access"` et `"suivi"` pour un administrateur. Premier administrateur : `web/api/bootstrap.js`, actif tant que `BOOTSTRAP_TOKEN`
existe.

---


---

*Source : `docs/replication/02-ecrans-et-fonctionnalites.md`, « 12. Entraînement »*

## 12. Entraînement

Cinq écrans, chacun un document dans son cadre (`app/training/*.html`, injectés par `build.py` / `app/gen_training.py` /
`app/gen_simulateur.py`). Dans LNP, le titre est celui de la page (classe `emb`). Chaque exercice terminé est enregistré par
`app/training/results_log.js` dans `crm_training_results` (migration 049 : ajout seulement, jamais modifié ni effacé) ; sans
connexion, il attend sur l'appareil (« Résultats gardés sur cet appareil : connecte-toi à LNP pour les retrouver sur ton compte. »,
« … en attente d’envoi vers ton compte. », « Résultats enregistrés sur ton compte. »).

### 12.1 Découverte (`LNP_TRAINING_DOC`, `app/training/entrainement.html`)

Onglets « Le coup suivant » et « La lettre imposée » (chacun garde sa séance) et « Nouvelle séance ». Cas : `coup_lnp.json` (100) et
`lettre_lnp.json` (20). Registres : Financier, Temps & charge, Identité & statut, Mental & émotionnel.

- **Le coup suivant** : un extrait de R1 (« Il vient de dire »), choisir le geste L1 Situation, L2 Problème, L3 Impact, L4 Vision
  (« Sûr » / « J’hésite », « Valider le geste »), puis écrire la question exacte ; règles vérifiées pendant la saisie : ouverte (« Est-ce
  que » et l'inversion appellent un oui ou un non), « Sans choix A ou B », « Sans « pourquoi » », « Une seule question », « 18 mots au
  plus », « Se termine par « ? » », règles propres au geste (« Pas de projection », « Pas de solution », « Repart de ses mots ») ;
  « Comparer à l’étalon », deux jugements (O / N) ; verdicts « Coup juste », « Bon coup, avec indice : non compté », « Bon geste,
  question à retravailler », « Geste manqué ». Bilan : matrice des confusions, « Tu montes trop vite sur l’échelle » / « Tu restes trop
  longtemps sur le même cran », objectif « 16 coups justes sur 20 ». Séance : nombre de coups 10 / 20 / 40 / Les 100, geste attendu,
  registre, quels cas (Tous, Jamais joués, Mes erreurs).
- **La lettre imposée** : trois questions d'implication d'affilée (le coût direct, l'effet en chaîne, ce que ça lui fait), le
  prospect répond après chacune ; « Question d’implication valide » / « Question refusée », temps moyen (cible sous 30 s), « Ton
  maillon le plus faible », « La règle que tu enfreins le plus » ; objectif 80 % de questions valides. Séance : 3 cas · 9 questions,
  5 cas · 15, 10 cas · 30, Les 20 ; quels cas (Tous, Jamais joués, Chaînes incomplètes).
- Clavier : 1 à 4 choisissent un geste, Entrée valide, Ctrl ou ⌘ + Entrée compare, O et N jugent.

### 12.2 Maîtrise de l'offre (`LNP_ACADEMIE_DOC`, `app/training/academie.html`)

100 cas (`academie_contenu.json`) tirés de vrais appels. Barre : « ← » / « → », la grille des 100 cas (filtres de format et d'état),
« Prochain à faire », « Fiche mémo », et « Formateur » (administrateurs : résultats de l'équipe lus dans `crm_academy_progress` et
`crm_members`, plus « Avant de diffuser : 11 points à faire trancher »). **Format A · À toi de répondre** (réponse écrite comme en
visio, chrono de 90 s facultatif) ; **Format B · Trouve l’erreur** (extrait d'appel : l'erreur, la règle, ce qu'il fallait faire,
réécriture). Onglets « Ta réponse », « Auto-correction », « Résultat · <note> », « Corrigé » : la réponse est **validée puis figée**
(« Écris d’abord ta réponse… »), l'auto-correction coche ce qu'elle contient vraiment contre la grille du formateur (« J’ai utilisé
une formulation éliminatoire » ramène à 0), « Enregistrer ma note » ; **pas de correction par Claude** (décision du 2026-11-08).
Validé à 8/10 ; meilleure note gardée par cas dans `crm_academy_progress` (« Progression synchronisée avec ton compte. »).

### 12.3 Mes résultats (`LNP_RESULTATS_DOC`, `app/training/resultats.html`, mode personnel)

Période « 7 j » · « 30 j » · « 90 j » · « Depuis le début », « Actualiser », « Mis à jour à … ». Source : RPC
`crm_training_dashboard(p_days)`. « Ton score d’entraînement » sur 100 = moyenne de trois parts, depuis le début : Le coup suivant
(coups justes sur les 50 derniers), La lettre imposée (questions valides sur les 20 derniers cas, sur 60), Maîtrise de l'offre
(meilleures notes des 100 cas, sur 1 000) ; un entraînement jamais fait compte 0. Tuiles « Exercices faits », « Temps passé » (temps
actif : rien après deux minutes d'inactivité), réussite, cas validés ; « Temps d’entraînement par jour » (30 derniers jours) ;
historique cliquable (questions, réponses, règles en faute, points par critère), « Voir les exercices plus anciens ». Le Simulateur
n'y figure pas.

### 12.4 Entraînement de l'équipe (`LNP_SUIVI_DOC`, même fichier, `MODE = "equipe"`)

Administrateurs seulement (`suivi` ajouté par `/api/me`). Tuiles de l'équipe (score moyen, exercices, temps…) et tableau trié par clic
sur un titre : Commercial, Score, Le coup suivant, La lettre imposée, Maîtrise de l’offre, Exercices, Temps, Dernier entraînement,
Appels réalisés, Ventes, CA signé, Encaissé, CA par appel ; « Ne fait plus partie de l’équipe ». Clic sur une personne : son score
détaillé, son temps par jour, son historique.

### 12.5 Simulateur (`LNP_SIMULATEUR_DOC` = `app/training/simulateur.html`)

L'appel de vente avec un prospect joué par Claude (`docs/crm/20-simulateur.md`). Le document lit les tables `crm_sim_*` par
`claude.use("crm")` et fait tout le reste par `claude.use("simulateur")` (fonction Edge `simulateur`). Hors LNP en ligne : un aperçu
avec deux prospects d'exemple.

- Barre : « LES NOUVEAUX PROFS · Simulateur », sections « Nouvelle simulation », « Historique » et, pour un administrateur, « Offres
  et prospects » et « Réglages ».
- **Nouvelle simulation** : l'entraînement (`MODES` : « Appel complet », « Diagnostic », « Objections »), « Offre à vendre », le
  prospect (la difficulté vient du prospect : `DIFF` Moyen, Difficile, Expert ; loquacité par prospect), texte ou voix, « ▶ Lancer la
  simulation ». Variante du jour tirée à chaque lancement (humeur, contexte, objection de plus, loquacité), visible après l'appel.
- **Appel** : fiche du prospect à gauche (« Afficher / Masquer la fiche prospect »), étapes à cocher en haut, texte (Entrée envoie,
  Maj + Entrée passe à la ligne, micro) ou voix (le prospect répond au silence ; on peut lui couper la parole ; voix ElevenLabs si la
  clé existe, sinon celle du navigateur ; « Mode voix indisponible », « Basculement en mode texte. ») ; « ↶ Annuler le dernier
  échange » ; « Terminer l’appel » (« Quitter sans analyser » / « Terminer et analyser »).
- **Fin d'appel et résultat** : note de la simulation, auto-analyse en quatre questions (« Ton moment difficile »…), puis l'analyse :
  note sur 100 sur cinq dimensions (`DIMS` : Connexion, Écoute, Exposition, Alignement, Résolution), chaque point avec sa citation,
  point fort, point faible, exercice ; « Réalisme de la simulation » (part de parole du prospect, réponses de plus de 80 mots…) ; le
  mode Objections est analysé (« Un rapport d’analyse sera généré sur le traitement des objections et la décision. »).
- **Historique** : chaque simulation, sa transcription et son analyse ; « Relancer les analyses en attente ».
- **Offres et prospects** (administrateurs) : créer une offre (adresse, texte ou PDF), « Réanalyser l’offre », « Supprimer l’offre »,
  « Générer les prospects » (six profils), difficulté et loquacité par prospect, désactiver ou supprimer un prospect (confirmation).
- **Réglages** (administrateurs) : « Modèle du prospect », « Modèle de voix », « Proposer le mode voix aux commerciaux », « Détection
  du silence », analyses ; « Enregistrer les réglages ».

---
