# 03 · Correspondances avec le dépôt LNP, et garder le kit à jour

## 1. Où est quoi

| Dans le kit | Dans le dépôt LNP | Remarque |
|---|---|---|
| `ecrans/sources/entrainement.html` | `app/training/entrainement.html` | Version en production, reprise de `LNP_TRAINING_DOC` de `app/lnp.html` avec ses repères (`/*@COUP@*/[]`, `/*@LETTRE@*/[]`, `/*@RESULTS@*/`) |
| `ecrans/sources/academie.html` | `app/training/academie.html` | Idem, `LNP_ACADEMIE_DOC` (`/*@ACADEMIE@*/{}`) |
| `ecrans/sources/resultats.html` | `app/training/resultats.html` | Idem, `LNP_RESULTATS_DOC` (`/*@MODE@*/"moi"`, `/*@CATALOGUE@*/…`) ; le même fichier fait « Entraînement de l'équipe » en mode `equipe` |
| `ecrans/sources/simulateur.html` | `app/training/simulateur.html` | Identique |
| `ecrans/sources/results_log.js` | `app/training/results_log.js` | Version en production (message « connecte-toi à LNP pour les retrouver sur ton compte. ») |
| `ecrans/donnees/*.json` | `app/training/coup_lnp.json`, `lettre_lnp.json`, `academie_contenu.json` | Identiques |
| `ecrans/assembler.py` | `app/build.py` (`tr_doc`), `app/gen_training.py`, `app/gen_simulateur.py` | Même assemblage |
| `hote/index.html` | Gabarits `tpl-entrainement`, `tpl-academie`, `tpl-simulateur`, `tpl-resultats`, `tpl-suivi` et tête de `app/lnp.html` | Écrit par `outils/extraire_coquille.py` |
| `hote/hote.js` | `web/public/lnp-web.js` (connexion, `window.claude`), `web/api/_screens.js` et `web/api/me.js` (accès), `app/lnp.html` (cadres, « Mode d'emploi ») | Réécrit pour cinq écrans, sans API serveur : le rôle est lu dans `members` |
| `base/migrations/` | `web/supabase/0*.sql` | Copie, dans le paquet |
| `base/configuration-entrainement.sql` | `docs/replication/configuration/production.sql`, sections 3 à 5 | Plus le retrait des tâches du CRM |
| `supabase/functions/simulateur/`, `supabase/functions/_shared/simulateur/` | Mêmes chemins | Copie, dans le paquet |
| `supabase/tests/simulateur_*.test.ts` | Mêmes chemins | Copie, dans le paquet |
| `docs/references/` | `docs/replication/02`, `03`, `04`, `11`, `docs/crm/20-simulateur.md` | Écrit par `outils/extraire_docs.py` |

Note : dans LNP, les sources de `app/training/` n'ont pas toutes été remises à jour depuis les dernières retouches faites dans
`app/lnp.html` (règle « `app/lnp.html` fait foi »). Le kit part donc de la page en production, pas de `app/training/`.

## 2. Garder le kit à jour quand LNP change

Depuis la racine du dépôt LNP :

```bash
python3 kits/entrainement/ecrans/assembler.py --verifier app/lnp.html
```

Si un écran est « DIFFÉRENT » : reprendre la source du kit depuis la page en production. Pour Découverte, Maîtrise de l'offre et
Mes résultats, extraire le document de `app/lnp.html` (`window.LNP_…_DOC = "…"`, une chaîne JSON) et y remettre les repères à la
place des données injectées ; pour le Simulateur, recopier `app/training/simulateur.html`. Puis relancer la vérification.

```bash
python3 kits/entrainement/outils/extraire_coquille.py app/lnp.html
```

```bash
python3 kits/entrainement/outils/extraire_docs.py
```

Une nouvelle migration dans `web/supabase/` entre d'elle-même dans le paquet ; si elle touche `crm_sim_*` ou l'entraînement,
relire `base/configuration-entrainement.sql`. Un changement de la fonction `simulateur` aussi ; relancer ses tests Deno.
