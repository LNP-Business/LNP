# Kit Entraînement LNP · fonctions communes aux scripts (chargé par les autres, ne se lance pas seul).
# KIT = dossier du kit ; les migrations et le code de la fonction sont pris dans le kit (paquet) ou, à défaut, dans le dépôt LNP
# qui contient le kit (kits/entrainement/ → ../../web/supabase, ../../supabase).
set -euo pipefail
KIT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
if [ -d "$KIT/base/migrations" ]; then MIGR="$KIT/base/migrations"; else MIGR="$KIT/../../web/supabase"; fi
if [ -d "$KIT/supabase/functions/simulateur" ]; then FONC="$KIT"; else FONC=$(cd "$KIT/../.." && pwd); fi
[ -f "$MIGR/001_init.sql" ] || { echo "Migrations introuvables ($MIGR)."; exit 1; }
for o in curl jq; do command -v $o >/dev/null || { echo "Il manque l'outil : $o"; exit 1; }; done
if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then read -rsp "Jeton personnel Supabase (Account › Access Tokens) : " SUPABASE_ACCESS_TOKEN; echo; fi
export SUPABASE_ACCESS_TOKEN
API="https://api.supabase.com/v1/projects/$REF"
H=(-H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json")
sql() { jq -Rs '{query: .}' | curl -sS -f -X POST "$API/database/query" "${H[@]}" --data-binary @-; }
