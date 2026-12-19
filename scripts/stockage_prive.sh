#!/usr/bin/env bash
# Range un fichier déjà CHIFFRÉ dans l'espace privé de Speed (Cloudflare R2, compatible S3, 10 Go gratuits). Le dépôt GitHub est PUBLIC : même chiffrée, une sauvegarde
# avec des pièces d'identité n'a rien à y faire. Clé R2 limitée à UN seul espace ; suppression automatique réglée dans R2 (règle de cycle de vie : 90 jours).
#   stockage_prive.sh <fichier.enc> <dossier>      → 0 : rangé et relu ; 2 : pas configuré
set -euo pipefail
[ -n "${R2_KEY_ID:-}" ] && [ -n "${R2_SECRET:-}" ] && [ -n "${R2_ACCOUNT:-}" ] && [ -n "${R2_BUCKET:-}" ] || { echo "::warning::Espace privé R2 pas configuré (R2_ACCOUNT, R2_BUCKET, R2_KEY_ID, R2_SECRET)"; exit 2; }
F="$1"; case "$F" in *.enc) ;; *) echo "::error::refusé : fichier non chiffré"; exit 1 ;; esac
export AWS_ACCESS_KEY_ID="$R2_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET" AWS_DEFAULT_REGION=auto AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
U="${R2_ENDPOINT:-https://$R2_ACCOUNT.r2.cloudflarestorage.com}"; D="s3://$R2_BUCKET/$2/$(basename "$F")"
aws s3 cp "$F" "$D" --endpoint-url "$U" --only-show-errors
aws s3 cp "$D" /tmp/relu.enc --endpoint-url "$U" --only-show-errors; cmp "$F" /tmp/relu.enc && rm -f /tmp/relu.enc && echo "Rangé dans l'espace privé, relu et identique : $2/$(basename "$F")"
