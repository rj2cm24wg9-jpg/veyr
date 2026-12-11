/**
 * AUDIO-02 Batch 5 — nature.mjs tested offline: fake OpenGameArt pages and fake packs, a scratch copy of the files
 * the tool edits. Run: node --test tools/audio02/nature.test.mjs   (needs ffmpeg, ffprobe, zip, unzip)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDS, main, noComma, updateCredits, updateRegister, updateSamples, validatePicks } from './nature.mjs';

const REAL = fileURLToPath(new URL('../..', import.meta.url));
/** the real files with no nature takes in them, so the tests do not depend on what has been imported */
const BASE = {
  'web/src/audio/samples.ts': (t) => updateSamples(t, Object.fromEntries(IDS.map((id) => [id, 0]))),
  'AUDIO_ASSET_CREDITS.md': (t) => updateCredits(t, []),
  'Docs/art/ASSET_REGISTER.csv': (t) => updateRegister(t, []),
};
const base = (f) => BASE[f](readFileSync(join(REAL, f), 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'nature-test-'));

// ---- fake OpenGameArt: pages with a licence field, and packs that are real zips of real (generated) audio
const gen = (path, secs, src) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', src, '-t', String(secs), path]);
function makePack(name, files) {
  const dir = join(tmp, 'src', name);
  mkdirSync(dir, { recursive: true });
  for (const [f, secs, src] of files) gen(join(dir, f), secs, src);
  const zip = join(tmp, 'src', `${name}.zip`);
  execFileSync('zip', ['-q', '-r', zip, '.'], { cwd: dir });
  return readFileSync(zip);
}
const packs = {
  '/sites/default/files/wolves.zip': makePack('wolves', [['howl_a.wav', 3, 'sine=f=300:r=44100'], ['howl_b.wav', 2, 'sine=f=420:r=44100']]),
  '/sites/default/files/birds.zip': makePack('birds', [['owl.wav', 2, 'sine=f=500:r=44100'], ['crow.wav', 1.5, 'anoisesrc=r=44100:c=white:a=0.3']]),
  '/sites/default/files/rain.zip': makePack('rain', [['rain_long.wav', 40, 'anoisesrc=r=44100:c=pink:a=0.4']]),
  '/sites/default/files/water.zip': makePack('water', [['drip1.wav', 1, 'sine=f=1800:r=44100']]),
};
const page = (licence, archive, author = 'rubberduck') =>
  `<html><body><h1>A pack</h1><p>Author: ${author} Friday, October 26, 2018 - 10:00</p><div>Preview: x</div><div>License(s): ${licence}</div><div>Copyright/Attribution Notice: none</div><div>File(s): <a href="https://opengameart.org/sites/default/files/${archive}">${archive}</a></div><div>Tags: a</div></body></html>`;
const pages = {
  'https://opengameart.org/content/wolves': page('CC0', 'wolves.zip'),
  'https://opengameart.org/content/birds': page('CC0', 'birds.zip', 'Someone Else'),
  'https://opengameart.org/content/rain': page('CC0', 'rain.zip', 'WuxiaScrub'),
  'https://opengameart.org/content/water': page('CC0', 'water.zip'),
  'https://opengameart.org/content/mixed': page('CC0 CC-BY 3.0', 'wolves.zip'),
  'https://opengameart.org/content/by': page('CC-BY 3.0', 'wolves.zip'),
  'https://opengameart.org/content/bysa': page('CC-BY-SA 4.0', 'birds.zip'),
};
const fakeFetch = async (url) => {
  const u = String(url);
  if (pages[u] !== undefined) return { ok: true, status: 200, text: async () => pages[u] };
  const path = new URL(u).pathname;
  if (packs[path]) return { ok: true, status: 200, arrayBuffer: async () => packs[path].buffer.slice(packs[path].byteOffset, packs[path].byteOffset + packs[path].length) };
  return { ok: false, status: 404, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) };
};

/** a scratch repo holding copies of the files the tool edits */
function scratch(name) {
  const repo = join(tmp, name);
  for (const f of ['web/src/audio/samples.ts', 'AUDIO_ASSET_CREDITS.md', 'Docs/art/ASSET_REGISTER.csv']) {
    mkdirSync(join(repo, f, '..'), { recursive: true });
    writeFileSync(join(repo, f), base(f));
  }
  mkdirSync(join(repo, 'web/public/audio/sfx'), { recursive: true });
  mkdirSync(join(repo, 'web/src/audio/audio02'), { recursive: true });
  return repo;
}
const PICKS = {
  packs: {
    wolves: { page: 'https://opengameart.org/content/wolves', archive: 'wolves.zip' },
    birds: { page: 'https://opengameart.org/content/birds', archive: 'birds.zip' },
    rain: { page: 'https://opengameart.org/content/rain', archive: 'rain.zip', title: 'Rain recording' },
    water: { page: 'https://opengameart.org/content/water', archive: 'water.zip' },
  },
  takes: {
    owl: [{ pack: 'birds', file: 'owl.wav' }],
    wolf: [{ pack: 'wolves', file: 'howl_a.wav' }],
    crow: [{ pack: 'birds', file: 'crow.wav' }],
    thunder: [{ pack: 'rain', file: 'rain_long.wav', start: 20, duration: 14 }],
    drip: [{ pack: 'water', file: 'drip1.wav' }],
  },
};
const run = (repo, picks, extra = []) => {
  const p = join(repo, 'picks.json');
  writeFileSync(p, JSON.stringify(picks));
  const lines = [];
  return main(['--repo', repo, '--picks', p, '--work', join(repo, '_work'), ...extra], { fetch: fakeFetch, log: (s) => lines.push(s) }).then((code) => ({ code, out: lines.join('\n') }));
};
const sfx = (repo) => readdirSync(join(repo, 'web/public/audio/sfx')).filter((f) => /^(owl|wolf|crow|thunder|drip)_/.test(f));
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim());
const count = (repo, id) => Number(new RegExp(`^\\s*${id}: (\\d+),`, 'm').exec(readFileSync(join(repo, 'web/src/audio/samples.ts'), 'utf8'))[1]);
const natureRows = (repo) => readFileSync(join(repo, 'Docs/art/ASSET_REGISTER.csv'), 'utf8').split('\n').filter((l) => /^audio\/sfx\/(owl|wolf|crow|thunder|drip)_/.test(l));

test('the licence gate rejects "CC0 CC-BY 3.0", "CC-BY 3.0" and CC-BY-SA, and imports nothing', async () => {
  for (const [slug, archive] of [['mixed', 'wolves.zip'], ['by', 'wolves.zip'], ['bysa', 'birds.zip']]) {
    const repo = scratch(`reject-${slug}`);
    const picks = { packs: { p: { page: `https://opengameart.org/content/${slug}`, archive } }, takes: { wolf: [{ pack: 'p', file: archive === 'wolves.zip' ? 'howl_a.wav' : 'owl.wav' }] } };
    for (const extra of [[], ['--fetch'], ['--import']]) {
      const { code, out } = await run(repo, picks, extra);
      assert.equal(code, 1, `${slug} ${extra}`);
      assert.match(out, /REJECTED: must be exactly CC0/);
      assert.deepEqual(sfx(repo), [], 'nothing imported');
      assert.equal(existsSync(join(repo, '_work', 'p')), false, 'nothing downloaded');
    }
    assert.equal(count(repo, 'wolf'), 0);
  }
});

test('a missing archive on the page, or a missing page, stops the run', async () => {
  const repo = scratch('missing');
  let r = await run(repo, { packs: { p: { page: 'https://opengameart.org/content/wolves', archive: 'nothere.zip' } }, takes: { wolf: [{ pack: 'p', file: 'x.wav' }] } }, ['--import']);
  assert.equal(r.code, 1);
  r = await run(repo, { packs: { p: { page: 'https://opengameart.org/content/gone', archive: 'a.zip' } }, takes: { wolf: [{ pack: 'p', file: 'x.wav' }] } }, ['--import']);
  assert.equal(r.code, 2);
  assert.deepEqual(sfx(repo), []);
});

test('picks are validated', () => {
  assert.throws(() => validatePicks({ packs: {}, takes: { dragon: [] } }), /unknown sound "dragon"/);
  assert.throws(() => validatePicks({ packs: {}, takes: { owl: [{ pack: 'x', file: 'a.wav' }] } }), /not in "packs"/);
  assert.throws(() => validatePicks({ packs: { p: { page: 'http://elsewhere.example/x', archive: 'a.zip' } }, takes: {} }), /opengameart\.org/);
  assert.throws(() => validatePicks({ packs: { p: { page: 'https://opengameart.org/content/x', archive: 'a.zip' } }, takes: { owl: [{ pack: 'p', file: 'a.wav', start: 3 }] } }), /needs a "duration"/);
  assert.throws(() => validatePicks({ packs: { p: { page: 'https://opengameart.org/content/x', archive: 'a.zip' } }, takes: { owl: [{ pack: 'p', file: 'a.wav', start: -1, duration: 2 }] } }), /"start"/);
  assert.equal(validatePicks({ packs: {}, takes: {} }).takes.owl.length, 0);
});

test('no picks: the tree is left exactly as it was', async () => {
  const repo = scratch('empty');
  const before = ['web/src/audio/samples.ts', 'AUDIO_ASSET_CREDITS.md', 'Docs/art/ASSET_REGISTER.csv'].map((f) => readFileSync(join(repo, f), 'utf8'));
  const { code } = await run(repo, { packs: {}, takes: {} }, ['--import']);
  assert.equal(code, 0);
  assert.deepEqual(['web/src/audio/samples.ts', 'AUDIO_ASSET_CREDITS.md', 'Docs/art/ASSET_REGISTER.csv'].map((f) => readFileSync(join(repo, f), 'utf8')), before);
  assert.deepEqual(sfx(repo), []);
});

test('imports 5 takes with thunder cut to exactly 14 s; smaller re-imports delete the leftovers and their rows', async () => {
  const repo = scratch('import');
  const sfxDir = join(repo, 'web/public/audio/sfx');
  const ch = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim());
  const stems = (list) => list.flatMap((s) => [`${s}.m4a`, `${s}.opus`]).sort();
  const inventory = () => Object.keys(JSON.parse(readFileSync(join(repo, 'web/src/audio/audio02/audioInventory.generated.json'), 'utf8')).stems).filter((s) => /^sfx\/(owl|wolf|crow|thunder|drip)_/.test(s)).sort();

  // 1. five takes, one per sound
  let r = await run(repo, PICKS, ['--import']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(sfx(repo).sort(), stems(['crow_1', 'drip_1', 'owl_1', 'thunder_1', 'wolf_1']));
  assert.deepEqual(IDS.map((id) => count(repo, id)), [1, 1, 1, 1, 1]);
  for (const ext of ['opus', 'm4a']) assert.ok(Math.abs(dur(join(sfxDir, `thunder_1.${ext}`)) - 14) <= 0.05, `thunder_1.${ext} is ${dur(join(sfxDir, `thunder_1.${ext}`))} s`);
  // placed voices are mono (a PannerNode works on mono); thunder keeps its channels
  assert.equal(ch(join(sfxDir, 'owl_1.opus')), 1);
  assert.equal(ch(join(sfxDir, 'wolf_1.m4a')), 1);
  // register: 10 rows, 12 columns each, never a comma inside a field, CC0-1.0; the credits name every stem
  const rows = natureRows(repo);
  assert.equal(rows.length, 10);
  for (const row of rows) {
    assert.equal(row.split(',').length, 12, row);
    assert.match(row, /,CC0-1\.0,/);
  }
  const credits = readFileSync(join(repo, 'AUDIO_ASSET_CREDITS.md'), 'utf8');
  for (const s of ['owl_1', 'wolf_1', 'crow_1', 'thunder_1', 'drip_1']) assert.ok(credits.includes(`\`audio/sfx/${s}\``), s);
  assert.match(credits, /WuxiaScrub/);
  assert.match(credits, /Cut 20 s to 34 s/);
  assert.deepEqual(inventory(), ['sfx/crow_1', 'sfx/drip_1', 'sfx/owl_1', 'sfx/thunder_1', 'sfx/wolf_1']);

  // 2. a smaller import (owl, and two wolf takes whose note has commas): crow, thunder and drips go, wolf_2 arrives
  const second = {
    packs: { wolves: PICKS.packs.wolves, birds: PICKS.packs.birds },
    takes: { owl: PICKS.takes.owl, wolf: [{ pack: 'wolves', file: 'howl_a.wav' }, { pack: 'wolves', file: 'howl_b.wav', note: 'a, b, c' }] },
  };
  r = await run(repo, second, ['--import']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(sfx(repo).sort(), stems(['owl_1', 'wolf_1', 'wolf_2']));
  assert.deepEqual(IDS.map((id) => count(repo, id)), [1, 2, 0, 0, 0]);
  assert.equal(natureRows(repo).length, 6);
  for (const row of natureRows(repo)) assert.equal(row.split(',').length, 12, row);
  let c = readFileSync(join(repo, 'AUDIO_ASSET_CREDITS.md'), 'utf8');
  for (const s of ['crow_1', 'thunder_1', 'drip_1']) assert.ok(!c.includes(`\`audio/sfx/${s}\``), `${s} left in the credits`);
  assert.equal(c.split('<!-- nature:begin -->').length, 2, 'one block, not two');
  assert.deepEqual(inventory(), ['sfx/owl_1', 'sfx/wolf_1', 'sfx/wolf_2']);

  // 3. smaller again, inside one sound: wolf_2 and the owl go, wolf_1 stays
  r = await run(repo, { packs: { wolves: PICKS.packs.wolves }, takes: { wolf: [{ pack: 'wolves', file: 'howl_b.wav' }] } }, ['--import']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(sfx(repo).sort(), stems(['wolf_1']));
  assert.deepEqual(IDS.map((id) => count(repo, id)), [0, 1, 0, 0, 0]);
  assert.equal(natureRows(repo).length, 2);
  c = readFileSync(join(repo, 'AUDIO_ASSET_CREDITS.md'), 'utf8');
  assert.ok(!c.includes('`audio/sfx/wolf_2`') && !c.includes('`audio/sfx/owl_1`') && c.includes('`audio/sfx/wolf_1`'));
  assert.deepEqual(inventory(), ['sfx/wolf_1']);

  // 4. nothing picked puts the tree back exactly as it was
  r = await run(repo, { packs: {}, takes: {} }, ['--import']);
  assert.equal(r.code, 0);
  assert.deepEqual(sfx(repo), []);
  assert.equal(natureRows(repo).length, 0);
  for (const f of ['AUDIO_ASSET_CREDITS.md', 'Docs/art/ASSET_REGISTER.csv', 'web/src/audio/samples.ts']) assert.equal(readFileSync(join(repo, f), 'utf8'), base(f), f);
  assert.deepEqual(inventory(), []);
});

test('a cut that runs past the end of the recording is refused and nothing changes', async () => {
  const repo = scratch('overrun');
  const picks = { packs: { rain: PICKS.packs.rain }, takes: { thunder: [{ pack: 'rain', file: 'rain_long.wav', start: 35, duration: 14 }] } };
  await assert.rejects(run(repo, picks, ['--import']), /runs past the end/);
  assert.deepEqual(sfx(repo), []);
  assert.equal(count(repo, 'thunder'), 0);
});

test('noComma never leaves a comma', () => {
  assert.equal(noComma('a, b,c'), 'a; b; c');
});
