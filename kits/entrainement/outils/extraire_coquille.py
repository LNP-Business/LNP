#!/usr/bin/env python3
"""Kit Entraînement LNP · écrit la page hôte (../hote/index.html) à partir de la page LNP en production (app/lnp.html).

La page hôte reprend à l'identique, depuis les gabarits des cinq écrans d'entraînement de LNP (tpl-entrainement,
tpl-academie, tpl-simulateur, tpl-resultats, tpl-suivi) : la barre latérale (logo, nom, groupe « Entraînement », styles des
entrées), l'en-tête de page (le titre H1 de chaque écran), le bouton « i » et la fenêtre « Mode d'emploi » de chaque écran,
et les règles CSS communes (anneau de focus, survol du menu, titre). Seule différence voulue : en bas de la barre, « Se
déconnecter » remplace « Paramètres » (le kit n'a pas d'écran Paramètres).

Usage (depuis la racine du dépôt LNP) : python3 kits/entrainement/outils/extraire_coquille.py [app/lnp.html]
À relancer seulement si la coquille de LNP change ; le résultat est versionné avec le kit.
"""
import html
import json
import pathlib
import re
import sys

ICI = pathlib.Path(__file__).resolve().parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "app/lnp.html")
SORTIE = ICI.parent / "hote" / "index.html"

ECRANS = [  # clé (adresse #…, comme dans LNP), gabarit, attribut du cadre, fichier du document, réservé aux administrateurs
    ("entrainement", "tpl-entrainement", "training", "decouverte.html", False),
    ("academie", "tpl-academie", "academie", "maitrise-offre.html", False),
    ("simulateur", "tpl-simulateur", "simulateur", "simulateur.html", False),
    ("resultats", "tpl-resultats", "resultats", "mes-resultats.html", False),
    ("suivi", "tpl-suivi", "suivi", "suivi-commerciaux.html", True),
]

t = PAGE.read_text(encoding="utf-8")


def gabarit(tid):
    i = t.find(f'<template id="{tid}"')
    if i < 0:
        sys.exit(f"{tid} absent de {PAGE}")
    return t[i:t.find("</template>", i)]


def seul(motif, texte, flags=re.S):
    m = re.search(motif, texte, flags)
    if not m:
        sys.exit(f"motif introuvable : {motif[:60]}")
    return m


sim = gabarit("tpl-simulateur")
nav_style = seul(r'<nav aria-label="Navigation principale" style="([^"]+)"', sim).group(1)
# le logo et le nom (image PNG intégrée, « Les Nouveaux Profs », « Ventes »)
i_logo = sim.find('<div style="display: flex; align-items: center; gap: 11px; padding: 0 8px 20px">')
fin, prof = i_logo, 0
for m in re.finditer(r"<div\b|</div>", sim[i_logo:]):   # le bloc entier, jusqu'à sa balise fermante
    prof += 1 if m.group(0) == "<div" else -1
    if prof == 0:
        fin = i_logo + m.end(); break
logo = sim[i_logo:fin]
# le bouton du groupe « Entraînement » et les styles d'une entrée, normale et active
grp = seul(r'(<button type="button" data-navgrp="ss-training".*?</button>)', sim).group(1)
grp = grp.replace("margin-top: 10px; ", "")
a_off = seul(r'<a href="Entrainement\.dc\.html" style="([^"]+)"', sim).group(1)
a_on = seul(r'<a href="Simulateur\.dc\.html" aria-current="page" style="([^"]+)"', sim).group(1)
bas = seul(r'(<a href="Settings\.dc\.html" style="([^"]+)">)', sim).group(2)
main_style = seul(r'<main style="([^"]+)" id="contenu"', sim).group(1)
header = seul(r'<header data-topbar style="([^"]+)"', sim).group(1)
info_btn = seul(r'<button type="button" onClick="\{\{openInfo\}\}" aria-label="[^"]+" title="[^"]+" style="([^"]+)"', sim).group(1)
info_btn_txt = seul(r'<button type="button" onClick="\{\{openInfo\}\}"[^>]*>(.*?)</button>', sim).group(1)
root_style = seul(r'<div data-root style="([^"]+)"', sim).group(1)

entrees, titres, infos = [], {}, {}
for cle, tid, slot, fichier, admin in ECRANS:
    g = gabarit(tid)
    titres[cle] = html.unescape(seul(r'<h1 class="ph">(.*?)</h1>', g).group(1))
    lib = seul(r'aria-current="page"[^>]*><span>(.*?)</span>', g).group(1)
    entrees.append((cle, lib, admin))
    ov = seul(r'(<div data-overlay="info".*?)\n</sc-if>', g).group(1)
    ov = ov.replace('onClick="{{closeInfo}}"', "data-fermer")
    infos[cle] = ov.replace('data-overlay="info"', f'data-overlay="info" data-info="{cle}" hidden')

# la feuille de style de la coquille et les liens de tête (icône, polices), tels quels (tête de app/lnp.html)
tete = t[:t.find('<template id="tpl-salescockpit"')]
css_lnp = re.findall(r"<style[^>]*>(.*?)</style>", tete, re.S)[0].strip()
liens = "\n".join(re.findall(r"<link[^>]*>", tete))

nav_items = "\n".join(
    f'<a href="#{c}" data-ecran="{c}"{" data-admin-only" if adm else ""} style="{a_off}"><span>{lib}</span></a>'
    for c, lib, adm in entrees)
frames = "\n".join(
    f'<div data-{slot}="1" data-cadre="{cle}" hidden style="width: 100%; height: 720px; border-radius: 14px"></div>'
    for cle, _, slot, _, _ in ECRANS)

page = f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LNP · Entraînement</title>
<!-- Kit Entraînement LNP : page hôte. Écrite par outils/extraire_coquille.py depuis app/lnp.html ; ne pas modifier à la main. -->
{liens}
<style>
{css_lnp}
</style>
<style>/* kit : rien de l'application ne s'affiche avant la connexion (comme web/public/lnp-web.js) */
html.lnp-locked #app {{ visibility: hidden; }}
[hidden] {{ display: none !important; }}</style>
<script src="config.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.min.js"></script>
<script src="hote.js"></script>
</head>
<body>
<div id="app">
<div data-root style="{root_style}; min-height: 100vh">
<nav aria-label="Navigation principale" style="{nav_style}">
{logo}
{grp}
<div data-navitems="ss-training" style="display: flex; flex-direction: column; gap: 4px">
{nav_items}
</div>
<div style="flex-grow: 1"></div>
<button type="button" data-deconnexion style="{bas}; background: transparent; font: inherit; font-size: 15px; cursor: pointer; text-align: left">Se déconnecter</button>
</nav>
<main style="{main_style}" id="contenu" tabindex="-1"><header data-topbar style="{header}"><h1 class="ph" data-titre></h1></header>
{frames}
</main>
<button type="button" data-ouvrir-info aria-label="Mode d’emploi de la page" title="Mode d’emploi de la page" style="{info_btn}">{info_btn_txt}</button>
{chr(10).join(infos[c] for c, *_ in ECRANS)}
</div>
</div>
<script>window.LNP_KIT_ECRANS = {json.dumps({c: {"titre": titres[c], "cadre": s, "fichier": f, "admin": a} for c, _, s, f, a in ECRANS}, ensure_ascii=False)};
window.LNP_KIT_STYLES = {json.dumps({"off": a_off, "on": a_on}, ensure_ascii=False)};</script>
</body>
</html>
"""
SORTIE.parent.mkdir(parents=True, exist_ok=True)
SORTIE.write_text(page, encoding="utf-8")
print(f"écrit {SORTIE} ({len(page):,} octets) ; écrans : {', '.join(titres.values())}".replace(",", " ", 1))
