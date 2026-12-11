#!/usr/bin/env node
/**
 * AUDIO-02 Batch 3 — download, licence-check, process and measure the CC0 combat/boss tracks,
 * then fill their numbers into web/src/audio/manifest.ts and AUDIO_ASSET_CREDITS.md.
 *
 * Run from the repo root (needs ffmpeg + ffprobe, Node 18+). Three steps, so a person reads
 * every licence before anything is imported:
 *
 *   node tools/audio02/fetch-cc0-music.mjs                 # 1. fetch pages, check licences, print notes; stops
 *   node tools/audio02/fetch-cc0-music.mjs --confirmed     # 2. download, process, measure -> lock file
 *   node tools/audio02/fetch-cc0-music.mjs --fill          # 3. write the numbers into manifest + credits
 *
 * Step 1 fails (exit 1) unless every page's License(s) field is exactly "CC0".
 * Downloads go to the OS temp folder, never into the repo; only processed files land in
 * web/public/audio/music/. The lock file (tools/audio02/cc0-music.lock.json) is the audit record:
 * page, file URL, SHA-256 of the original, licence text as read, date checked.
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TRACKS, checkLicence, fillPlaceholders, findFileUrl, hasPlaceholders, matchGain } from './cc0Music.mjs';

const LOCK = 'tools/audio02/cc0-music.lock.json';
const MUSIC_DIR = 'web/public/audio/music';
const REF = { file: `${MUSIC_DIR}/war-of-the-veyrmarch.opus`, gain: 0.5 }; // TRACKS.war_of_the_veyrmarch.gain
const UA = { 'user-agent': 'Mozilla/5.0 (veyrmarch audio import; manual licence review)' };
const args = new Set(process.argv.slice(2));
const today = new Date().toISOString().slice(0, 10);

const ff = (bin, a) => execFileSync(bin, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
/** ffmpeg prints its analysis (loudness, peaks) on stderr */
const stderrOf = (a) => {
  const r = spawnSync('ffmpeg', a, { encoding: 'utf8' });
  if (r.error) throw r.error;
  return (r.stderr ?? '') + (r.stdout ?? '');
};
const lufs = (f) => {
  const out = stderrOf(['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']);
  const m = [...out.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  return m ? Number(m[1]) : NaN;
};
const tailPeak = (f) => {
  const out = stderrOf(['-hide_banner', '-sseof', '-1', '-i', f, '-af', 'volumedetect', '-f', 'null', '-']);
  const m = /max_volume: (-?[\d.]+) dB/.exec(out);
  return m ? Number(m[1]) : -99;
};
const duration = (f) => Number(ff('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).trim());

async function get(url) {
  let r;
  try {
    r = await fetch(url, { headers: UA, redirect: 'follow' });
  } catch (e) {
    console.error(`\nCould not reach ${url} (${e.cause?.code ?? e.message}). Nothing was imported.`);
    process.exit(2);
  }
  if (!r.ok) {
    console.error(`\n${url} answered HTTP ${r.status}. Nothing was imported.`);
    process.exit(2);
  }
  return r;
}

const lock = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : {};

if (args.has('--fill')) {
  for (const path of ['web/src/audio/manifest.ts', 'AUDIO_ASSET_CREDITS.md']) {
    const src = readFileSync(path, 'utf8');
    if (!hasPlaceholders(src)) {
      console.log(`${path}: nothing to fill`);
      continue;
    }
    writeFileSync(path, fillPlaceholders(src, lock));
    console.log(`${path}: filled`);
  }
  process.exit(0);
}

// ---- step 1: licences (always re-checked, every run)
let allOk = true;
for (const t of TRACKS) {
  const html = await (await get(t.page)).text();
  const c = checkLicence(html);
  const fileUrl = findFileUrl(html, t.file);
  console.log(`\n${t.title}\n  page:     ${t.page}\n  author:   ${c.author || '?'}\n  licence:  ${c.licence ?? '(no License(s) field)'}  ${c.ok ? 'OK' : 'REJECTED: must be exactly CC0'}`);
  console.log(`  file:     ${fileUrl ?? 'NOT FOUND on the page'}`);
  if (c.notice) console.log(`  notice:   ${c.notice}`);
  if (c.warn) console.log(`  WARNING:  ${c.warn}`);
  if (!c.ok || !fileUrl) allOk = false;
  lock[t.id] = { ...(lock[t.id] ?? {}), title: t.title, page: t.page, fileUrl, author: c.author, licenceText: c.licence, notice: c.notice, licenceCheckedOn: today };
}
writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n');
if (!allOk) {
  console.error('\nStopped: a licence was not exactly CC0, or a file was missing. Nothing was downloaded.');
  process.exit(1);
}
if (!args.has('--confirmed')) {
  console.log('\nAll pages say CC0. Read the notices above (and the pages), then run again with --confirmed.');
  process.exit(0);
}

// ---- step 2: download, process, measure
if (!existsSync(REF.file)) throw new Error(`reference track missing: ${REF.file}`);
const refL = lufs(REF.file);
console.log(`\nreference loudness ${REF.file}: ${refL} LUFS (gain ${REF.gain})`);
for (const t of TRACKS) {
  const L = lock[t.id];
  const dir = join(tmpdir(), 'veyrmarch-cc0-audio', t.id);
  mkdirSync(dir, { recursive: true });
  const name = decodeURIComponent(new URL(L.fileUrl).pathname.split('/').pop());
  const raw = join(dir, name);
  const bytes = Buffer.from(await (await get(L.fileUrl)).arrayBuffer());
  writeFileSync(raw, bytes);
  L.originalName = name;
  L.sha256 = createHash('sha256').update(bytes).digest('hex');
  L.bytes = bytes.length;
  // --loop: no silence trim (keeps the composer's start and ending), music bitrates
  console.log(ff('bash', ['tools/audio02/process.sh', raw, MUSIC_DIR, t.stem, '--loop']).trim());
  const opus = `${MUSIC_DIR}/${t.stem}.opus`;
  L.durationSec = Math.round(duration(opus) * 100) / 100;
  L.lufs = lufs(opus);
  L.gain = matchGain(refL, REF.gain, L.lufs);
  // still loud in the last second: let the player fade it, as the manifest does for The Forgotten Kingdom
  L.outroFadeSec = tailPeak(opus) > -20 ? 4 : 0;
  L.importedOn = today;
  console.log(`  ${t.stem}: ${L.durationSec}s, ${L.lufs} LUFS -> gain ${L.gain}, outro fade ${L.outroFadeSec}s, sha256 ${L.sha256.slice(0, 12)}…`);
}
writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n');
console.log(`\nWrote ${LOCK}. Next: node tools/audio02/fetch-cc0-music.mjs --fill`);
