#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d "${TMPDIR:-/tmp}/hero.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
node tools/hero-rig.mjs titan > "$work/rig.json"
blender -b --factory-startup --python-exit-code 1 -P tools/titan.py -- Titan Ocak "$work" "${1:-}"
tools/node_modules/.bin/gltfpack -i "$work/titan.glb" -o assets/titan.glb -kn -km -noq -c -af 30
