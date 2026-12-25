#!/usr/bin/env bash
# The whole native suite, with no screen and no GPU. Pass the engine, or set GODOT, or have `godot` on the path:
#   native-godot/tests/run.sh /path/to/Godot_v4.8-stable_linux.x86_64
set -uo pipefail
cd "$(dirname "$0")/.."
godot="${1:-${GODOT:-godot}}"
command -v "$godot" >/dev/null || { echo "Godot 4.8 not found: $godot"; exit 2; }
echo "engine: $("$godot" --headless --version)"
log="$(mktemp)"; data="$(mktemp -d)"; trap 'rm -rf "$log" "$log".* "$data"' EXIT

# the first import also compiles every script
"$godot" --headless --path . --import >"$log" 2>&1
if grep -qE "SCRIPT ERROR|Parse Error|^ERROR" "$log"; then cat "$log"; echo "import failed"; exit 1; fi

# --fixed-fps runs the clock as fast as the machine allows; --quit-after stops a hang. The parts share nothing, not even a
# user:// folder, so they run side by side, as many at a time as there are processors: the two halves of tests.gd, every
# scene in tests/*/ and every tests/*/test_*.gd (see suite.gd).
part() { # name, scene, arguments
	local name="$1" scene="$2"; shift 2
	mkdir -p "$data/$name"
	XDG_DATA_HOME="$data/$name" timeout 600 "$godot" --headless --fixed-fps 60 --quit-after 60000 --path . "$scene" -- "$@" >"$log.$name" 2>&1
	echo $? >"$log.$name.code"
}
names=(rules game)
part rules res://tests/tests.tscn rules &
part game res://tests/tests.tscn game &
for file in tests/*/*.tscn tests/*/test_*.gd; do
	[ -e "$file" ] || continue
	name="$(basename "${file%.*}")"
	names+=("$name")
	while [ "$(jobs -rp | wc -l)" -ge "$(nproc)" ]; do wait -n; done
	case "$file" in
		*.gd) part "$name" res://tests/one_suite.tscn "$file" & ;;
		*) part "$name" "res://$file" & ;;
	esac
done
wait
bad=0
for name in "${names[@]}"; do
	echo "== $name"
	cat "$log.$name"
	# an engine or script error fails the run even if every check held
	if grep -qE "SCRIPT ERROR|^ERROR" "$log.$name"; then echo "errors were printed: failing"; bad=1; fi
	grep -q "^RESULT PASS" "$log.$name" && [ "$(cat "$log.$name.code")" = 0 ] || { echo "FAILED: $name"; bad=1; }
done
exit $bad
