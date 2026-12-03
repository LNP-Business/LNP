# Kit Entraînement LNP

Tout ce qu'il faut pour faire tourner, dans un autre dépôt et un autre projet Supabase, **les cinq écrans d'entraînement de
LNP à l'identique** : Découverte, Maîtrise de l'offre, Simulateur, Mes résultats et Entraînement de l'équipe.

« À l'identique » se vérifie : `python3 ecrans/assembler.py --verifier <app/lnp.html>` reconstruit les cinq documents des
écrans à partir des sources du kit et les compare, octet par octet, à ceux de la page LNP en production (identiques au
3 décembre 2026). La base est créée par les mêmes 62 migrations que LNP, le Simulateur tourne avec le même code et les mêmes
prompts, et la configuration du Simulateur (modèle, offre, six prospects) est celle relevée en production.

## Ce que contient le kit

| Dossier | Contenu |
|---|---|
| `hote/` | La page à publier : `index.html` (barre latérale, en-tête, « Mode d'emploi » de LNP), `hote.js` (connexion, rôles, `window.claude`, cadres), `config.js` (adresse et clé publique du projet), `ecrans/` (les cinq documents, écrits par `ecrans/assembler.py`) |
| `ecrans/` | Les sources des écrans (`sources/`), leurs données (`donnees/` : 100 coups, 20 lettres, 100 cas de Maîtrise de l'offre) et `assembler.py` |
| `base/` | `migrations/` (les 62 migrations de LNP, dans le paquet), `configuration-entrainement.sql` (réglages du Simulateur, offre LNP, six prospects), `equipe.sql` (donner un rôle) |
| `supabase/` | La fonction Edge `simulateur` et son moteur (`functions/simulateur`, `functions/_shared/simulateur`, dans le paquet), ses tests Deno (`tests/simulateur_*.test.ts`) |
| `scripts/` | `01-base.sh`, `02-simulateur.sh`, `03-equipe.sh`, `04-verifier.sh` |
| `tests/` | `hote_test.js` : la page complète dans Chromium, contre une base en mémoire (28 contrôles) |
| `outils/` | `extraire_coquille.py` (réécrit `hote/index.html` depuis `app/lnp.html`), `extraire_docs.py` (réécrit `docs/references/`) |
| `docs/` | `01-architecture.md`, `02-installation.md`, `03-correspondances.md`, `04-tests-et-controles.md`, et `references/` (les chapitres de LNP sur ces écrans, leur base, la fonction et les prompts) |
| `PROMPT-CLAUDE-CODE.md` | Le prompt à donner à Claude Code pour qu'il installe le kit de bout en bout |

Dans le dépôt LNP, le kit vit dans `kits/entrainement/` et lit les migrations (`web/supabase/`) et la fonction
(`supabase/functions/`) à leur place ; le paquet `.zip` les recopie dans le kit pour qu'il soit autonome.

## En bref : installer

Prérequis : un projet Supabase neuf, un hébergement de fichiers statiques (Vercel, Netlify, un serveur…), une clé de l'API
Anthropic, et sur le poste : `bash`, `curl`, `jq`, Python 3.10+, Node 18+ (pour la CLI Supabase par `npx`).

```bash
python3 ecrans/assembler.py
```

```bash
scripts/01-base.sh <réf du projet>
```

```bash
scripts/02-simulateur.sh <réf du projet> https://<adresse du site>
```

Remplir `hote/config.js` (le script 02 affiche la ligne à écrire), publier le dossier `hote/`, puis :

```bash
scripts/03-equipe.sh <réf du projet> <e-mail> admin https://<adresse du site>
```

```bash
scripts/04-verifier.sh <réf du projet> https://<adresse du site>
```

Le détail, les choix et les pannes connues : `docs/02-installation.md`.

## Règles du kit

- Tout ce qu'une personne lit est en français ; jamais « closer » ni « closing ».
- Aucune clé dans le dépôt : `config.js` ne porte que l'adresse et la clé **publique** du projet ; la clé de l'API Anthropic et
  celle d'ElevenLabs sont des secrets de la fonction, saisis au clavier par `scripts/02-simulateur.sh`.
- Découverte et Maîtrise de l'offre n'appellent aucun modèle : la correction est faite par des règles (Découverte) ou par la
  personne, grille et corrigé en main (Maîtrise de l'offre). Seul le Simulateur appelle Claude, par la fonction Edge.
- `crm_training_results` est en ajout seulement : un exercice terminé n'est jamais modifié ni effacé.
- Une seule différence voulue avec LNP : en bas de la barre latérale, « Se déconnecter » remplace « Paramètres » (le kit n'a
  pas d'écran Paramètres ; les rôles se donnent par `scripts/03-equipe.sh`).
