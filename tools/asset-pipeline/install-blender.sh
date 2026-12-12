#!/usr/bin/env bash
# install-blender.sh — one-command Blender install for Veyrmarch agents.
#
# Installs the official Blender 5.3.0 Linux build (the version the asset
# pipeline wraps: tools/asset-pipeline/pipeline.mjs calls the shared
# blender-pipeline.py through this binary) and verifies it runs headless.
#
#   bash tools/asset-pipeline/install-blender.sh
#
# Install location (override with BLENDER_DIR):
#   default $HOME/workspace/tools/blender   (same layout as this VM's install:
#   the binary lands at $BLENDER_DIR/blender)
# The download archive is cached at $BLENDER_DIR/blender-5.3.0-linux-x64.tar.xz
# (override with BLENDER_ARCHIVE) so a re-run skips the download.
#
# Safe to re-run: if $BLENDER_DIR/blender already exists and
# `blender --background --version` reports 5.3.0, nothing is downloaded or
# extracted. Fails loudly (non-zero exit) if every download source fails,
# the checksum does not match, or the version check fails. Install + verify
# only; no other changes.
#
# Download sources, tried in order: the official Blender CDN first, then
# three public mirrors of the same official release directory. The official
# CDN (download.blender.org, and the mirror service mirror.blender.org)
# returns 403 "Your request was blocked" from some egress networks — this
# VM included, verified 12 Dec 2026 — so the mirrors are not optional.
# Every source serves the identical official file, proven by the SHA-256
# check below.
#
# Checksum: SHA-256 dacb8264197a3f7fda6001285a5a506fc97ee943881261c2c3bd63c882f22e05
# is Blender's published hash for blender-5.3.0-linux-x64.tar.xz (from
# blender-5.3.0.sha256, the Foundation's own checksum list; independently
# confirmed against the Blender download catalogue, and verified against the
# archive already on this VM on 12 Dec 2026). The .sha256 file itself is not
# fetched at runtime: it 403s from the same blocked egress and 404s on the
# mirrors. If Blender ever re-issues 5.3.0, update EXPECTED_SHA256 here.
#
# Requires: curl (or wget), tar with xz support, sha256sum.
set -euo pipefail

BLENDER_VERSION="${BLENDER_VERSION:-5.3.0}"
TARBALL="blender-${BLENDER_VERSION}-linux-x64.tar.xz"
EXPECTED_SHA256="dacb8264197a3f7fda6001285a5a506fc97ee943881261c2c3bd63c882f22e05"
URLS=(
  "https://download.blender.org/release/Blender5.3/${TARBALL}"
  "https://ftp.nluug.nl/pub/graphics/blender/release/Blender5.3/${TARBALL}"
  "https://mirrors.ocf.berkeley.edu/blender/release/Blender5.3/${TARBALL}"
  "https://mirror.clarkson.edu/blender/release/Blender5.3/${TARBALL}"
)
INSTALL_DIR="${BLENDER_DIR:-$HOME/workspace/tools/blender}"
ARCHIVE="${BLENDER_ARCHIVE:-$INSTALL_DIR/${TARBALL}}"
BIN="$INSTALL_DIR/blender"

die() { echo "install-blender: ERROR: $*" >&2; exit 1; }
say() { echo "install-blender: $*"; }

command -v tar >/dev/null || die "tar not found"
command -v sha256sum >/dev/null || die "sha256sum not found"
if command -v curl >/dev/null; then
  fetch() { curl -fL --retry 2 --connect-timeout 30 -o "$1" "$2"; }
elif command -v wget >/dev/null; then
  fetch() { wget -O "$1" "$2"; }
else
  die "neither curl nor wget found"
fi

# 1. Already installed and verified? Skip everything.
if [ -x "$BIN" ]; then
  if "$BIN" --background --version 2>/dev/null | head -1 | grep -q "Blender ${BLENDER_VERSION}"; then
    say "already installed: $BIN (Blender ${BLENDER_VERSION})"
    say "use it as: BLENDER_BIN=$BIN"
    exit 0
  fi
  say "existing $BIN does not report Blender ${BLENDER_VERSION}; reinstalling"
fi

mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

verify_archive() {
  echo "${EXPECTED_SHA256}  $1" | sha256sum -c - >/dev/null 2>&1
}

# 2. Reuse a cached archive if it verifies; otherwise download, trying each
# source in turn until one succeeds AND verifies.
if [ -f "$ARCHIVE" ]; then
  if verify_archive "$ARCHIVE"; then
    say "cached archive verifies (sha256), skipping download: $ARCHIVE"
  else
    say "cached archive checksum mismatch; deleting and re-downloading"
    rm -f "$ARCHIVE"
  fi
fi
if [ ! -f "$ARCHIVE" ]; then
  downloaded=""
  for url in "${URLS[@]}"; do
    say "downloading: $url"
    if fetch "$ARCHIVE.tmp" "$url"; then
      if verify_archive "$ARCHIVE.tmp"; then
        mv "$ARCHIVE.tmp" "$ARCHIVE"
        downloaded="$url"
        say "download verified (sha256 matches Blender's published hash)"
        break
      else
        say "checksum mismatch from $url; trying the next source"
        rm -f "$ARCHIVE.tmp"
      fi
    else
      say "download failed from $url (HTTP error / timeout); trying the next source"
      rm -f "$ARCHIVE.tmp"
    fi
  done
  [ -n "$downloaded" ] || die "all download sources failed for ${TARBALL} — check network access and try again"
fi

# 3. Extract. The tarball's top directory is blender-5.3.0-linux-x64/; move its
# contents flat into $INSTALL_DIR so the binary is $INSTALL_DIR/blender.
say "extracting to $INSTALL_DIR"
EXTRACT_TMP="$(mktemp -d "$INSTALL_DIR/.extract-XXXXXX")"
trap 'rm -rf "$EXTRACT_TMP"' EXIT
tar -xJf "$ARCHIVE" -C "$EXTRACT_TMP" || die "extraction failed"
TOP="$EXTRACT_TMP/blender-${BLENDER_VERSION}-linux-x64"
[ -x "$TOP/blender" ] || die "extracted archive has no blender binary at $TOP/blender"
cp -a "$TOP/." "$INSTALL_DIR/"
rm -rf "$EXTRACT_TMP"
chmod +x "$BIN"
trap - EXIT

# 4. Verify headless.
say "verifying: $BIN --background --version"
VERSION_OUT="$("$BIN" --background --version 2>&1)" || die "blender --background --version failed: $VERSION_OUT"
echo "$VERSION_OUT" | head -1
echo "$VERSION_OUT" | grep -q "Blender ${BLENDER_VERSION}" \
  || die "version check failed: expected Blender ${BLENDER_VERSION}"
say "installed and verified: $BIN"
say "use it as: BLENDER_BIN=$BIN"
