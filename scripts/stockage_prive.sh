#!/usr/bin/env bash
# Range un fichier déjà CHIFFRÉ dans un espace PRIVÉ de Speed, puis le relit et le compare. Ce dépôt est PUBLIC : même chiffrée, une sauvegarde avec des pièces d'identité n'a rien à y faire.
#   1. coffre GitHub : un dépôt privé gratuit, sans carte bancaire (COFFRE_REPO, COFFRE_TOKEN limité à ce seul dépôt, « Contents »)
#   2. ou Cloudflare R2 (R2_ACCOUNT, R2_BUCKET, R2_KEY_ID, R2_SECRET), clé limitée à un seul espace
#   stockage_prive.sh <fichier.enc> <jour|complete|teams>      → 0 : rangé et relu ; 2 : pas configuré
set -euo pipefail
F="$1"; D="$2"; N=$(basename "$F"); case "$F" in *.enc) ;; *) echo "::error::refusé : fichier non chiffré"; exit 1 ;; esac
head -c 8 "$F" | grep -q '^Salted__' || { echo "::error::refusé : contenu non chiffré"; exit 1; }
relu () { cmp "$F" "$1" && rm -f "$1" && echo "Rangé dans l'espace privé, relu et identique : $D/$N"; }; R=$(mktemp -d)
if [ -n "${COFFRE_REPO:-}" ] && [ -n "${COFFRE_TOKEN:-}" ]; then
  export GH_TOKEN="$COFFRE_TOKEN" GH_REPO="$COFFRE_REPO"
  [ "$(gh api "repos/$COFFRE_REPO" --jq .private)" = true ] || { echo "::error::refusé : le coffre n'est pas un dépôt privé"; exit 1; }
  T="$D-$(date -u +%F)"; split -b 1900M -d "$F" "$R/$N.p"   # une version par jour ; fichiers de moins de 2 Go
  gh release view "$T" > /dev/null 2>&1 || gh release create "$T" --title "$T" --notes "Sauvegarde chiffrée, restauration vérifiée" > /dev/null
  gh release upload "$T" "$R/$N".p* --clobber; mkdir "$R/b"; gh release download "$T" -p "$N.p*" -D "$R/b"; cat "$R/b/$N".p* > "$R/relu"; relu "$R/relu"
  # garde 30 jours de quotidiennes et 90 jours de complètes, jamais moins des 7 dernières de chaque sorte
  J=$([ "$D" = complete ] && echo 90 || echo 30); L=$(date -u -d "-$J days" +%F); gh release list --limit 200 --json tagName --jq '.[].tagName' | { grep -E "^$D-[0-9]{4}-[0-9]{2}-[0-9]{2}$" || true; } | sort -r | tail -n +8 | while read -r t; do if [[ "${t#"$D"-}" < "$L" ]]; then gh release delete "$t" --yes --cleanup-tag > /dev/null; fi; done
elif [ -n "${R2_KEY_ID:-}" ] && [ -n "${R2_SECRET:-}" ] && [ -n "${R2_ACCOUNT:-}" ] && [ -n "${R2_BUCKET:-}" ]; then
  export AWS_ACCESS_KEY_ID="$R2_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET" AWS_DEFAULT_REGION=auto AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
  U="${R2_ENDPOINT:-https://$R2_ACCOUNT.r2.cloudflarestorage.com}"; aws s3 cp "$F" "s3://$R2_BUCKET/$D/$N" --endpoint-url "$U" --only-show-errors; aws s3 cp "s3://$R2_BUCKET/$D/$N" "$R/relu" --endpoint-url "$U" --only-show-errors; relu "$R/relu"
else echo "::warning::Espace privé pas configuré (COFFRE_REPO + COFFRE_TOKEN, ou R2)"; exit 2; fi
