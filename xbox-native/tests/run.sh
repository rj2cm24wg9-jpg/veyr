#!/bin/sh
# The parts of the host that are plain C++. Needs only a C++20 compiler.
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
"${CXX:-g++}" -std=c++20 -Wall -Wextra -Werror -o "$out/errors_test" "$here/errors_test.cpp"
"$out/errors_test"
