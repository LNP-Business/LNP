# 02 · Installation

Durée : une heure environ. Chaque étape se vérifie avant de passer à la suivante ; `scripts/04-verifier.sh` refait tous les
contrôles à la fin. Les scripts se lancent depuis le dossier du kit ; ils demandent le jeton personnel Supabase au clavier (ou
le lisent dans `SUPABASE_ACCESS_TOKEN`) et ne l'écrivent nulle part.

## 0. Prérequis

| Quoi | Pour quoi |
|---|---|
| Un compte Supabase et un **projet neuf** (région au choix ; Europe pour rester près de LNP) | base, authentification, fonction |
| Un jeton personnel Supabase (Account › Access Tokens) | API de gestion : migrations, secrets, réglages |
| Une clé de l'API Anthropic (console.anthropic.com) | le Simulateur (prospect, analyses, offres) |
| Facultatif : une clé ElevenLabs | la voix du prospect (sinon, celle du navigateur) |
| Un hébergement de fichiers statiques en HTTPS (Vercel, Netlify, Cloudflare Pages, un serveur web…) | la page `hote/` |
| `bash`, `curl`, `jq`, Python 3.10+, Node 18+ | les scripts ; la CLI Supabase par `npx` |

Noter la **réf. du projet** (Project Settings › General, 20 lettres) et l'**adresse du site** choisie (ex.
`https://entrainement.exemple.fr`, sans `/` final).

## 1. Assembler les écrans

```bash
python3 ecrans/assembler.py
```

Écrit les cinq documents dans `hote/ecrans/`. Dans le dépôt LNP, ajouter `--verifier app/lnp.html` pour les comparer à la
production (« identique » cinq fois).

## 2. La base

```bash
scripts/01-base.sh <réf>
```

- Applique les 62 migrations de `base/migrations/` dans l'ordre, par l'API de gestion (elles apparaissent dans Database ›
  Migrations). Elles créent les extensions `pgcrypto`, `citext`, `pg_net` et `pg_cron` : rien à activer à la main.
- Charge `base/configuration-entrainement.sql` : l'adresse des fonctions (`crm_settings.functions_url`), les réglages du
  Simulateur (`crm_sim_config` : modèle `claude-sonnet-5-5`, mode voix proposé, seuils de silence…), l'offre LNP analysée et ses
  six prospects, puis retire les six tâches planifiées qui appelleraient des fonctions du CRM absentes du kit.
- Contrôle attendu : `53 tables · 53 avec RLS · 1 offre · 6 prospects · 5 tâches (crm-simulateur-balayer)`.

Sur un projet qui a déjà des tables `crm_*`, le script saute les migrations et ne charge que la configuration (elle se rejoue
sans risque).

## 3. La fonction `simulateur`

```bash
scripts/02-simulateur.sh <réf> https://<adresse du site>
```

1. Demande `ANTHROPIC_API_KEY` puis `ELEVENLABS_API_KEY` (laisser vide pour la sauter) et les enregistre comme secrets des
   fonctions du projet. Ne jamais les mettre dans un fichier, ni dans `config.js`, ni dans une conversation.
2. Déploie `supabase/functions/simulateur` avec `--no-verify-jwt` (la fonction vérifie elle-même le jeton, comme en
   production) et `--use-api` (pas besoin de Docker). Sans CLI installée, le script passe par `npx supabase@latest`.
3. Règle l'authentification : adresse du site, redirections permises (`<site>/**`), inscription libre fermée.
4. Affiche la ligne de `hote/config.js` avec l'adresse du projet et sa clé **publique** (publishable ou `anon`).

Contrôle : `curl -s -o /dev/null -w '%{http_code}' https://<réf>.supabase.co/functions/v1/simulateur/moi` rend `401`.

## 4. `hote/config.js`

```js
window.LNP_WEB_CONFIG = { url: "https://<réf>.supabase.co", anonKey: "<clé publique>" };
```

La clé publique est faite pour le navigateur : les règles d'accès aux lignes protègent les données. **Jamais la clé secrète
(`sb_secret_…` ou `service_role`) dans ce fichier.**

## 5. Publier `hote/`

Publier le dossier `hote/` tel quel (avec `config.js` rempli et `ecrans/` assemblé), à l'adresse donnée à l'étape 3. Exemples :

```bash
npx vercel deploy hote --prod
```

```bash
npx netlify deploy --dir hote --prod
```

La page charge `supabase-js` 2.117.2 et les polices depuis des CDN publics (cdn.jsdelivr.net, fonts.googleapis.com) ; un
hébergement qui pose une politique de sécurité du contenu (CSP) doit les permettre, ainsi que `https://<réf>.supabase.co`.

Si l'adresse change plus tard : relancer l'étape 3 (c) avec la nouvelle adresse, ou corriger Authentication › URL
Configuration.

## 6. L'équipe

```bash
scripts/03-equipe.sh <réf> <e-mail> admin https://<adresse du site>
```

Demande la clé secrète du projet (pour cette seule invitation), invite la personne par e-mail, puis lui donne son rôle
(`base/equipe.sql`). L'e-mail d'invitation est celui de Supabase par défaut (en anglais, comme en production) ; pour un texte
en français, modifier le modèle dans Authentication › Emails › Invite user. Le lien ouvre la page, qui demande de choisir un mot
de passe (« Choisissez le mot de passe qui vous servira à vous connecter », 8 caractères au moins), puis ouvre le premier écran.

Commencer par un administrateur ; recommencer pour chaque commercial avec `member`. Relancer avec un autre rôle change le rôle.

Le service d'e-mails intégré à Supabase n'envoie que quelques messages par heure : pour une équipe, régler un SMTP (Project
Settings › Authentication › SMTP), ou créer les comptes dans Authentication › Users (« Invite user ») puis lancer le script, qui
ne fera que donner le rôle.

## 7. Vérifier

```bash
scripts/04-verifier.sh <réf> https://<adresse du site>
```

Puis à la main, connecté en administrateur (`docs/04-tests-et-controles.md`, § 3) : les cinq écrans, un coup de Découverte
joué jusqu'au bout, un cas de Maîtrise de l'offre noté, une simulation en texte terminée et analysée, Mes résultats et
Entraînement de l'équipe à jour, chaque « Mode d'emploi ».

## 8. Pannes connues

| Symptôme | Cause | Remède |
|---|---|---|
| Les écrans affichent « Aperçu hors ligne » ou « Résultats gardés sur cet appareil » | La page n'a pas pu se brancher : `config.js` vide ou faux | Remplir `config.js` (§ 4) |
| « Pas encore d’accès » après la connexion | Pas de ligne `members` pour ce compte | `scripts/03-equipe.sh` |
| Le lien d'invitation ouvre une autre adresse ou une erreur | Adresse du site ou redirections non réglées | Étape 3 (c), ou Authentication › URL Configuration |
| Le Simulateur répond « Non authentifié » | Fonction déployée avec vérification du jeton par la passerelle, ou compte absent de `crm_members` | Redéployer avec `--no-verify-jwt` ; `scripts/03-equipe.sh` |
| Le prospect ne répond pas, erreur du modèle | `ANTHROPIC_API_KEY` absente ou invalide | Relancer l'étape 3 (1), ou Edge Functions › Secrets |
| Analyses restées « en attente » | Tâche `crm-simulateur-balayer` absente, ou `functions_url` faux | Relancer `scripts/01-base.sh` (la configuration se rejoue) |
| Pas de voix ElevenLabs | Clé absente (normal : voix du navigateur) | Facultatif : ajouter `ELEVENLABS_API_KEY` |
