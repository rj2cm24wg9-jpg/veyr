#!/usr/bin/env bash
# Exports the game as a .pck, the way every package carries it, and plays the pack for a few seconds without a screen.
# Catches what only goes wrong once packed: a table left out, a script found by its file name, a scene that will not load.
#   native-godot/tests/packed.sh [folder for the pack]
set -uo pipefail
cd "$(dirname "$0")/.."
godot="${GODOT:-godot}"; out="${1:-$(mktemp -d)}"; mkdir -p "$out"
timeout 100 "$godot" --headless --path . --export-pack Pack "$out/veyrmarch.pck" >"$out/export.txt" 2>&1
[ -s "$out/veyrmarch.pck" ] || { cat "$out/export.txt"; echo "no pack came out"; exit 1; }
# from an empty folder, so that nothing can be read from the project by mistake
run="$(mktemp -d)"; log="$out/play.txt"; bad=0
for scene in "" res://scenes/main.tscn res://scenes/benchmark.tscn; do
	(cd "$run" && timeout 40 "$godot" --headless --fixed-fps 60 --main-pack "$out/veyrmarch.pck" --quit-after 900 $scene) >"$log" 2>&1
	code=$?
	if [ $code -ne 0 ] || grep -qE "SCRIPT ERROR|^ERROR|Parse Error" "$log"; then bad=1; echo "== ${scene:-the first scene} (exit $code)"; head -40 "$log"; else echo "ok   ${scene:-the first scene} plays from the pack"; fi
done
echo "$(du -h "$out/veyrmarch.pck" | cut -f1) pack"
exit $bad
