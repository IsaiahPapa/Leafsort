#!/bin/bash
set -eu
cd "$(dirname "$0")"
while IFS= read -r line; do
  case "$line" in
    '<style>'*) echo '<style>'; cat UI/style.css; echo '</style>' ;;
    '<script>'*) if [[ -n "${STEP_LOADER:-}" ]]; then cat "$STEP_LOADER"; fi; for file in mesh step viewer formats audio folders motion app; do echo '<script>'; cat "UI/$file.js"; echo '</script>'; done ;;
    *) printf '%s\n' "$line" ;;
  esac
done < UI/index.html
