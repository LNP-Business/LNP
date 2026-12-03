#!/usr/bin/env bash
# Kit Entraînement LNP · étape 3 : inviter une personne et lui donner son rôle (admin, member ou viewer).
#   1. invitation par Supabase Auth (e-mail « You have been invited » envoyé par Supabase ; le lien ouvre la page, qui demande
#      de choisir un mot de passe) ; une personne déjà inscrite garde son compte ;
#   2. base/equipe.sql : la ligne members, d'où le déclencheur crée la ligne crm_members lue par les écrans.
# Usage : scripts/03-equipe.sh <réf du projet> <e-mail> <admin|member|viewer> <adresse du site>
# La clé secrète du projet (Project Settings › API Keys : sb_secret_… ou l'ancienne service_role) est demandée au clavier,
# utilisée pour cette seule invitation, ni affichée ni enregistrée.
REF=${1:?réf du projet}; EMAIL=${2:?e-mail}; ROLE=${3:?admin, member ou viewer}; SITE=${4:?adresse du site}; SITE=${SITE%/}
case "$ROLE" in admin|member|viewer) ;; *) echo "Rôle : admin, member ou viewer."; exit 1;; esac
source "$(dirname "$0")/_commun.sh"

read -rsp "Clé secrète du projet Supabase : " K; echo
AH=(-H "apikey: $K"); case "$K" in sb_secret_*) ;; *) AH+=(-H "Authorization: Bearer $K");; esac
code=$(jq -n --arg e "$EMAIL" '{email: $e}' | curl -sS -o /tmp/lnp-invite.$$ -w '%{http_code}' -X POST \
  "https://$REF.supabase.co/auth/v1/invite?redirect_to=$(jq -rn --arg s "$SITE/" '$s|@uri')" "${AH[@]}" \
  -H "Content-Type: application/json" --data-binary @-)
unset K
case "$code" in
  200) echo "Invitation envoyée à $EMAIL." ;;
  422) echo "$EMAIL a déjà un compte : invitation non renvoyée, le rôle est mis à jour." ;;
  *) echo "Invitation refusée ($code) : $(jq -r '.msg // .message // .error_description // .' /tmp/lnp-invite.$$ 2>/dev/null)"; rm -f /tmp/lnp-invite.$$; exit 1 ;;
esac
rm -f /tmp/lnp-invite.$$

sed -e "s/__EMAIL__/$EMAIL/g" -e "s/__ROLE__/$ROLE/g" "$KIT/base/equipe.sql" | sql |
  jq -r 'if length == 0 then "ÉCHEC : aucun compte pour cet e-mail" else .[0] | "\(.email) : rôle \(.role_lnp) (CRM : \(.role_crm))" end'
