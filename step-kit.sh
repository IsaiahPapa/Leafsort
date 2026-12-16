#!/bin/bash
# Optional solid STEP support, installed locally. No package scripts are run.
set -euo pipefail
out=$1
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
ver=0.0.23
registry=https://registry.npmjs.org/occt-import-js
fetch() { /usr/bin/curl --proto '=https' --proto-redir '=https' -fsSL --connect-timeout 8 --max-time 60 "$1" -o "$2"; }
fetch "$registry/$ver" "$tmp/meta"
fetch "$registry/-/occt-import-js-$ver.tgz" "$tmp/dist.tgz"
expected=$(/usr/bin/perl -MJSON::PP -0777 -ne 'print decode_json($_)->{dist}->{integrity}' "$tmp/meta")
actual="sha512-$(/usr/bin/openssl dgst -sha512 -binary "$tmp/dist.tgz" | /usr/bin/openssl base64 -A)"
[[ "$actual" == "$expected" ]] || { echo 'STEP package checksum mismatch.' >&2; exit 1; }
for name in occt-import-js.js occt-import-js.wasm license.occt.txt license.occt-import-js.txt; do
  /usr/bin/tar -xOzf "$tmp/dist.tgz" "package/dist/$name" > "$tmp/$name"
  test -s "$tmp/$name"
done
cp "$tmp/"license*.txt "$out/"
{
  printf "<script>window.stepKit={js:'"
  /usr/bin/openssl base64 -A -in "$tmp/occt-import-js.js"
  printf "',wasm:'"
  /usr/bin/openssl base64 -A -in "$tmp/occt-import-js.wasm"
  printf "'};</script>\n"
} > "$out/step-loader.part"
