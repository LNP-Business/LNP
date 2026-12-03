# Prompt pour Claude Code : installer le kit Entraînement LNP

À coller dans Claude Code, ouvert dans le dossier du kit (décompressé, ou poussé dans un nouveau dépôt GitHub). Remplacer
les valeurs entre chevrons. Ne jamais coller de clé dans la conversation : les scripts les demandent au clavier.

---

Tu installes le kit Entraînement LNP qui est dans ce dossier : les cinq écrans d'entraînement de LNP (Découverte, Maîtrise de
l'offre, Simulateur, Mes résultats, Entraînement de l'équipe), à l'identique, sur un projet Supabase neuf et un site statique.

Contexte :
- Réf. du projet Supabase : <réf, 20 lettres>
- Adresse du site : <https://…, sans / final>
- Hébergement : <Vercel | Netlify | autre>
- Premier administrateur : <e-mail>
- Commerciaux à inviter : <e-mails, ou « aucun pour l'instant »>

Lis d'abord `LISEZ-MOI.md`, puis `docs/01-architecture.md` et `docs/02-installation.md`, que tu suivras pas à pas.

Règles :
1. Tout ce qu'une personne lit est en français ; jamais « closer » ni « closing ». Ne traduis ni les identifiants, ni les clés,
   ni les noms de tables, ni les prompts envoyés au modèle.
2. Ne modifie pas les écrans (`ecrans/sources/`, `ecrans/donnees/`), la fonction (`supabase/functions/`) ni les migrations
   (`base/migrations/`) : le kit doit rester identique à LNP. `python3 ecrans/assembler.py` écrit `hote/ecrans/`. Si quelque
   chose ne marche pas, cherche la cause dans l'installation (configuration, secrets, rôles, adresse), pas dans le code.
3. Aucune clé dans un fichier ni dans la conversation. Les scripts demandent au clavier le jeton personnel Supabase, la clé de
   l'API Anthropic, celle d'ElevenLabs (facultative) et la clé secrète du projet : quand un script les demande, dis-moi de les
   taper moi-même dans le terminal, ou de les mettre dans les variables d'environnement de la session. `hote/config.js` ne
   porte que l'adresse du projet et sa clé publique.
4. Fais les étapes dans l'ordre, et vérifie chacune avec le contrôle prévu avant de passer à la suivante :
   assembler les écrans ; `scripts/01-base.sh` ; `scripts/02-simulateur.sh` ; remplir `hote/config.js` ; publier `hote/` ;
   `scripts/03-equipe.sh` pour l'administrateur puis chaque commercial (`member`) ; `scripts/04-verifier.sh`.
5. Avant d'installer, lance les tests du kit (`docs/04-tests-et-controles.md`, § 1) : `hote_test.js` (28 réussis) et les tests
   Deno de la fonction (139 réussis). Rapporte les résultats tels quels.
6. Si une étape échoue, arrête-toi, montre l'erreur exacte et la piste de `docs/02-installation.md` § 8, et attends.
7. Si le code doit vivre dans un dépôt GitHub : un commit par étape, sans fichier de clé, `hote/config.js` compris seulement s'il
   ne contient que la clé publique.

À la fin, donne-moi : l'adresse du site, le résultat de `scripts/04-verifier.sh`, la liste de contrôle à la main de
`docs/04-tests-et-controles.md` § 3 avec ce que tu as pu vérifier toi-même et ce qui reste à faire dans un navigateur, et les
personnes invitées avec leur rôle.
