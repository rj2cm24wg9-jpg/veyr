#!/usr/bin/env node
/**
 * AUDIO-02 Batch 2 — audio inventory + cue coverage + credits audit.
 *
 * Why this exists: the browser cannot list web/public/audio/, and the Batch 2
 * SFX catalog matches cues to files by NAME PATTERN (it was written without
 * seeing the repo). This script turns what is really on disk into a JSON
 * manifest the game imports, and prints exactly which stems each cue will use,
 * so you can check them before shipping.
 *
 * Usage (from repo root):
 *   node tools/audio02/inventory.mjs                     # write manifest + print report
 *   node tools/audio02/inventory.mjs --credits AUDIO_ASSET_CREDITS.md
 *                                                        # also list files on disk not in credits
 *   node tools/audio02/inventory.mjs --check             # exit 1 if manifest is stale
 *
 * Output: web/src/audio/audio02/audioInventory.generated.json
 * Node 18+, no dependencies.
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, extname, basename } from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};

const ROOT = opt('--root') ?? 'web/public/audio';
const OUT = opt('--out') ?? 'web/src/audio/audio02/audioInventory.generated.json';
const AUDIO_EXT = new Set(['.opus', '.ogg', '.webm', '.m4a', '.mp3', '.wav', '.flac', '.aac']);

if (!existsSync(ROOT)) {
  console.error(`No ${ROOT} — run from the repo root.`);
  process.exit(2);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (AUDIO_EXT.has(extname(name).toLowerCase())) out.push(p);
  }
  return out;
}

const files = walk(ROOT);
const stems = {};
for (const f of files) {
  const rel = relative(ROOT, f).split('\\').join('/');
  const ext = extname(rel).slice(1).toLowerCase();
  const stem = rel.slice(0, -(ext.length + 1));
  (stems[stem] ??= []).push(ext);
}
for (const k of Object.keys(stems)) stems[k].sort();

const manifest = { root: ROOT, fileCount: files.length, stems };
const json = JSON.stringify(manifest, null, 2) + '\n';

if (flag('--check')) {
  const cur = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (cur !== json) {
    console.error(`${OUT} is stale — re-run without --check.`);
    process.exit(1);
  }
  console.log(`${OUT} up to date (${files.length} files).`);
} else {
  writeFileSync(OUT, json);
  console.log(`Wrote ${OUT}: ${files.length} files, ${Object.keys(stems).length} stems.`);
}

// Stems missing one of the two shipped formats.
const odd = Object.entries(stems).filter(([, e]) => !(e.includes('m4a') && (e.includes('opus') || e.includes('webm') || e.includes('ogg'))));
if (odd.length) {
  console.log(`\n${odd.length} stem(s) without both Opus/WebM/Ogg AND m4a (Safari or Chrome may miss them):`);
  for (const [s, e] of odd) console.log(`  ${s}  [${e.join(', ')}]`);
}

// Cue coverage report (uses the same rules as sfxCatalog.ts, via tsx if available).
try {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync(process.execPath, ['--experimental-strip-types', 'tools/audio02/coverage.ts', OUT], { encoding: 'utf8' });
  console.log('\n' + out);
} catch (e) {
  console.log('\n(Cue coverage report skipped: needs `node --experimental-strip-types tools/audio02/coverage.ts` — tsx not found.)');
}

// Credits audit.
const creditsPath = opt('--credits');
if (creditsPath) {
  const credits = readFileSync(creditsPath, 'utf8').toLowerCase();
  // Per stem: a credits row naming the stem OR any one of its files counts.
  const missing = Object.entries(stems).filter(([stem, exts]) => {
    const name = stem.split('/').pop().toLowerCase();
    return !credits.includes(name) && !exts.some((e) => credits.includes(`${name}.${e}`));
  });
  const total = Object.keys(stems).length;
  console.log(`\nCredits audit vs ${creditsPath}: ${total - missing.length}/${total} stems mentioned.`);
  for (const [stem, exts] of missing) console.log(`  NOT IN CREDITS: ${stem}  [${exts.join(', ')}]`);
  if (missing.length && flag('--strict')) process.exit(1);
}
