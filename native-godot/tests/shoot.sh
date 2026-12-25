#!/usr/bin/env bash
# Pictures of the real game, drawn by a software Vulkan driver (mesa's llvmpipe) on a machine with no GPU:
#   native-godot/tests/shoot.sh /absolute/folder play [shot_1_hearthfen ...]
# takes tests/play/shots.gd. SIZE=1920x1080 changes the size; LIMIT is the most seconds it may take (default 55).
set -uo pipefail
cd "$(dirname "$0")/.."
godot="${GODOT:-godot}"; size="${SIZE:-1280x720}"; folder="$1"; area="$2"; shift 2
file="tests/$area/shots.gd"; [ -f "$file" ] || { echo "no $file"; exit 2; }
mkdir -p "$folder"; log="$folder/log.txt"
exec 9>/tmp/veyr-shoot.lock; flock 9 # the software renderer takes every core, so one at a time
grep -q "Could not\|Parse Error" <("$godot" --headless --path . --import 2>&1) && { "$godot" --headless --path . --import 2>&1 | grep -A2 "Parse Error"; exit 1; }
timeout "${LIMIT:-55}" xvfb-run -a -s "-screen 0 ${size}x24" "$godot" --audio-driver Dummy --rendering-method forward_plus --rendering-driver vulkan \
	--resolution "$size" --path . res://tests/shots.tscn -- "$folder" "$file" "$@" >"$log" 2>&1
code=$?
grep -E "draw calls|SCRIPT ERROR|Parse Error|^ERROR|   at:" "$log" | head -40
[ $code -eq 124 ] && echo "ran out of time after ${LIMIT:-55} s: ask for fewer shots at once, or raise LIMIT"
exit $code
