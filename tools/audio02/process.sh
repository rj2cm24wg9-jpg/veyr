#!/usr/bin/env bash
# AUDIO-02 asset processing (same targets as AUDIO-01):
#   trim leading/trailing silence, peak-normalise to -1 dBFS, 48 kHz,
#   encode Opus + AAC (.m4a).
# Usage:
#   tools/audio02/process.sh <input> <out-dir> <stem> [--loop] [--mono]
#     --loop  do NOT trim silence (keeps music/ambience loop points intact)
#     --mono  downmix to mono (use for positional SFX; PannerNode works on mono)
# Example:
#   tools/audio02/process.sh ~/Downloads/battleThemeA.mp3 web/public/audio/music combat_battle_a --loop
set -euo pipefail
IN="$1"; OUT="$2"; STEM="$3"; shift 3
LOOP=0; MONO=0
for a in "$@"; do case "$a" in --loop) LOOP=1;; --mono) MONO=1;; esac; done
mkdir -p "$OUT"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

TRIM="anull"
if [ "$LOOP" = 0 ]; then
  TRIM="silenceremove=start_periods=1:start_threshold=-60dB:start_silence=0.01,areverse,silenceremove=start_periods=1:start_threshold=-60dB:start_silence=0.01,areverse"
fi
CH=2; [ "$MONO" = 1 ] && CH=1

# 1) trim + resample to a float WAV intermediate
ffmpeg -hide_banner -loglevel error -y -i "$IN" -af "$TRIM,aresample=48000" -ac "$CH" -c:a pcm_f32le "$TMP/a.wav"

# 2) measure true sample peak, compute gain to reach -1 dBFS
PEAK=$(ffmpeg -hide_banner -i "$TMP/a.wav" -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(-\{0,1\}[0-9.]*\) dB.*/\1/p')
GAIN=$(awk -v p="$PEAK" 'BEGIN{printf "%.2f", -1.0 - p}')
echo "$STEM: peak ${PEAK} dBFS -> gain ${GAIN} dB"

# 3) encode, then re-measure and correct codec overshoot (Opus/AAC can exceed
#    the PCM peak by ~1 dB). Up to 3 passes per codec until peak <= -1.0 dBFS.
if [ "$LOOP" = 1 ]; then OB=128k; AB=160k; else OB=96k; AB=128k; fi
peak_of() { ffmpeg -hide_banner -i "$1" -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(-\{0,1\}[0-9.]*\) dB.*/\1/p'; }
encode() { # $1=ext $2=gain
  case "$1" in
    opus) ffmpeg -hide_banner -loglevel error -y -i "$TMP/a.wav" -af "volume=${2}dB" -ar 48000 -c:a libopus -b:a "$OB" "$OUT/$STEM.opus" ;;
    m4a)  ffmpeg -hide_banner -loglevel error -y -i "$TMP/a.wav" -af "volume=${2}dB" -ar 48000 -c:a aac -b:a "$AB" -movflags +faststart "$OUT/$STEM.m4a" ;;
  esac
}
for EXT in opus m4a; do
  G="$GAIN"
  for pass in 1 2 3; do
    encode "$EXT" "$G"
    P=$(peak_of "$OUT/$STEM.$EXT")
    OVER=$(awk -v p="$P" 'BEGIN{print (p > -1.0) ? 1 : 0}')
    [ "$OVER" = 0 ] && break
    G=$(awk -v g="$G" -v p="$P" 'BEGIN{printf "%.2f", g - (p + 1.0) - 0.1}')
  done
  SR=$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of csv=p=0 "$OUT/$STEM.$EXT")
  echo "  $STEM.$EXT: ${SR} Hz, peak ${P} dBFS (gain ${G} dB, ${pass} pass)"
done
