#!/usr/bin/env bash
# Plays whole games between two pretend homes and says what holds: see lab.gd for the cases.
#   sudo -E native-godot/tests/net/lab/lab.sh [CASE...]
#   GODOT=engine   LAB_OUT=folder for the results and the consoles' logs   LAB_SECONDS=how long the case "long" plays
#   LAB_GAME=another checkout's native-godot, to try a branch that has no lab of its own (it gets a link to this folder)
set -euo pipefail
here="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
game="$(realpath "${LAB_GAME:-$here/../../..}")"
[ "$(id -u)" = 0 ] || { echo "needs root, for the pretend homes" >&2; exit 2; }
for c in ip nft bridge python3; do command -v $c > /dev/null || { echo "needs $c (packages iproute2, nftables, python3)" >&2; exit 2; }; done
godot="${GODOT:-$("$here/../../../tools/engine.sh")}"
[ -e "$game/tests/net/lab" ] || ln -s "$here" "$game/tests/net/lab"
work="$(mktemp -d)"
out="$(realpath -m "${LAB_OUT:-$work/out}")"
mkdir -p "$out" "$work/state"
export HOMES_NAME="${HOMES_NAME:-vh$$}" # so that several labs can run at once
trap 'HOMES_STATE="$work/state" "$here/homes.sh" down; rm -rf "$work/state" "$work/user"' EXIT
export XDG_DATA_HOME="$work/user"
mkdir -p "$XDG_DATA_HOME"
"$godot" --headless --path "$game" --import > "$work/import.log" 2>&1 || true
if grep -E "SCRIPT ERROR|Parse Error" "$work/import.log"; then exit 1; fi
echo "game: $(git -C "$game" log -1 --format='%h %cs %s' 2> /dev/null || echo "$game"), results in $out"
rm -f "$out/results.txt"
timeout "${LAB_TIMEOUT:-3600}" "$godot" --headless --path "$game" res://tests/net/lab/lab.tscn -- "$@" "state=$work/state" "out=$out" "seconds=${LAB_SECONDS:-600}" > "$out/lab.log" 2>&1 < /dev/null &
lab=$!
# a script that does not compile leaves an empty scene that runs for ever
for _ in {1..60}; do [ -s "$out/results.txt" ] && break; kill -0 $lab 2> /dev/null || break; sleep 0.5; done
[ -s "$out/results.txt" ] || { kill $lab 2> /dev/null; cat "$out/lab.log"; exit 1; }
tail -n +1 -f --pid=$lab "$out/results.txt"
code=0
wait $lab || code=$?
grep -E "SCRIPT ERROR|^ERROR" -A2 "$out/lab.log" | head -40 || true
exit $code
