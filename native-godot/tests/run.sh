#!/usr/bin/env bash
# The whole native suite, with no screen and no GPU. Pass the engine, or set GODOT, or have `godot` on the path:
#   native-godot/tests/run.sh /path/to/Godot_v4.8-stable_linux.x86_64
set -uo pipefail
cd "$(dirname "$0")/.."
godot="${1:-${GODOT:-godot}}"
command -v "$godot" >/dev/null || { echo "Godot 4.8 not found: $godot"; exit 2; }
echo "engine: $("$godot" --headless --version)"
log="$(mktemp)"; trap 'rm -f "$log" "$log.rules" "$log.game"' EXIT

# the first import also compiles every script
"$godot" --headless --path . --import >"$log" 2>&1
if grep -qE "SCRIPT ERROR|Parse Error|^ERROR" "$log"; then cat "$log"; echo "import failed"; exit 1; fi

# --fixed-fps runs the clock as fast as the machine allows; --quit-after stops a hang. The two halves share nothing.
part() { "$godot" --headless --fixed-fps 60 --quit-after 60000 --path . res://tests/tests.tscn -- "$1" >"$log.$1" 2>&1; }
part rules & rules=$!
part game & game=$!
wait "$rules"; a=$?
wait "$game"; b=$?
cat "$log.rules" "$log.game"
# an engine or script error fails the run even if every check held
if grep -qE "SCRIPT ERROR|^ERROR" "$log.rules" "$log.game"; then echo "errors were printed: failing"; exit 1; fi
[ "$(cat "$log.rules" "$log.game" | grep -c "^RESULT PASS")" = 2 ] || exit 1
exit $((a + b))
