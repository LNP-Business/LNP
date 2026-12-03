#!/usr/bin/env bash
# Kit Entraînement LNP · étape 4 : vérifier une installation, sans rien y changer.
# Usage : scripts/04-verifier.sh <réf du projet> <adresse du site>
REF=${1:?réf du projet}; SITE=${2:?adresse du site}; SITE=${SITE%/}
source "$(dirname "$0")/_commun.sh"
ok=0; ko=0
v() { if [ "$2" = "$3" ]; then echo "  ok     $1"; ok=$((ok + 1)); else echo "  ÉCHEC  $1 : attendu « $3 », obtenu « $2 »"; ko=$((ko + 1)); fi; }

r=$(sql <<'SQL'
select (select count(*) from pg_tables where schemaname = 'public' and tablename like 'crm_sim_%') sim,
       (select count(*) from pg_tables where schemaname = 'public' and tablename in ('crm_training_results', 'crm_academy_progress', 'crm_members', 'members')) ent,
       (select count(*) from pg_proc where proname in ('crm_training_dashboard', 'crm_sim_history', 'crm_role')) rpc,
       (select count(*) from crm_sim_personas where active) prospects,
       (select count(*) from cron.job where jobname = 'crm-simulateur-balayer' and active) balayer,
       (select count(*) from members where role = 'admin') admins
SQL
)
v "tables du Simulateur (crm_sim_*)" "$(jq '.[0].sim' <<<"$r")" 7
v "tables de l'entraînement et de l'équipe" "$(jq '.[0].ent' <<<"$r")" 4
v "fonctions SQL des écrans" "$(jq '.[0].rpc' <<<"$r")" 3
v "prospects actifs" "$(jq '.[0].prospects' <<<"$r")" 6
v "tâche crm-simulateur-balayer" "$(jq '.[0].balayer' <<<"$r")" 1
v "au moins un administrateur" "$([ "$(jq '.[0].admins' <<<"$r")" -ge 1 ] && echo oui || echo non)" oui
fu=$(echo "select value #>> '{}' u from crm_settings where key = 'functions_url'" | sql | jq -r '.[0].u')
v "functions_url" "$fu" "https://$REF.supabase.co/functions/v1"
v "fonction simulateur déployée (sans jeton : 401)" "$(curl -s -o /dev/null -w '%{http_code}' "https://$REF.supabase.co/functions/v1/simulateur/moi")" 401
v "page publiée" "$(curl -s -o /dev/null -w '%{http_code}' "$SITE/")" 200
v "config.js rempli avec ce projet" "$(curl -s "$SITE/config.js" | grep -c "https://$REF.supabase.co")" 1
for e in decouverte maitrise-offre simulateur mes-resultats suivi-commerciaux; do
  v "écran $e.html publié" "$(curl -s -o /dev/null -w '%{http_code}' "$SITE/ecrans/$e.html")" 200
done
echo "$ok contrôles réussis, $ko échecs."; [ "$ko" = 0 ]
