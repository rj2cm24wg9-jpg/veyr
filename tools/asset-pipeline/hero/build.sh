#!/usr/bin/env bash
# Rebuilds the shipped hero body and armour kit from the untouched Meshy source (see build_hero.py for what changes).
#   tools/asset-pipeline/hero/build.sh <source.glb> [work-dir]
# Source: Google Drive (owner's Meshy library), file 1Sf0HGZndrVDUGW_gMrBwSsj9Oexs-bG-, CC BY 4.0.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$here/../../.."; work="${2:-$here/../.staging/hero}"
blender="${BLENDER:-$HOME/workspace/tools/blender/blender}"
echo "0d316f3d7f39876631db3dc819225a62765d90dc4ce1008c97b1b1de87d0b4e7  $1" | sha256sum -c -
mkdir -p "$work"
"$blender" -b --python-exit-code 1 --python "$here/build_hero.py" -- "$1" "$work"
"$blender" -b --python-exit-code 1 --python "$here/build_armour.py" -- "$work/hero.blend" "$work"
cd "$here/.."
node hero/optimize-hero.mjs "$work/hero.glb" "$repo/web/public/models/shared_player_archer_a.glb" --source "$1"
node hero/optimize-hero.mjs "$work/armour.glb" "$repo/web/public/models/shared_player_armour_a.glb"
