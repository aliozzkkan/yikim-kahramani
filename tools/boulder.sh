#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
blender -b --factory-startup --python-exit-code 1 -P tools/boulder.py -- "$work/boulder.glb"
tools/node_modules/.bin/gltfpack -i "$work/boulder.glb" -o assets/boulder.glb -c -noq
