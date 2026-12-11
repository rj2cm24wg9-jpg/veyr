#!/usr/bin/env node
/**
 * AUDIO-02 Batch 5 — import CC0 recordings for five nature sounds: owl, wolf, crow, thunder, citadel drips.
 *
 * Run from the repo root (needs ffmpeg + ffprobe + unzip, Node 18+). Four steps:
 *
 *   1. node tools/audio02/nature.mjs                 re-check every pack's licence on its OpenGameArt page.
 *                                                    Only exactly "CC0" passes (samples.test.ts requires every
 *                                                    non-ElevenLabs effect to be registered CC0-1.0). Exit 1 otherwise.
 *   2. node tools/audio02/nature.mjs --fetch         step 1, then download and unpack the packs into the work folder
 *                                                    (never into the repo) and write <work>/audition.html to listen.
 *   3. edit tools/audio02/nature-picks.json          the chosen takes. A take may carry "start" and "duration"
 *                                                    (seconds) to cut one section out of a long recording.
 *   4. node tools/audio02/nature.mjs --import        step 1, then process every pick as in AUDIO-01 (process.sh),
 *                                                    write web/public/audio/sfx/<id>_<n>.opus/.m4a, the take counts
 *                                                    in web/src/audio/samples.ts, the credits rows, the asset
 *                                                    register rows, and regenerate audioInventory.generated.json.
 *
 * An import replaces the previous one: files, credit rows and register rows of these five sounds that the picks no
 * longer name are deleted. With no picks at all, every nature file is removed and the game synthesises as before.
 * Options: --repo <dir> (default .), --picks <file>, --work <dir> (default <os tmp>/veyrmarch-nature).
 * Register fields never contain commas (they are replaced by semicolons).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLicence, findFileUrl } from './cc0Music.mjs';

export const IDS = ['owl', 'wolf', 'crow', 'thunder', 'drip'];
/** played from a spot in the world, so downmixed to mono (a PannerNode works on mono) */
export const PLACED = new Set(['owl', 'wolf', 'crow']);
const HERE = fileURLToPath(new URL('.', import.meta.url));
const PROCESS = join(HERE, 'process.sh');
const UA = { 'user-agent': 'Mozilla/5.0 (veyrmarch audio import; manual licence review)' };
const AUDIO = /\.(wav|ogg|oga|flac|mp3|opus|m4a|aif|aiff)$/i;
const OWNED = new RegExp(`^(${IDS.join('|')})_(\\d+)\\.(opus|m4a)$`);
const BEGIN = '<!-- nature:begin -->';
const END = '<!-- nature:end -->';

// ------------------------------------------------------------------ picks

/**
 * picks file shape:
 *   { "packs": { "<packId>": { "page": "https://opengameart.org/content/...", "archive": "<file name on the page>",
 *                              "title": "...", "author": "..." (used only when the page names none) } },
 *     "takes": { "owl": [ { "pack": "<packId>", "file": "<file name inside the archive>",
 *                           "start": 20, "duration": 14, "note": "..." } ], "wolf": [], ... } }
 */
export function validatePicks(p) {
  const bad = (m) => {
    throw new Error(`nature-picks.json: ${m}`);
  };
  if (!p || typeof p !== 'object') bad('not an object');
  const packs = p.packs ?? {};
  const takes = p.takes ?? {};
  for (const [k, v] of Object.entries(packs)) {
    if (!v || typeof v.page !== 'string' || !/^https:\/\/opengameart\.org\/content\//.test(v.page)) bad(`pack "${k}" needs an https://opengameart.org/content/ page`);
    if (typeof v.archive !== 'string' || !v.archive) bad(`pack "${k}" needs the archive file name as listed on its page`);
  }
  for (const [id, list] of Object.entries(takes)) {
    if (!IDS.includes(id)) bad(`unknown sound "${id}" (known: ${IDS.join(', ')})`);
    if (!Array.isArray(list)) bad(`takes.${id} must be a list`);
    list.forEach((t, i) => {
      const w = `takes.${id}[${i}]`;
      if (!t || !packs[t.pack]) bad(`${w}: pack "${t?.pack}" is not in "packs"`);
      if (typeof t.file !== 'string' || !t.file) bad(`${w}: "file" is missing`);
      for (const k of ['start', 'duration']) if (t[k] !== undefined && !(Number.isFinite(t[k]) && t[k] >= 0)) bad(`${w}: "${k}" must be a number of seconds >= 0`);
      if (t.duration !== undefined && !(t.duration > 0)) bad(`${w}: "duration" must be > 0`);
      if (t.start !== undefined && t.duration === undefined) bad(`${w}: "start" needs a "duration"`);
    });
  }
  return { packs, takes: Object.fromEntries(IDS.map((id) => [id, takes[id] ?? []])) };
}

// --------------------------------------------------------------- step 1

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Fetch each pack page and apply the licence gate (exactly "CC0"); never throws on a bad licence. */
export async function checkPacks(picks, fetchFn, log = console.log) {
  const out = {};
  for (const [key, pk] of Object.entries(picks.packs)) {
    const r = await fetchFn(pk.page, { headers: UA, redirect: 'follow' });
    if (!r.ok) throw new Error(`${pk.page} answered HTTP ${r.status}. Nothing was imported.`);
    const html = await r.text();
    const c = checkLicence(html);
    const fileUrl = findFileUrl(html, new RegExp(`^${esc(pk.archive)}$`, 'i'));
    out[key] = { ...c, fileUrl, page: pk.page, title: pk.title ?? key, author: c.author || pk.author || '' };
    log(`\n${key}: ${out[key].title}\n  page:     ${pk.page}\n  author:   ${out[key].author || '?'}\n  licence:  ${c.licence ?? '(no License(s) field)'}  ${c.ok ? 'OK' : 'REJECTED: must be exactly CC0'}\n  archive:  ${fileUrl ?? 'NOT FOUND on the page'}`);
    if (c.notice) log(`  notice:   ${c.notice}`);
    if (c.warn) log(`  WARNING:  ${c.warn}`);
  }
  const ok = Object.values(out).every((c) => c.ok && c.fileUrl);
  return { packs: out, ok };
}

// --------------------------------------------------------------- step 2

function walk(dir, out = []) {
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function unpack(archive, dest) {
  mkdirSync(dest, { recursive: true });
  const n = archive.toLowerCase();
  if (AUDIO.test(n)) copyFileSync(archive, join(dest, basename(archive)));
  else if (n.endsWith('.zip')) execFileSync('unzip', ['-q', '-o', archive, '-d', dest]);
  else if (n.endsWith('.7z')) execFileSync('7z', ['x', '-y', `-o${dest}`, archive], { stdio: 'ignore' });
  else if (/\.(tar|tar\.gz|tgz|tar\.bz2)$/.test(n)) execFileSync('tar', ['-xf', archive, '-C', dest]);
  else throw new Error(`cannot unpack ${basename(archive)}: only zip, 7z, tar and single audio files are supported`);
}

/** Download and unpack the packs into `work/<packId>/x/`. Returns the file hashes. */
export async function fetchPacks(picks, checked, work, fetchFn, log = console.log) {
  const info = {};
  for (const key of Object.keys(picks.packs)) {
    const c = checked[key];
    const dir = join(work, key);
    mkdirSync(dir, { recursive: true });
    const name = decodeURIComponent(new URL(c.fileUrl).pathname.split('/').pop());
    const r = await fetchFn(c.fileUrl, { headers: UA, redirect: 'follow' });
    if (!r.ok) throw new Error(`${c.fileUrl} answered HTTP ${r.status}. Nothing was imported.`);
    const bytes = Buffer.from(await r.arrayBuffer());
    writeFileSync(join(dir, name), bytes);
    rmSync(join(dir, 'x'), { recursive: true, force: true });
    unpack(join(dir, name), join(dir, 'x'));
    info[key] = { archiveName: name, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length };
    log(`  ${key}: ${name} (${bytes.length} bytes), ${walk(join(dir, 'x')).filter((f) => AUDIO.test(f)).length} audio files`);
  }
  return info;
}

export function writeAudition(picks, work) {
  const rows = [];
  for (const key of Object.keys(picks.packs)) {
    const root = join(work, key, 'x');
    if (!existsSync(root)) continue;
    rows.push(`<h2>${key}</h2>`);
    for (const f of walk(root).filter((p) => AUDIO.test(p))) {
      const rel = relative(work, f).split('\\').join('/');
      const picked = IDS.filter((id) => picks.takes[id].some((t) => t.pack === key && t.file.toLowerCase() === basename(f).toLowerCase()));
      rows.push(`<div><code>${relative(root, f)}</code> ${picked.length ? `<b>picked: ${picked.join(', ')}</b>` : ''}<br><audio controls preload="none" src="${encodeURI(rel)}"></audio></div>`);
    }
  }
  const page = work + '/audition.html';
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Veyrmarch nature audition</title><style>body{font:14px sans-serif;margin:2em}div{margin:.6em 0}</style><h1>Nature audition</h1><p>Put the file names you like in tools/audio02/nature-picks.json.</p>${rows.join('\n')}`);
  return page;
}

// --------------------------------------------------------------- step 4

const ff = (bin, a) => execFileSync(bin, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const duration = (f) => Number(ff('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).trim());
/** register fields never contain commas */
export const noComma = (s) => String(s).replace(/\s*,\s*/g, '; ');
const csvRow = (cols) => cols.map(noComma).join(',');

function findSource(root, name) {
  const hit = walk(root).find((p) => AUDIO.test(p) && basename(p).toLowerCase() === name.toLowerCase());
  if (!hit) throw new Error(`"${name}" is not in the unpacked pack (${relative(process.cwd(), root)})`);
  return hit;
}

/** Process every pick into `stage`, returning the rows to record. Nothing in the repo is touched. */
export function processTakes(picks, checked, hashes, work, stage, today, log = console.log) {
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  const made = [];
  for (const id of IDS) {
    picks.takes[id].forEach((t, i) => {
      const n = i + 1;
      const stem = `${id}_${n}`;
      let src = findSource(join(work, t.pack, 'x'), t.file);
      const cut = t.duration !== undefined;
      if (cut) {
        const total = duration(src);
        const start = t.start ?? 0;
        if (start + t.duration > total + 0.05) throw new Error(`${id}[${i}] ${t.file}: ${start} s + ${t.duration} s runs past the end of the recording (${total.toFixed(2)} s)`);
        // a cut section keeps its exact length (process.sh --loop does not trim silence); short fades hide the cut
        const fo = Math.min(0.4, t.duration / 4);
        const wav = join(stage, `${stem}.cut.wav`);
        ff('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(start), '-t', String(t.duration), '-i', src, '-af', `afade=t=in:d=0.03,afade=t=out:st=${(t.duration - fo).toFixed(3)}:d=${fo.toFixed(3)}`, '-c:a', 'pcm_f32le', wav]);
        src = wav;
      }
      const flags = [cut ? '--loop' : '', PLACED.has(id) ? '--mono' : ''].filter(Boolean);
      log(ff('bash', [PROCESS, src, stage, stem, ...flags]).trim());
      if (cut) {
        const got = duration(join(stage, `${stem}.opus`));
        if (Math.abs(got - t.duration) > 0.05) throw new Error(`${stem}: cut should be ${t.duration} s but is ${got.toFixed(3)} s`);
      }
      rmSync(join(stage, `${stem}.cut.wav`), { force: true });
      const c = checked[t.pack];
      made.push({ id, n, stem, take: t, pack: t.pack, c, h: hashes[t.pack], cut, mono: PLACED.has(id), seconds: Math.round(duration(join(stage, `${stem}.opus`)) * 100) / 100, today });
    });
  }
  return made;
}

const how = (m) =>
  `${m.cut ? `Cut ${m.take.start ?? 0} s to ${(m.take.start ?? 0) + m.take.duration} s; fades 30 ms in and out. ` : 'Leading and trailing silence trimmed (-60 dB). '}Peak-normalised to -1 dBFS, resampled to 48 kHz ${m.mono ? 'mono' : 'stereo'}; encoded to ${m.cut ? 'Opus 128 kbps in Ogg and AAC-LC 160 kbps' : 'Opus 96 kbps in Ogg and AAC-LC 128 kbps'} in MP4`;
const useOf = (id) =>
  ({ owl: 'Far-off owl at night: played from a random spot 35-70 m away', wolf: 'Far-off wolf at night: played from a random spot 35-70 m away', crow: 'Crow over the ash: played from a random spot 35-70 m away', thunder: 'Thunder in the keep and Finlay storms: panned left or right', drip: 'Water dripping in the citadel: panned left or right' })[id];

export function registerRows(made) {
  const rows = [];
  for (const m of made)
    for (const ext of ['m4a', 'opus'])
      rows.push(
        csvRow([
          `audio/sfx/${m.stem}.${ext}`,
          m.c.page,
          'CC0-1.0',
          m.c.author,
          `OGA page checked ${m.today}`,
          how(m),
          'n',
          `Original file ${m.take.file} from archive ${m.h.archiveName} (${m.c.fileUrl}); sha256 of the archive ${m.h.sha256}; CC0 on the OGA page. Credits: AUDIO_ASSET_CREDITS.md. AUDIO-02 Batch 5: recorded nature sound`,
          'audio',
          'yes',
          '',
          'sound effects (web/src/audio/samples.ts)',
        ]),
      );
  return rows;
}

export function creditsBlock(made) {
  if (!made.length) return '';
  const rows = made.map(
    (m) =>
      `| \`audio/sfx/${m.stem}\` (.opus, .m4a) | \`${m.take.file}\` | ${m.c.title} | ${m.c.author || '?'} | ${m.c.page} (file: ${m.c.fileUrl}) | CC0 1.0; OGA page checked ${m.today} | Not required (CC0). Credited: ${m.c.author || '?'} | ${m.today} | ${how(m)}; ${m.seconds} s | ${useOf(m.id)} |`,
  );
  return `${BEGIN}\n## Batch AUDIO-02 Batch 5: nature sounds\n\nEvery file here is **CC0 1.0**; the licence field of each pack's OpenGameArt page read exactly \`CC0\` when imported (\`node tools/audio02/nature.mjs\`). Each sound ships as \`<name>.opus\` and \`<name>.m4a\`.\n\n| File (under \`web/public/\`) | Original name | Pack | Creator | Source URL | Licence / version | Attribution | Date imported | Modifications | Use in game |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n${END}\n`;
}

/** Remove the old nature rows and block, then write the new ones. Pure text in, text out. */
export function updateRegister(text, made) {
  const lines = text.split('\n').filter((l) => !/^audio\/sfx\/(owl|wolf|crow|thunder|drip)_\d+\.(opus|m4a),/.test(l));
  const rows = registerRows(made);
  if (rows.length) {
    let at = -1;
    lines.forEach((l, i) => {
      if (l.startsWith('audio/sfx/')) at = i;
    });
    if (at < 0) throw new Error('ASSET_REGISTER.csv has no audio/sfx rows to insert after');
    lines.splice(at + 1, 0, ...rows);
  }
  return lines.join('\n');
}

export function updateCredits(text, made) {
  const i = text.indexOf(BEGIN);
  if (i >= 0) {
    const j = text.indexOf(END, i);
    if (j < 0) throw new Error('AUDIO_ASSET_CREDITS.md has a nature:begin marker without nature:end');
    text = text.slice(0, i) + text.slice(j + END.length).replace(/^\n\n?/, '');
  }
  const block = creditsBlock(made);
  if (!block) return text;
  const at = text.indexOf('## Licence evidence');
  if (at < 0) throw new Error('AUDIO_ASSET_CREDITS.md has no "## Licence evidence" section to insert before');
  return text.slice(0, at) + block + '\n' + text.slice(at);
}

export function updateSamples(src, counts) {
  for (const id of IDS) {
    const re = new RegExp(`^(\\s*${id}: )\\d+,`, 'm');
    if (!re.test(src)) throw new Error(`samples.ts has no "${id}: <n>," line (between nature:begin and nature:end)`);
    src = src.replace(re, `$1${counts[id]},`);
  }
  return src;
}

/** Replace the previous import with the processed takes. */
export function install(repo, stage, made) {
  const sfx = join(repo, 'web/public/audio/sfx');
  mkdirSync(sfx, { recursive: true });
  let removed = 0;
  for (const f of readdirSync(sfx))
    if (OWNED.test(f)) {
      rmSync(join(sfx, f));
      removed++;
    }
  for (const m of made) for (const ext of ['opus', 'm4a']) copyFileSync(join(stage, `${m.stem}.${ext}`), join(sfx, `${m.stem}.${ext}`));
  const edit = (path, fn) => {
    const p = join(repo, path);
    const a = readFileSync(p, 'utf8');
    const b = fn(a);
    if (a !== b) writeFileSync(p, b);
  };
  const counts = Object.fromEntries(IDS.map((id) => [id, made.filter((m) => m.id === id).length]));
  edit('web/src/audio/samples.ts', (s) => updateSamples(s, counts));
  edit('AUDIO_ASSET_CREDITS.md', (s) => updateCredits(s, made));
  edit('Docs/art/ASSET_REGISTER.csv', (s) => updateRegister(s, made));
  try {
    const out = join(repo, 'web/src/audio/audio02/audioInventory.generated.json');
    execFileSync(process.execPath, [join(HERE, 'inventory.mjs'), '--root', join(repo, 'web/public/audio'), '--out', out], { cwd: repo, stdio: 'ignore' });
  } catch (e) {
    throw new Error(`audioInventory.generated.json could not be regenerated: ${e.message}`);
  }
  return { counts, removed };
}

// ------------------------------------------------------------------ CLI

export async function main(argv, { fetch: fetchFn = globalThis.fetch, log = console.log } = {}) {
  const args = argv.slice();
  const opt = (n, d) => {
    const i = args.indexOf(n);
    return i >= 0 ? args[i + 1] : d;
  };
  const repo = opt('--repo', '.');
  const picksPath = opt('--picks', join(repo, 'tools/audio02/nature-picks.json'));
  const work = opt('--work', join(tmpdir(), 'veyrmarch-nature'));
  const picks = validatePicks(JSON.parse(readFileSync(picksPath, 'utf8')));
  const importing = args.includes('--import');
  const today = new Date().toISOString().slice(0, 10);
  // an import looks only at the packs a take uses; checking and --fetch look at every listed pack
  const used = new Set(IDS.flatMap((id) => picks.takes[id].map((t) => t.pack)));
  const scoped = { ...picks, packs: Object.fromEntries(Object.entries(picks.packs).filter(([k]) => !importing || used.has(k))) };

  // 1. licences, every run
  let checked = { ok: true, packs: {} };
  try {
    checked = await checkPacks(scoped, fetchFn, log);
  } catch (e) {
    log(String(e.message));
    return 2;
  }
  if (!checked.ok) {
    log('\nStopped: a licence was not exactly CC0, or an archive was missing on its page. Nothing was downloaded or imported.');
    return 1;
  }
  if (!importing && !args.includes('--fetch')) {
    log(Object.keys(scoped.packs).length ? '\nAll pages say CC0. Read the notices above, then run with --fetch to download and audition.' : '\nNo packs in the picks file: nothing to check (the game uses its synthesised sounds).');
    return 0;
  }

  // 2. download + audition
  let hashes = {};
  if (Object.keys(scoped.packs).length) {
    log('\nDownloading…');
    hashes = await fetchPacks(scoped, checked.packs, work, fetchFn, log);
    log(`\nAudition page: ${writeAudition(picks, work)}`);
  }
  if (!importing) return 0;

  // 3 + 4. process the picks, then replace the previous import
  const stage = join(work, '_processed');
  const made = processTakes(picks, checked.packs, hashes, work, stage, today, log);
  const r = install(repo, stage, made);
  log(`\nImported ${made.length} take(s): ${IDS.map((id) => `${id} ${r.counts[id]}`).join(', ')}. Removed ${r.removed} old file(s).`);
  log('Next: run the tests (npm test in web/) and tsc, then commit the files above.');
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(e.message);
      process.exit(2);
    },
  );
}
