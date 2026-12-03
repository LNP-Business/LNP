#!/usr/bin/env python3
"""Kit Entraînement LNP · écrit les extraits de documentation du kit (../docs/references/) à partir de la documentation de LNP.

Les sections viennent telles quelles des chapitres du dossier de réplication (docs/replication/) et de la spécification du
Simulateur (docs/crm/20-simulateur.md). Chaque extrait dit d'où il vient. Le code fait foi en cas d'écart.
Usage (depuis la racine du dépôt LNP) : python3 kits/entrainement/outils/extraire_docs.py
"""
import pathlib
import re
import sys

RACINE = pathlib.Path(__file__).resolve().parents[3]
SORTIE = pathlib.Path(__file__).resolve().parents[1] / "docs" / "references"


def section(fichier, titre):
    """Le texte de la section dont le titre commence par `titre`, jusqu'au prochain titre de même niveau ou plus haut."""
    lignes = (RACINE / fichier).read_text(encoding="utf-8").split("\n")
    for i, l in enumerate(lignes):
        m = re.match(r"(#+) ", l)
        if m and l[len(m.group(1)) + 1:].startswith(titre):
            niv, fin = len(m.group(1)), len(lignes)
            for j in range(i + 1, len(lignes)):
                n = re.match(r"(#+) ", lignes[j])
                if n and len(n.group(1)) <= niv:
                    fin = j
                    break
            return "\n".join(lignes[i:fin]).rstrip() + "\n"
    sys.exit(f"{fichier} : section « {titre} » introuvable")


EXTRAITS = {
    "R1-ecrans.md": ("Les cinq écrans d'entraînement, et le cadre commun qu'ils partagent", [
        ("docs/replication/02-ecrans-et-fonctionnalites.md", "1.2 Barre latérale"),
        ("docs/replication/02-ecrans-et-fonctionnalites.md", "1.3 En-tête des écrans"),
        ("docs/replication/02-ecrans-et-fonctionnalites.md", "1.4 « Mode d'emploi »"),
        ("docs/replication/02-ecrans-et-fonctionnalites.md", "2. Connexion et mots de passe"),
        ("docs/replication/02-ecrans-et-fonctionnalites.md", "12. Entraînement"),
    ]),
    "R2-base-de-donnees.md": ("Tables et fonctions SQL de l'entraînement et du Simulateur", [
        ("docs/replication/03-base-de-donnees.md", "6.1 Deux rôles par personne"),
        ("docs/replication/03-base-de-donnees.md", "6.2 Fonctions d'aide à la sécurité"),
        ("docs/replication/03-base-de-donnees.md", "7.2 Équipe du CRM"),
        ("docs/replication/03-base-de-donnees.md", "7.13 Entraînement"),
        ("docs/replication/03-base-de-donnees.md", "7.14 Simulateur"),
        ("docs/replication/03-base-de-donnees.md", "9.14 Entraînement"),
        ("docs/replication/03-base-de-donnees.md", "9.15 Simulateur"),
    ]),
    "R3-fonction-simulateur.md": ("La fonction Edge `simulateur` : routes, modèle, voix, tâche planifiée, tests", [
        ("docs/replication/04-integrations-et-fonctions.md", "10. `simulateur`"),
        ("docs/crm/20-simulateur.md", "20 · Entraînement › Simulateur"),
    ]),
    "R4-prompts.md": ("Les prompts du Simulateur (Découverte et Maîtrise de l'offre n'appellent aucun modèle)", [
        ("docs/replication/11-prompts.md", "2. Règles communes"),
        ("docs/replication/11-prompts.md", "7. Simulateur"),
        ("docs/replication/11-prompts.md", "12. Modifier un prompt"),
    ]),
}

SORTIE.mkdir(parents=True, exist_ok=True)
for nom, (titre, parts) in EXTRAITS.items():
    corps = [f"# {titre}\n",
             "> Extrait écrit par `outils/extraire_docs.py` depuis la documentation de LNP ; ne pas modifier à la main.\n"
             "> Les chemins cités (`app/…`, `web/…`, `supabase/…`) sont ceux du dépôt LNP : voir `docs/03-correspondances.md`\n"
             "> pour leur place dans le kit. Le code fait foi en cas d'écart.\n"]
    for f, t in parts:
        corps.append(f"\n---\n\n*Source : `{f}`, « {t} »*\n\n" + section(f, t))
    (SORTIE / nom).write_text("\n".join(corps), encoding="utf-8")
    print(f"écrit {SORTIE / nom}")
