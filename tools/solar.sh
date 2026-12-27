#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d "${TMPDIR:-/tmp}/hero.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
node tools/hero-rig.mjs solar > "$work/rig.json"
blender -b --factory-startup --python-exit-code 1 -P tools/solar.py -- Solar Şafak "$work" "${1:-}"
tools/node_modules/.bin/gltfpack -i "$work/solar.glb" -o assets/solar.glb -kn -km -noq -c -af 30
