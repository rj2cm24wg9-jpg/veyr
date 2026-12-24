/**
 * VOICE-01: takes in what the connector made of a batch (README.md): fetches the takes, makes the two files the game
 * plays from each, and writes everything about them into manifest.json. Run build.mjs afterwards.
 *
 *   node --experimental-strip-types tools/voice/ingest.mjs <batch.json> <takes.json> --flow <flow id> --made 2026-12-24
 *
 * takes.json is {"<key>": "<https address or file>"}. All or nothing: if one take is broken or silent, nothing changes.
 * The same input a second time changes nothing either. Another take of a line is its next version, in files of a new
 * name, so nobody's browser goes on playing the old one.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { lineKey, plain } from "../../web/src/voice/key.ts";
import { clipFile } from "../../web/src/voice/pack.ts";
import { allLines } from "./lines.mjs";
import { CAST, args, at, count, hashOf, readManifest, readRetired, recorded, stop, writeManifest } from "./shared.mjs";

const RATE = 48000, STEP = RATE / 100;
/** silence kept before the first sound and after the last, in seconds, and the fades within it */
const LEAD = 0.03, TAIL = 0.16, FADE_IN = 0.004, FADE_OUT = 0.05;
/** how loud everybody is (LUFS), and the highest a peak may go (dBTP), in the file as it is played */
const LOUD = -17, PEAK = -1.5;
const CODECS = { opus: ["-c:a", "libopus", "-b:a", "40k"], m4a: ["-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart"] };
/** nothing under so many Hz: 24 dB an octave, and flat again a third above */
const above = (hz) => `highpass=f=${hz}:width_type=q:width=0.541,highpass=f=${hz}:width_type=q:width=1.307`;
/** rumble goes from what is heard; the words are looked for higher up, where a hum has nothing */
const RUMBLE = above(65), WORDS = above(120);

const ffmpeg = (options, input) => spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...options], { input, maxBuffer: 2 ** 28 });
const RAW = ["-f", "f32le", "-ar", String(RATE), "-ac", "1"];
const bytesOf = (x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength);

const samplesOf = (b) => new Float32Array(Uint8Array.from(b).buffer);

/** The samples of a take, or null when it cannot be read to its end without a fault. */
function decode(file, filter) {
  const r = ffmpeg(["-v", "error", "-xerror", "-err_detect", "explode", "-i", file, "-map", "0:a:0", "-af", filter, ...RAW, "pipe:1"]);
  return r.status || r.stderr.length || !r.stdout.length ? null : samplesOf(r.stdout);
}

/** The level of every 10 ms, in dB. */
function levels(x) {
  const out = [];
  for (let i = 0; i + STEP <= x.length; i += STEP) {
    let e = 0;
    for (let j = i; j < i + STEP; j++) e += x[j] * x[j];
    out.push(10 * Math.log10(e / STEP + 1e-12));
  }
  return out;
}

/**
 * Where the words are: from the first to the last 30 ms that are more than background. Measured against the take's own
 * loudest moment, 50 dB down, because a last "s" or a breath is that quiet; and never into the noise of a noisy take.
 */
function wordsIn(x) {
  const lv = levels(x), sorted = [...lv].sort((a, b) => a - b), loud = sorted.at(-3) ?? -120, floor = sorted[Math.floor(sorted.length / 10)];
  if (loud < -60) return null;
  const gate = Math.min(loud - 30, Math.max(loud - 50, floor + 8));
  let first = -1, last = 0, hole = { at: 0, seconds: 0 };
  for (let i = 0, run = 0; i < lv.length; i++) {
    run = lv[i] > gate ? run + 1 : 0;
    if (run < 3) continue;
    if (first < 0) first = i - 2;
    else if (run === 3 && (i - 2 - last) / 100 > hole.seconds) hole = { at: (last - first) / 100, seconds: (i - 2 - last) / 100 };
    last = i + 1;
  }
  return first < 0 ? null : { from: first * STEP, to: last * STEP, hole };
}

/** Loudness (LUFS) and true peak (dBTP) by EBU R 128, and the samples: of a file, or of samples given. */
function measure(from, input) {
  const r = ffmpeg(["-v", "info", ...(input ? RAW : []), "-i", from, "-af", "ebur128=peak=true:framelog=quiet", ...RAW, "pipe:1"], input), said = r.stderr.toString();
  return { x: samplesOf(r.stdout), lufs: Number(said.match(/I:\s+(\S+) LUFS/)[1]), peak: Number(said.match(/Peak:\s+(\S+) dBFS/)[1]) };
}
/** R 128 hears nothing shorter than 0.4 s, and would have one short word made far too loud: say it over and over for four seconds. */
function loudness(words) {
  const again = new Float32Array(words.length * Math.ceil(Math.max(1, (4 * RATE) / words.length)));
  for (let i = 0; i < again.length; i += words.length) again.set(words, i);
  return measure("pipe:0", bytesOf(again)).lufs;
}

/** The two files, as loud as everybody else's. Encoding moves peaks and loudness a little, so listen to the result and correct. */
function deliver(x, { from, to }, name) {
  const start = from - LEAD * RATE, y = new Float32Array(to + TAIL * RATE - start);
  for (let i = 0; i < y.length; i++) y[i] = (x[start + i] ?? 0) * Math.min(1, i / (FADE_IN * RATE), (y.length - 1 - i) / (FADE_OUT * RATE));
  const words = (z) => z.subarray(LEAD * RATE, LEAD * RATE + (to - from));
  let gain = LOUD - loudness(words(y)), ceiling = PEAK, made;
  for (let pass = 0; pass < 4; pass++) {
    // four times the rate, so that the limiter sees the peaks between the samples
    const chain = `[0]volume=${gain}dB,aresample=${RATE * 4},alimiter=limit=${10 ** (ceiling / 20)}:level=false:attack=2:release=60:latency=true,aresample=${RATE},asplit[a][b]`;
    const outs = Object.entries(CODECS).flatMap(([ext, codec], i) => ["-map", `[${"ab"[i]}]`, ...codec, "-fflags", "+bitexact", "-flags:a", "+bitexact", `${name}.${ext}`]);
    const r = ffmpeg(["-v", "error", ...RAW, "-i", "pipe:0", "-filter_complex", chain, ...outs], bytesOf(y));
    if (r.status) throw new Error(`ffmpeg: ${r.stderr}`);
    const files = Object.keys(CODECS).map((ext) => ({ ext, ...measure(`${name}.${ext}`), bytes: readFileSync(`${name}.${ext}`) }));
    made = { files, seconds: files[0].x.length / RATE, lufs: loudness(words(files[0].x)), peak: Math.max(...files.map((f) => f.peak)) };
    const over = made.peak - PEAK, short = LOUD - made.lufs;
    if (over <= 0.2 && Math.abs(short) <= 0.3) break;
    if (over > 0.2) ceiling -= over;
    if (Math.abs(short) > 0.3) gain += short;
  }
  return made;
}

/** What a person should hear for themselves before it goes in the game. */
function doubts(text, { from, to, hole }, made) {
  const seconds = (to - from) / RATE, pace = plain(text).length / seconds, out = [];
  // a word or two may take as long as they like
  if (plain(text).length >= 12 && pace > 26) out.push(`far too fast: ${pace.toFixed(0)} characters a second`);
  if (plain(text).length >= 12 && pace < 6) out.push(`far too slow: ${pace.toFixed(1)} characters a second`);
  if (hole.seconds > 1.2) out.push(`a hole of ${hole.seconds.toFixed(1)} s after ${hole.at.toFixed(1)} s`);
  if (Math.abs(made.lufs - LOUD) > 1) out.push(`could not be brought to ${LOUD} LUFS: ${made.lufs}`);
  if (made.peak > PEAK + 0.5) out.push(`peaks at ${made.peak} dB`);
  return out;
}

/** The take itself. Its address is signed and soon dead: it is used here and written down nowhere. */
function fetchTake(from) {
  if (!/^https?:/.test(from)) return existsSync(from) ? readFileSync(from) : null;
  const r = spawnSync("curl", ["-fsSL", "--proto", "=https", "--proto-redir", "=https", "--retry", "2", "--max-time", "120", "--url", from], { maxBuffer: 2 ** 28 });
  return r.status ? null : r.stdout;
}

const { values: o, positionals } = args({ flow: { type: "string" }, made: { type: "string" } }, true);
if (positionals.length !== 2 || !o.flow || !/^\d{4}-\d\d-\d\d$/.test(o.made ?? "")) stop("ingest.mjs <batch.json> <takes.json> --flow <flow id> --made <year-month-day>");
const [batch, takes] = positionals.map((f) => JSON.parse(readFileSync(f, "utf8")));
const { who, voice_id, model, settings } = batch, voice = CAST[who]?.voice;
if (voice?.id !== voice_id) stop(`This batch was made with another voice than the one cast.json gives ${who}.`);

const have = recorded(readManifest()), retired = readRetired(), live = recorded(allLines()), items = new Map(batch.items.map((i) => [i.key, i]));
const originalOf = (key, version) => at(`tools/voice/originals/${who}/${key}-${version.toString(36)}`);
/** A number no other take of this line has had: a browser keeps what it fetched under a name, and an original is the only copy of a take that was paid for. */
function nextVersion(key, had, take) {
  let v = (had?.version ?? retired[`${who}/${key}`] ?? 0) + 1;
  while (existsSync(originalOf(key, v)) && !readFileSync(originalOf(key, v)).equals(take)) v++;
  return v;
}
const wrong = [], ready = [], temp = mkdtempSync(join(tmpdir(), "voice-"));
let same = 0;
try {
  for (const key of Object.keys(takes)) if (!items.has(key)) wrong.push(`${key}: no such line in this batch`);
  for (const { key, text, prompt } of items.values()) {
    const line = live.get(`${who}/${key}`), had = have.get(`${who}/${key}`);
    if (!takes[key]) { console.log(`no take   ${key}  ${text}`); continue; }
    if (!line || lineKey(who, text) !== key) { wrong.push(`${key}: the game does not say this any more: ${text}`); continue; }
    const take = fetchTake(takes[key]);
    if (!take?.length) { wrong.push(`${key}: the take could not be fetched: ${text}`); continue; }
    const hash = hashOf({ text, prompt, voice_id, model, settings }), source = createHash("sha256").update(take).digest("hex");
    if (had?.hash === hash && had.source === source && had.files.every((f) => existsSync(at(`web/public/${f}`)))) { same++; continue; }
    const original = join(temp, key);
    writeFileSync(original, take);
    const x = decode(original, RUMBLE);
    if (!x) { wrong.push(`${key}: broken: ${text}`); continue; }
    const words = wordsIn(decode(original, WORDS));
    if (!words) { wrong.push(`${key}: silent: ${text}`); continue; }
    const made = deliver(x, words, original), version = nextVersion(key, had, take), base = clipFile(who, key, version).slice(1);
    ready.push({
      had, take, made, doubts: doubts(text, words, made),
      row: {
        who, key, version, text, prompt, where: line.where, channel: line.channel, voice: { id: voice.id, name: voice.name, source: voice.source }, model, settings, licence: voice.licence, hash,
        files: made.files.map((f) => `${base}.${f.ext}`), bytes: made.files.map((f) => f.bytes.length), seconds: Math.round(made.seconds * 100) / 100, lufs: made.lufs, peak: made.peak, source, flow: o.flow, made: o.made,
      },
    });
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
if (wrong.length) stop(`Nothing was changed. Put these right, or take them out of the takes:\n  ${wrong.join("\n  ")}`);

for (const { had, take, made, doubts, row } of ready) {
  const original = originalOf(row.key, row.version);
  mkdirSync(dirname(original), { recursive: true });
  writeFileSync(original, take);
  mkdirSync(dirname(at(`web/public/${row.files[0]}`)), { recursive: true });
  made.files.forEach((f, i) => writeFileSync(at(`web/public/${row.files[i]}`), f.bytes));
  for (const f of had?.files ?? []) rmSync(at(`web/public/${f}`), { force: true });
  have.set(`${who}/${row.key}`, row);
  console.log(`${had ? `take ${row.version} ` : "new    "}   ${row.key}  ${row.seconds.toFixed(2)} s  ${row.lufs.toFixed(1)} LUFS  ${row.peak.toFixed(1)} dB  ${row.text}`);
  for (const d of doubts) console.log(`  listen to it: ${d}`);
}
if (ready.length) writeManifest(have.values());
console.log(`${who}: ${count(ready.length)} recorded, ${count(same)} as they were. ${ready.length ? "Now run build.mjs." : ""}`.trim());
