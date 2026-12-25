#!/usr/bin/env bash
# The headless suite, no screen and no GPU:
#   native-godot/tests/run.sh                          every file under tests/
#   native-godot/tests/run.sh dig core                 only these areas
#   native-godot/tests/run.sh tests/dig/test_dig.gd    only this file
# The engine is $GODOT, or `godot` on the path. A path to an engine as the first argument works too.
set -uo pipefail
cd "$(dirname "$0")/.."
godot="${GODOT:-godot}"
if [ $# -gt 0 ] && [ -x "$1" ] && [ ! -d "$1" ]; then godot="$1"; shift; fi
command -v "$godot" >/dev/null || { echo "Godot 4.8 not found: $godot"; exit 2; }
echo "engine: $("$godot" --headless --version)"
out="$(mktemp -d)"; trap 'rm -rf "$out"' EXIT

# the first import also compiles every script
"$godot" --headless --path . --import >"$out/import" 2>&1
if grep -qE "SCRIPT ERROR|Parse Error|^ERROR" "$out/import"; then cat "$out/import"; echo "import failed"; exit 1; fi

files=()
if [ $# -eq 0 ]; then mapfile -t files < <(find tests -mindepth 2 -name 'test_*.gd' | sort)
else for a in "$@"; do if [ -f "$a" ]; then files+=("$a"); else mapfile -t more < <(find "tests/$a" -name 'test_*.gd' | sort); files+=("${more[@]}"); fi; done; fi
[ ${#files[@]} -gt 0 ] || { echo "no such tests: $*"; exit 2; }

# --fixed-fps runs the clock as fast as the machine allows; --quit-after stops a hang
one() { "$1" --headless --fixed-fps 60 --quit-after 90000 --path . res://tests/tests.tscn -- "$2" >"$3/$(echo "$2" | tr / _)" 2>&1; }
export -f one
printf '%s\n' "${files[@]}" | xargs -P "${JOBS:-$(nproc)}" -I{} bash -c 'one "$@" || true' _ "$godot" {} "$out"

bad=0
for f in "${files[@]}"; do
	log="$out/$(echo "$f" | tr / _)"
	# an engine or script error fails the file even if every check held
	if grep -qE "SCRIPT ERROR|^ERROR" "$log" || ! grep -q "^RESULT PASS" "$log"; then bad=$((bad + 1)); echo "== $f"; cat "$log"; else echo "$(grep '^RESULT' "$log")  $f"; fi
done
[ $bad -eq 0 ] && echo "ALL PASS: ${#files[@]} files" || { echo "$bad of ${#files[@]} files failed"; exit 1; }
