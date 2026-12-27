#!/bin/sh
# Rebuild the six characters or selected Blender projects and their game LODs.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d "${TMPDIR:-/tmp}/roster.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
if [ "$#" -eq 0 ]; then set -- Vega Volta Vortex Pulse Esik Hukum Titan Solar; fi
for title do
  id=$(printf '%s' "$title" | tr A-Z a-z)
  case "$title" in
    Titan|Solar) ;;
    *)
      node tools/hero-rig.mjs "$id" > "$work/rig.json"
      blender -b -t 3 --factory-startup --python-exit-code 1 -P tools/roster.py -- "$title" "$id" "$work" "$work/$title.blend"
      cp "$work/$title.blend" tools/
      tools/node_modules/.bin/gltfpack -i "$work/$id.glb" -o "assets/$id.glb" -kn -km -noq -c -af 30
      ;;
  esac
  blender -b -t 3 "tools/$title.blend" --python-exit-code 1 -P tools/lod.py -- "$work/$id.glb"
  tools/node_modules/.bin/gltfpack -i "$work/$id.glb" -o "assets/$id-low.glb" -kn -km -vpf -vp 16 -vn 10 -cc -af 20
done
