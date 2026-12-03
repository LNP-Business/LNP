#!/usr/bin/env python3
"""Kit Entraînement LNP · assemble les cinq écrans d'entraînement à partir de leurs sources.

Chaque écran est un document HTML autonome, chargé dans un cadre (iframe) par la page hôte (`../hote/`), exactement comme
dans LNP (`app/lnp.html`, documents `LNP_TRAINING_DOC`, `LNP_ACADEMIE_DOC`, `LNP_RESULTATS_DOC`, `LNP_SUIVI_DOC`,
`LNP_SIMULATEUR_DOC`). Ce script refait ce que fait `app/build.py` (fonction `tr_doc`) :
  - Découverte          = sources/entrainement.html + donnees/coup_lnp.json + donnees/lettre_lnp.json + sources/results_log.js
  - Maîtrise de l'offre = sources/academie.html + donnees/academie_contenu.json + sources/results_log.js
  - Mes résultats       = sources/resultats.html, MODE "moi", + le catalogue des cas (titres)
  - Suivi des commerciaux = sources/resultats.html, MODE "equipe", + le même catalogue
  - Simulateur          = sources/simulateur.html tel quel

Usage :
  python3 assembler.py                       écrit les cinq documents dans ../hote/ecrans/
  python3 assembler.py --verifier lnp.html   compare en plus chaque document à celui de la page LNP en production
                                             (identiques à l'octet près au 3 décembre 2026)
Bibliothèque standard seulement (Python 3.10+).
"""
import argparse
import json
import pathlib
import sys

ICI = pathlib.Path(__file__).resolve().parent
SRC, DON = ICI / "sources", ICI / "donnees"
SORTIE = ICI.parent / "hote" / "ecrans"

# nom du fichier écrit -> nom du document dans app/lnp.html
DOCS = {
    "decouverte.html": "LNP_TRAINING_DOC",
    "maitrise-offre.html": "LNP_ACADEMIE_DOC",
    "mes-resultats.html": "LNP_RESULTATS_DOC",
    "suivi-commerciaux.html": "LNP_SUIVI_DOC",
    "simulateur.html": "LNP_SIMULATEUR_DOC",
}


def lire(p):
    return p.read_text(encoding="utf-8")


def assembler():
    res = lire(SRC / "results_log.js").replace("</", "<\\/")

    def doc(nom, subs):
        d = lire(SRC / nom).replace("/*@RESULTS@*/", res)
        for a, z in subs:
            if a not in d:
                sys.exit(f"{nom} : repère {a} introuvable")
            d = d.replace(a, z)
        return d

    coup = lire(DON / "coup_lnp.json").strip()
    lettre = lire(DON / "lettre_lnp.json").strip()
    acad = lire(DON / "academie_contenu.json").strip()
    out = {
        "decouverte.html": doc("entrainement.html", [("/*@COUP@*/[]", coup.replace("</", "<\\/")),
                                                     ("/*@LETTRE@*/[]", lettre.replace("</", "<\\/"))]),
        "maitrise-offre.html": doc("academie.html", [("/*@ACADEMIE@*/{}", acad.replace("</", "<\\/"))]),
    }
    # les titres des cas, pour l'historique : Maîtrise de l'offre, le geste attendu d'un coup, le prospect d'une lettre
    cat = {"a": {c["id"]: c["titre"] for c in json.loads(acad)["cas"]}, "c": {c["n"]: c["att"] for c in json.loads(coup)},
           "l": {c["n"]: c["qui"].split(",")[0] for c in json.loads(lettre)}}
    catjs = json.dumps(cat, ensure_ascii=False).replace("</", "<\\/")
    for nom, mode in (("mes-resultats.html", "moi"), ("suivi-commerciaux.html", "equipe")):
        out[nom] = doc("resultats.html", [('/*@MODE@*/"moi"', json.dumps(mode)), ("/*@CATALOGUE@*/{ a: {}, c: {}, l: {} }", catjs)])
    out["simulateur.html"] = lire(SRC / "simulateur.html")
    return out


def docs_de_la_page(page):
    texte, dec, r = lire(page), json.JSONDecoder(), {}
    for nom, var in DOCS.items():
        cle = f"window.{var} = "
        i = texte.find(cle)
        if i < 0:
            sys.exit(f"{var} absent de {page}")
        r[nom], _ = dec.raw_decode(texte, i + len(cle))
    return r


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--verifier", metavar="LNP_HTML", help="app/lnp.html, pour comparer à la production")
    ap.add_argument("--sortie", default=str(SORTIE))
    a = ap.parse_args()
    out = assembler()
    dest = pathlib.Path(a.sortie)
    dest.mkdir(parents=True, exist_ok=True)
    for nom, d in out.items():
        (dest / nom).write_text(d, encoding="utf-8")
        print(f"écrit  {dest / nom}  ({len(d.encode('utf-8')):,} octets)".replace(",", " "))
    if a.verifier:
        ref, ecarts = docs_de_la_page(pathlib.Path(a.verifier)), 0
        for nom, d in out.items():
            ok = d == ref[nom]
            ecarts += not ok
            print(f"{'identique' if ok else 'DIFFÉRENT'}  {nom}  ({DOCS[nom]})")
        sys.exit(1 if ecarts else 0)


if __name__ == "__main__":
    main()
