#!/usr/bin/env bash
# Prints the path of the one engine this project is made with, and fetches it the first time. Linux, 64 bit.
#   godot="$(native-godot/tools/engine.sh)" && "$godot" --path native-godot
# It is kept in $GODOT_HOME, or ~/.cache/veyrmarch. GODOT=/path/to/godot uses that one instead.
set -euo pipefail
version=4.8-stable
sum=3b56f9fe8f0ea24c9af9ed820d6f7897664aef4aa0fba5fa8cfc2ed6022782bba1a7a1ca69b940e680b0e942b3e154c651db1609c9eb9c96f31f2fad8352193b

if [ -n "${GODOT:-}" ]; then echo "$GODOT"; exit 0; fi
home="${GODOT_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/veyrmarch}"
name="Godot_v${version}_linux.x86_64"
if [ ! -x "$home/$name" ]; then
	mkdir -p "$home"
	work="$(mktemp -d "$home/.get.XXXX")"; trap 'rm -rf "$work"' EXIT
	curl -sSfL --retry 4 --retry-delay 2 -o "$work/godot.zip" "https://github.com/godotengine/godot/releases/download/$version/$name.zip"
	echo "$sum  $work/godot.zip" | sha512sum --check --status || { echo "The engine that was fetched is not the one we know. Nothing was kept." >&2; exit 1; }
	if command -v unzip >/dev/null; then unzip -q "$work/godot.zip" -d "$work"; else python3 -m zipfile -e "$work/godot.zip" "$work"; fi
	chmod +x "$work/$name" && mv "$work/$name" "$home/$name"
fi
echo "$home/$name"
