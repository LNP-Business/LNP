# 04 · Tests et contrôles

## 1. Tests automatiques (sans compte, sans réseau vers Supabase)

| Test | Commande (depuis le dossier du kit) | Attendu |
|---|---|---|
| Les écrans sont ceux de la production | `python3 ecrans/assembler.py --verifier <app/lnp.html>` (dépôt LNP seulement) | « identique » × 5 |
| La page complète, deux rôles | `python3 ecrans/assembler.py && NODE_PATH=$(npm root -g) node tests/hote_test.js <dossier des captures>` | 28 réussis, 0 échec |
| La fonction `simulateur` | `deno test --allow-env --allow-read supabase/tests/` | 139 réussis (moteur d'état, grille, offres, réalisme, routes, variantes) |

`hote_test.js` demande Playwright et Chromium. Il sert `hote/` en local, remplace `supabase-js` par une base en mémoire
(`tests/faux_supabase.js`) et la fonction par des réponses fixes, puis vérifie, en administrateur et en commercial : la connexion,
les écrans de la barre latérale selon le rôle, chaque écran dans son cadre et branché sur le compte, un coup de Découverte joué
et enregistré dans `crm_training_results`, Mes résultats lu par `crm_training_dashboard`, « Entraînement de l'équipe » réservé
aux administrateurs, le « Mode d'emploi » (ouvert, fermé par Échap) et aucune erreur dans la console.

Dans le dépôt LNP, les tests propres à chaque écran tournent sur la page en production :

```bash
node app/training/training_test.js $PWD/app/lnp.html /tmp
```

```bash
node app/training/academie_test.js $PWD/app/lnp.html /tmp
```

```bash
node app/training/results_test.js $PWD/app/lnp.html /tmp
```

```bash
node app/training/simulateur_test.js $PWD/app/training/simulateur.html /tmp
```

Résultats au 3 décembre 2026 : 39, 28, 31 et 77 contrôles réussis, aucun échec.

La base se teste sur un Postgres local (sans Supabase) : `web/supabase/tests/run.sh` dans le dépôt LNP ; le kit a été essayé de
la même façon (62 migrations, configuration rejouée deux fois, rôles donnés par `equipe.sql`, un résultat écrit par un
commercial avec son jeton, `crm_training_dashboard` vu par lui puis par un administrateur).

## 2. Contrôles de l'installation

`scripts/04-verifier.sh <réf> <site>` : tables `crm_sim_*` (7), tables de l'entraînement et de l'équipe (4), fonctions SQL des
écrans (3), six prospects actifs, tâche `crm-simulateur-balayer`, au moins un administrateur, `functions_url`, la fonction qui
répond 401 sans jeton, la page, `config.js` rempli avec ce projet, les cinq écrans publiés.

## 3. Liste de contrôle à la main (navigateur, console ouverte)

Connecté en administrateur, puis en commercial :

- [ ] Connexion : la fenêtre « Connexion », une erreur claire pour un mauvais mot de passe, puis la barre latérale.
- [ ] Barre latérale : Découverte, Maîtrise de l'offre, Simulateur, Mes résultats, et pour l'administrateur seulement
      Entraînement de l'équipe ; le groupe « Entraînement » se replie ; « Se déconnecter » ramène à la connexion.
- [ ] Découverte : « Le coup suivant » joué jusqu'au verdict, puis « La lettre imposée » (trois questions) ; la mention en haut
      dit « Résultats enregistrés sur ton compte. », jamais « gardés sur cet appareil ».
- [ ] Maîtrise de l'offre : un cas de format A (réponse, validation, auto-correction, « Enregistrer ma note ») ; « Progression
      synchronisée avec ton compte. » ; en administrateur, « Formateur » montre l'équipe.
- [ ] Simulateur : « Nouvelle simulation », un prospect, mode texte, quelques échanges, « Terminer l’appel » › « Terminer et
      analyser » ; l'analyse arrive (note sur 100, cinq dimensions, réalisme) et se retrouve dans « Historique ». En
      administrateur : « Offres et prospects » (l'offre LNP, six prospects) et « Réglages ». En mode voix si la clé ElevenLabs
      existe (sinon voix du navigateur).
- [ ] Mes résultats : les exercices faits apparaissent (période 7 j, 30 j, 90 j, depuis le début), l'historique s'ouvre.
- [ ] Entraînement de l'équipe (administrateur) : le tableau de l'équipe, tri par colonne, détail d'une personne.
- [ ] Chaque « Mode d'emploi » (bouton « i ») s'ouvre, se ferme par « Compris » et par Échap.
- [ ] Aucune erreur dans la console, aucun texte anglais à l'écran.
