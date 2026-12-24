#!/bin/sh
# Deploys the cyan SmartChat for go.smartvid.app to Beam. See BEAM_DEPLOY.md.
#   sh deploy-beam.sh                                            first deploy, to learn the URL
#   sh deploy-beam.sh https://<app>-latest-5199.app.beam.cloud   the editor trusts that address
set -eu
# Always build this folder: the copy in remix-new-editor builds the lime editor.
cd "$(dirname "$0")"

url="${1:-}"
url="${url%/}"
case "$url" in
  '') ;;
  https://*-latest-5199.app.beam.cloud) ;;
  *) echo "Use the stable https://<app>-latest-5199.app.beam.cloud address, not: $url" >&2; exit 1 ;;
esac

beam deploy --dockerfile Dockerfile.beam --name smartchat-go --port 5199 \
  --cpu 2 --memory 4Gi --cpu-tier shared \
  --min-replicas 0 --max-replicas 1 --keep-warm-seconds 600 \
  --disk smartchat-go-data:/home/node/.openchatcut:10Gi \
  --env OPENCHATCUT_ALLOWED_HOSTS=.app.beam.cloud \
  ${url:+--env "OPENCHATCUT_EDITOR_URL=$url"} \
  --rollout replace
