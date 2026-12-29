#!/usr/bin/env bash
# Install the official sample media (used with the publisher's permission) into local storage.
# Usage: sudo bash import-sample-media.sh [upload dir, default /data/aid/uploadPath]
set -euo pipefail
dest="${1:-/data/aid/uploadPath}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fL --retry 3 -o "$tmp/a.tar.gz" https://atomgit.com/shijue-aid/aid-studio/releases/download/v3.0.0/aid-official-assets_1.0.0-beta.2.tar.gz
echo "92467930753bf8c3958908b71a4474b9705f3181d8c36810e0f40e894c3713d8  $tmp/a.tar.gz" | sha256sum -c -
tar -xzf "$tmp/a.tar.gz" -C "$tmp"
mkdir -p "$dest/aid"
(cd "$tmp"/aid-official-assets_*/files/aid && find . -type f ! -name "*.mp3" -exec cp --parents -p -t "$dest/aid" {} +)  # Chinese voice clips are left out
echo "Sample media installed in $dest/aid. Set the admin storage cdnDomain to https://<media host>/profile."
