#!/usr/bin/env bash
# Kit Entraînement LNP · fait le paquet autonome LNP-kit-entrainement-<date>.zip : le kit, plus les 62 migrations, la fonction
# `simulateur` et son moteur, ses tests Deno, et les écrans déjà assemblés. Vérifie qu'aucune clé ni aucun e-mail n'y entre.
# Usage (depuis la racine du dépôt LNP) : kits/entrainement/outils/paquet.sh [dossier de sortie]
set -euo pipefail
[ -f web/supabase/001_init.sql ] || { echo "Lancer depuis la racine du dépôt LNP."; exit 1; }
SORTIE=${1:-.}; mkdir -p "$SORTIE"; SORTIE=$(cd "$SORTIE" && pwd)
DATE=$(date +%Y-%m-%d); NOM="LNP-kit-entrainement-$DATE"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; D="$T/$NOM"

python3 kits/entrainement/ecrans/assembler.py >/dev/null
if [ -f app/lnp.html ]; then python3 kits/entrainement/ecrans/assembler.py --verifier app/lnp.html | grep -c identique | grep -qx 5 \
  || { echo "Les écrans du kit ne sont plus ceux de app/lnp.html : voir docs/03-correspondances.md § 2."; exit 1; }; fi

mkdir -p "$D"
git ls-files -co --exclude-standard kits/entrainement | grep -v '^kits/entrainement/hote/ecrans/' | while read -r f; do
  mkdir -p "$D/$(dirname "${f#kits/entrainement/}")"; cp "$f" "$D/${f#kits/entrainement/}"; done
cp -r kits/entrainement/hote/ecrans "$D/hote/"
mkdir -p "$D/base/migrations" "$D/supabase/functions/_shared" "$D/supabase/tests"
cp web/supabase/0*.sql "$D/base/migrations/"
cp -r supabase/functions/simulateur "$D/supabase/functions/"
cp -r supabase/functions/_shared/simulateur "$D/supabase/functions/_shared/"
cp supabase/tests/simulateur_*.test.ts "$D/supabase/tests/"
cat > "$D/supabase/config.toml" <<'EOF'
# Kit Entraînement LNP : la seule fonction du kit. Elle vérifie elle-même le jeton de la personne (comme en production).
[functions.simulateur]
verify_jwt = false
EOF
find "$D" -name '__pycache__' -prune -exec rm -rf {} +

# rien de secret ni de personnel ne doit partir (les adresses permises sont celles, fictives, des tests de la fonction)
if grep -rIlE 'sk-ant-[A-Za-z0-9_-]{10,}|sb_secret_[A-Za-z0-9_-]{10,}|eyJhbGciOi[A-Za-z0-9._-]{40,}|sbp_[a-f0-9]{20,}' "$D"; then
  echo "ARRÊT : une clé semble présente dans les fichiers ci-dessus."; exit 1; fi
mails=$(grep -rIohE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' "$D" | sort -u | grep -vE '@(exemple\.fr|example\.(com|org)|anthropic\.com)$|^(a@b|a@x|s@x)\.fr$|^(adm|s1|s2)@lnp\.fr$' || true)
[ -z "$mails" ] || { echo "ARRÊT : adresses e-mail à vérifier :"; echo "$mails"; exit 1; }

(cd "$T" && zip -qr "$SORTIE/$NOM.zip" "$NOM")
echo "écrit $SORTIE/$NOM.zip ($(du -h "$SORTIE/$NOM.zip" | cut -f1), $(cd "$T" && find "$NOM" -type f | wc -l) fichiers)"
