#!/bin/sh
# The parts of the host that are plain C++. Needs only a C++20 compiler.
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for name in errors last_start barriers picture; do
	"${CXX:-g++}" -std=c++20 -Wall -Wextra -Werror -I "$here/../shared" -o "$out/$name" "$here/${name}_test.cpp"
	"$out/$name"
done
