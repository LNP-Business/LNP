#!/usr/bin/env bash
# Kit Entraînement LNP · étape 1 : la base. Applique les 62 migrations de LNP dans l'ordre (le schéma complet : l'entraînement
# lit l'équipe et les chiffres de vente du CRM), puis la configuration du Simulateur (base/configuration-entrainement.sql).
# Usage : scripts/01-base.sh <réf du projet Supabase>      (projet neuf, aucune table crm_*)
# Le jeton personnel Supabase est demandé au clavier, ni affiché ni enregistré. Prérequis : curl, jq.
REF=${1:?réf du projet Supabase (Project Settings › General)}
source "$(dirname "$0")/_commun.sh"
migre() { jq -Rs --arg n "$2" '{query: ., name: $n}' "$1" | curl -sS -f -o /dev/null -X POST "$API/database/migrations" "${H[@]}" --data-binary @-; }

deja=$(echo "select count(*) n from pg_tables where schemaname = 'public' and tablename like 'crm_%'" | sql | jq '.[0].n')
if [ "$deja" != "0" ]; then
  echo "Le projet a déjà $deja tables crm_* : migrations sautées (ce script les applique sur un projet neuf)."
else
  n=0
  for f in "$MIGR"/0*.sql; do
    nom=$(basename "$f" .sql)
    migre "$f" "$nom" || { echo; echo "ÉCHEC sur $nom : corriger, puis appliquer à la main les fichiers suivants."; exit 1; }
    n=$((n + 1)); printf '\r%2d migrations appliquées (%s)   ' "$n" "$nom"
  done; echo
fi

sed "s/__REF__/$REF/g" "$KIT/base/configuration-entrainement.sql" | sql >/dev/null
echo "Configuration du Simulateur chargée (réglages, offre LNP, 6 prospects ; tâches planifiées du CRM retirées)."

echo "Contrôles (attendu : 53 tables · 53 avec RLS · 1 offre · 6 prospects · 5 tâches dont crm-simulateur-balayer) :"
sql <<'SQL' | jq -r '.[0] | "\(.tables) tables · \(.rls) avec RLS · \(.offres) offre · \(.prospects) prospects · \(.taches) tâches (\(.balayer))"'
select (select count(*) from pg_tables where schemaname = 'public') tables,
       (select count(*) from pg_tables where schemaname = 'public' and rowsecurity) rls,
       (select count(*) from crm_sim_offers where not archived) offres,
       (select count(*) from crm_sim_personas where active) prospects,
       (select count(*) from cron.job where active) taches,
       (select coalesce(max(jobname), 'ABSENTE') from cron.job where jobname = 'crm-simulateur-balayer') balayer
SQL
echo "Suite : scripts/02-simulateur.sh $REF <adresse du site>"
