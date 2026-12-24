#!/usr/bin/env bash
# Cria a senha do ADM do ambiente de TESTE, digitada pelo dono (não aparece na tela nem fica salva).
# No Cloud Shell, em ~/veraneio-lojas:  bash ferramentas/senha-adm-homologacao.sh
# Só funciona no projeto vitrine-homologacao (nome fixo de propósito).
set -euo pipefail
P=vitrine-homologacao; EMAIL=jefferson123pires@gmail.com
TOKEN=$(gcloud auth print-access-token)
api() { curl -sS -X POST -H @<(printf 'Authorization: Bearer %s' "$TOKEN") -H "x-goog-user-project: $P" -H "Content-Type: application/json" --data @- "https://identitytoolkit.googleapis.com/v1/projects/$P/$1"; }
ID=$(jq -n --arg e "$EMAIL" '{email:[$e]}' | api accounts:lookup | jq -r '.users[0].localId // empty')
[ -n "$ID" ] || { echo "Usuário não encontrado."; exit 1; }
clear
echo "SENHA DO ADM DE TESTE ($EMAIL)"
echo "A senha não aparece enquanto você digita. É normal."
echo
while :; do
  read -rsp "Digite a senha nova (8 ou mais caracteres) e aperte Enter: " A; echo
  [ ${#A} -ge 8 ] || { echo "Muito curta. Tente de novo."; echo; continue; }
  read -rsp "Digite a mesma senha outra vez e aperte Enter: " B; echo
  [ "$A" = "$B" ] && break; echo "Não ficaram iguais. Tente de novo."; echo
done
R=$(printf '%s' "$A" | jq -Rs --arg id "$ID" '{localId:$id,password:.}' | api accounts:update); unset A B
if [ "$(jq -r '.localId // empty' <<<"$R")" = "$ID" ]; then echo; echo "PRONTO! Senha criada. Entre em https://$P.web.app/adm"
else echo "Não deu certo: $(jq -r '.error.message // "erro desconhecido"' <<<"$R")"; exit 1; fi
