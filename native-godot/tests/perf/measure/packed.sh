#!/usr/bin/env bash
# two_consoles.tscn with the pack the Xbox package holds and Godot's own release build for Linux: what a player's machine
# runs, less the console and its graphics card. Of any commit, so before and after are two runs:
#   GODOT=/path/to/Godot_v4.8-stable_linux.x86_64 RELEASE=/path/to/linux_release.x86_64 \
#     native-godot/tests/perf/measure/packed.sh <empty folder> [commit whose scripts/ to pack] [-- scene ...]
# RELEASE is linux_release.x86_64 out of Godot_v4.8-stable_export_templates.tpz.
set -euo pipefail
here="$(cd "$(dirname "$0")/../../.." && pwd)"
out="$1"; shift
commit=""; if [ "${1:-}" ] && [ "$1" != "--" ]; then commit="$1"; shift; fi
[ "${1:-}" = "--" ] && shift
mkdir -p "$out/game"
cp -r "$here/." "$out/game/"
if [ "$commit" ]; then
	rm -rf "$out/game/scripts"
	git -C "$here" archive "$commit" scripts | tar -x -C "$out/game"
fi
cd "$out/game"
# the preset of the package, with the tests left in, and a start with the measurement in place of the title
sed -i 's#exclude_filter="tests/\*, #exclude_filter="#' export_presets.cfg
sed -i 's#^run/main_scene=.*#run/main_scene="res://tests/perf/measure/two_consoles.tscn"#' project.godot
"$GODOT" --headless --path . --import >"$out/import.log" 2>&1
"$GODOT" --headless --path . --export-pack Xbox "$out/veyrmarch.pck" >"$out/export.log" 2>&1
cp "$RELEASE" "$out/veyrmarch.x86_64"; chmod +x "$out/veyrmarch.x86_64"
cd "$out"; rm -rf "$out/game"
XDG_DATA_HOME="$out/user" "$out/veyrmarch.x86_64" --headless -- "$@" out="$out/numbers.json"
