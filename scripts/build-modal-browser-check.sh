#!/usr/bin/env bash
# Builds the browser harness for the real Personalization modal (scripts/modal-browser-check) and the app's Tailwind CSS next to it.
set -euo pipefail
cd "$(dirname "$0")/.."
npx vite build --config scripts/modal-browser-check/vite.config.mjs
npx tailwindcss -i app/globals.css -o scripts/modal-browser-check/dist/app.css
