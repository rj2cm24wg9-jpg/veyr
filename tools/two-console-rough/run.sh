#!/usr/bin/env bash
# run.sh <native-godot folder> <known|network|cookie|falling> [patch]...
# Whole games in processes of their own with a faulty network between them. It works on a copy: the folder is not touched.
# OLD=<native-godot folder of 0.2.18.0, imported> adds the case "told" to the set "known".
# Environment: GODOT (the engine, default godot), AT_ONCE (runs at the same time, default: processors + 1), OUT (where the logs go).
set -u
here_was="$PWD"
here="$(cd "$(dirname "$0")" && pwd)"
[ $# -ge 2 ] || { sed -n 2,5p "$0"; exit 2; }
game="$(cd "$1" && pwd)" || exit 2
set_="$2"; shift 2
patches=(); for p in "$@"; do patches+=("$(realpath "$p")"); done
out="${OUT:-$(mktemp -d)}"; mkdir -p "$out/logs"; copy="$out/game"
rm -rf "$copy" "$out"/logs/*.txt; cp -a "$game" "$copy"; mkdir -p "$copy/tests/rough"; cp "$here"/rig/* "$copy/tests/rough/"
cd "$copy" || exit 2
# a game from before the host was asked who may come in
grep -q "^func let_in" tests/net/net_tests.gd || cat "$here/before_asking/rough_base.add" >> tests/rough/rough_base.gd
grep -q "^func forget_seats" tests/net/console.gd || cat "$here/before_asking/rough_console.add" >> tests/rough/rough_console.gd
for p in ${patches[@]+"${patches[@]}"}; do patch -p1 --no-backup-if-mismatch < "$p" || { echo "$p does not fit"; exit 2; }; done
godot="${GODOT:-godot}"
"$godot" --headless --path . --import > "$out/logs/import.txt" 2>&1

names=()
run() { # <name> <rig> <key=value>...
	local n="$1" r="$2"; shift 2; names+=("$n")
	while [ "$(jobs -rp | wc -l)" -ge "${AT_ONCE:-$(($(nproc) + 1))}" ]; do wait -n; done
	XDG_DATA_HOME="$out/saves/$n" timeout 150 "$godot" --headless --path . "res://tests/rough/${r}_rough.tscn" -- "$@" > "$out/logs/$n.txt" 2>&1 &
}
case "$set_" in
known)
	run hitch drops part=goodbye_hitch net=good n=6
	run cut versions part=missed how=cut gone=12000
	run aside versions part=missed how=aside gone=12000
	run ring versions part=ring
	if [ -n "${OLD:-}" ]; then run told versions part=old_joins way=good "old=$(cd "$here_was" && realpath "$OLD")"
	else echo "told: NOT RUN, it needs OLD=<native-godot folder of 0.2.18.0>"; fi
	run unseen pad probe=unseen
	run twice pad probe=twice,three
	run waiting pad probe=waiting,battery ;;
network)
	for w in good busy poor; do run join_$w drops part=join net=$w; run blows_$w drops part=blows net=$w; run goodbye_$w drops part=goodbye net=$w n=8; done
	run aside_good drops part=aside net=good
	run aside_busy drops part=aside net=busy
	for h in leave cut aside kill; do run host_$h drops part=host_goes how=$h "what=goblin;dig" net=good; done
	for h in leave cut kill; do run guest_$h drops part=guest_goes how=$h "what=goblin;dig" net=good; done
	run router drops part=router net=good s=15
	run dig_poor feel what=dig net=poor secs=30
	run play soak test=play net=busy minutes=1.2 pace=3 visits=1 ;;
cookie)
	run purpose versions part=purpose
	run again versions part=again after=9000
	run late versions part=late
	run reopen versions part=reopen wait=12000
	run hostnet versions part=hostnet
	run camp_wait versions part=camp_wait far=0
	run camp_friend versions part=camp_friend far=0
	run camp_fight versions part=camp_fight far=0 ;;
falling)
	for w in good busy poor; do run helps_$w fallen part=helps net=$w n=8; run runup_$w fallen part=runup net=$w n=6; run both_$w fallen part=both net=$w; done
	run ends fallen part=ends net=busy
	run boss fallen part=boss net=busy
	for p in down helper host; do run ${p}_cut fallen part=away who=$p how=cut "gone=3000;9000"; run ${p}_aside fallen part=away who=$p how=aside "gone=1500;6000"; done
	run in_ring fallen part=ring far=3 n=3 ;;
*) echo "no such set: $set_"; exit 2 ;;
esac
wait
bad=0
for n in "${names[@]}"; do
	r="$(grep -h '^RESULT' "$out/logs/$n.txt" | tail -1)"
	[[ "$r" == "RESULT PASS"* ]] || bad=1
	printf "%-14s %s\n" "$n" "${r:-NO RESULT}"
	grep -h '^  FAIL' "$out/logs/$n.txt" | cut -c1-150 | sort -u | head -3
done
echo "logs: $out/logs"
exit $bad
