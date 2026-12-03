#!/usr/bin/env bash
# Kit Entraînement LNP · étape 2 : la fonction Edge `simulateur`, ses secrets et l'authentification.
#   a) secrets ANTHROPIC_API_KEY (obligatoire : le prospect, les analyses, les offres) et ELEVENLABS_API_KEY (facultatif : sans
#      elle, le navigateur prête sa voix au prospect), saisis au clavier, envoyés à Supabase, jamais écrits sur le disque ;
#   b) déploiement de supabase/functions/simulateur (+ _shared/simulateur) sans vérification du jeton par la passerelle
#      (--no-verify-jwt : la fonction vérifie elle-même le jeton de la personne, comme en production) ;
#   c) authentification : adresse du site, redirections permises, inscription libre fermée (on entre sur invitation).
# Usage : scripts/02-simulateur.sh <réf du projet> <adresse du site, ex. https://entrainement.exemple.fr>
# Prérequis : curl, jq, et la CLI Supabase (npx supabase@latest suffit) ; Docker n'est pas nécessaire (--use-api).
REF=${1:?réf du projet Supabase}; SITE=${2:?adresse du site}; SITE=${SITE%/}
source "$(dirname "$0")/_commun.sh"

echo "== a) Secrets de la fonction (laisser vide pour sauter)"
put() {
  local v; read -rsp "$1 — $2 : " v; echo
  [ -z "$v" ] && { echo "   sauté"; return; }
  jq -n --arg n "$1" --arg v "$v" '[{name: $n, value: $v}]' |
    curl -sS -f -o /dev/null -X POST "$API/secrets" "${H[@]}" --data-binary @- && echo "   enregistré"
}
put ANTHROPIC_API_KEY  "clé de l'API Anthropic (console.anthropic.com), obligatoire"
put ELEVENLABS_API_KEY "clé ElevenLabs, facultative (voix du prospect)"

echo "== b) Déploiement de la fonction simulateur"
if command -v supabase >/dev/null; then SB=(supabase); else SB=(npx --yes supabase@latest); fi
(cd "$FONC" && "${SB[@]}" functions deploy simulateur --project-ref "$REF" --no-verify-jwt --use-api)

echo "== c) Authentification"
jq -n --arg s "$SITE" '{site_url: $s, uri_allow_list: ($s + "/**"), disable_signup: true}' |
  curl -sS -f -o /dev/null -X PATCH "$API/config/auth" "${H[@]}" --data-binary @- && echo "   adresse du site : $SITE ; inscription libre fermée"

echo "== d) La page : hote/config.js"
ANON=$(curl -sS -f "$API/api-keys?reveal=false" "${H[@]}" | jq -r '[.[] | select(.type == "publishable" or .name == "anon")][0].api_key // empty')
echo "   Écrire dans hote/config.js :"
echo "   window.LNP_WEB_CONFIG = { url: \"https://$REF.supabase.co\", anonKey: \"${ANON:-<clé publique : Project Settings › API Keys>}\" };"
echo "Suite : publier le dossier hote/ (voir docs/02-installation.md § 5), puis scripts/03-equipe.sh $REF <e-mail> admin $SITE"
