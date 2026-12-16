#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if ! /usr/bin/xcrun --find swiftc >/dev/null 2>&1; then
  echo "Install Apple's free Command Line Tools with xcode-select --install, then run this script again."
  exit 1
fi
dest="$PWD/Leafsort.app"
if [[ -e "$dest" ]]; then
  dest="$PWD/Leafsort-$(date +%Y%m%d-%H%M%S).app"
fi
mkdir "$dest"
mkdir -p "$dest/Contents/"{MacOS,Resources}
cp Info.plist "$dest/Contents/Info.plist"
resources="$dest/Contents/Resources"
unset STEP_LOADER
if [[ "${LEAFSORT_OFFLINE:-0}" != 1 ]]; then
  echo 'Fetching the open-source STEP renderer (occt-import-js 0.0.23)…'
  if /bin/bash step-kit.sh "$resources"; then
    export STEP_LOADER="$resources/step-loader.part"
    echo 'STEP solid preview enabled.'
  else
    echo 'STEP library unavailable. Building with the built-in wireframe viewer.'
  fi
fi
/bin/bash pack.sh > "$resources/Leafsort.html"
rm -f "$resources/step-loader.part"
echo "Building Leafsort locally…"
export MACOSX_DEPLOYMENT_TARGET=13.0
/usr/bin/xcrun --sdk macosx swiftc -swift-version 5 -O main.swift -o "$dest/Contents/MacOS/Leafsort"
/usr/bin/codesign --force --sign - "$dest"
/usr/bin/codesign --verify "$dest"
if [[ "${1:-}" == "--install" ]]; then
  "$dest/Contents/MacOS/Leafsort" --check-player || echo "WAV check unavailable. Continuing installation."
  mkdir -p "$HOME/Applications"
  target="$HOME/Applications/Leafsort Flow.app"
  if [[ -e "$target" || -L "$target" ]]; then
    target="$HOME/Applications/Leafsort Flow-$(date +%Y%m%d-%H%M%S)-$$.app"
  fi
  /bin/mv -n "$dest" "$target"
  [[ ! -e "$dest" ]] || { echo "Destination already exists. Built $dest"; exit 1; }
  dest="$target"
fi
echo "Built $dest"
if [[ "${1:-}" != "--build-only" ]]; then
  /usr/bin/open "$dest"
fi
