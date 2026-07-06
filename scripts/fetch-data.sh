#!/usr/bin/env bash
# Fetch the three upstream sources into data/raw/, and lab logos into web/public/logos/labs/.
# Uses HTTP conditional requests (If-Modified-Since via -z) so unchanged resources are skipped.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RAW="$ROOT/data/raw"
LOGOS="$ROOT/web/public/logos/labs"
ORIGIN="https://models.dev"

mkdir -p "$RAW" "$LOGOS"

fetch() {
  local url="$1"
  local out="$2"
  if [[ -f "$out" ]]; then
    # Conditional request: send If-Modified-Since based on local mtime.
    if curl -fsSL -z "$out" -o "$out.tmp" "$url"; then
      mv "$out.tmp" "$out"
      echo "  updated  $out"
    else
      rm -f "$out.tmp"
      echo "  cached   $out (304 Not Modified)"
    fi
  else
    curl -fsSL -o "$out" "$url"
    echo "  fetched  $out"
  fi
}

echo "==> catalog.json"
fetch "$ORIGIN/catalog.json" "$RAW/catalog.json"

echo "==> api.json"
fetch "$ORIGIN/api.json" "$RAW/api.json"

echo "==> labs.html"
fetch "$ORIGIN/labs" "$RAW/labs.html"

# Extract lab slugs from the embedded search-index and download each logo.
echo "==> lab logos"
slug_list="$(node "$ROOT/scripts/lib/lab-slugs.mjs" "$RAW/labs.html" 2>/dev/null || true)"
count="$(echo "$slug_list" | grep -c . || true)"
echo "  labs: ${count:-0}"
echo "$slug_list" | while IFS= read -r slug; do
  [[ -z "$slug" ]] && continue
  fetch "$ORIGIN/logos/labs/$slug.svg" "$LOGOS/$slug.svg"
done

echo "==> done"
