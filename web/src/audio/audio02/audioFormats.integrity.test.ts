import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FORMATS,
  pickFormat,
  makeUrlResolver,
  type AudioFormat,
} from './audioFormats.ts';

// ---------------------------------------------------------------------------
// DEFAULT_FORMATS
// ---------------------------------------------------------------------------
describe('DEFAULT_FORMATS', () => {
  it('is a non-empty array', () => {
    assert.ok(Array.isArray(DEFAULT_FORMATS));
    assert.ok(DEFAULT_FORMATS.length > 0);
  });

  it('contains at least two formats (Opus + AAC)', () => {
    assert.ok(DEFAULT_FORMATS.length >= 2);
  });

  it('has Opus as the first (preferred) format', () => {
    assert.equal(DEFAULT_FORMATS[0].ext, 'opus');
  });

  it('has m4a (AAC) as the second format', () => {
    assert.equal(DEFAULT_FORMATS[1].ext, 'm4a');
  });

  it('every entry has a non-empty ext string', () => {
    for (const f of DEFAULT_FORMATS) {
      assert.equal(typeof f.ext, 'string');
      assert.ok(f.ext.length > 0);
    }
  });

  it('every entry has a non-empty mime string', () => {
    for (const f of DEFAULT_FORMATS) {
      assert.equal(typeof f.mime, 'string');
      assert.ok(f.mime.length > 0);
    }
  });

  it('extensions contain no dots', () => {
    for (const f of DEFAULT_FORMATS) {
      assert.ok(!f.ext.includes('.'), `ext "${f.ext}" should not contain a dot`);
    }
  });

  it('mime types each start with "audio/"', () => {
    for (const f of DEFAULT_FORMATS) {
      assert.ok(f.mime.startsWith('audio/'), `mime "${f.mime}" should start with audio/`);
    }
  });

  it('extensions are unique', () => {
    const exts = DEFAULT_FORMATS.map((f) => f.ext);
    assert.equal(new Set(exts).size, exts.length);
  });

  it('mime types are unique', () => {
    const mimes = DEFAULT_FORMATS.map((f) => f.mime);
    assert.equal(new Set(mimes).size, mimes.length);
  });

  it('Opus mime contains "opus"', () => {
    assert.ok(DEFAULT_FORMATS[0].mime.includes('opus'));
  });

  it('AAC mime contains "mp4a"', () => {
    assert.ok(DEFAULT_FORMATS[1].mime.includes('mp4a'));
  });
});

// ---------------------------------------------------------------------------
// pickFormat
// ---------------------------------------------------------------------------
describe('pickFormat', () => {
  const opus: AudioFormat = { ext: 'opus', mime: 'audio/ogg; codecs=opus' };
  const aac: AudioFormat = { ext: 'm4a', mime: 'audio/mp4; codecs="mp4a.40.2"' };
  const wav: AudioFormat = { ext: 'wav', mime: 'audio/wav' };

  it('returns the first format when canPlay returns "probably" for all', () => {
    const result = pickFormat(() => 'probably', [opus, aac]);
    assert.deepStrictEqual(result, opus);
  });

  it('returns the first format when canPlay returns "maybe" for all', () => {
    const result = pickFormat(() => 'maybe', [opus, aac]);
    assert.deepStrictEqual(result, opus);
  });

  it('falls back to second format when first is unsupported', () => {
    const canPlay = (m: string) => (m === aac.mime ? 'probably' : '');
    const result = pickFormat(canPlay, [opus, aac]);
    assert.deepStrictEqual(result, aac);
  });

  it('falls back to last format when nothing is supported', () => {
    const result = pickFormat(() => '', [opus, aac]);
    assert.deepStrictEqual(result, aac);
  });

  it('falls back to last format when canPlay returns empty string', () => {
    const result = pickFormat(() => '', [opus, aac, wav]);
    assert.deepStrictEqual(result, wav);
  });

  it('prefers "probably" match earlier in the list over later "probably"', () => {
    const canPlay = (m: string) => (m === opus.mime || m === aac.mime ? 'probably' : '');
    const result = pickFormat(canPlay, [opus, aac]);
    assert.deepStrictEqual(result, opus);
  });

  it('"maybe" is accepted as a valid support signal', () => {
    const canPlay = (m: string) => (m === opus.mime ? 'maybe' : '');
    const result = pickFormat(canPlay, [opus, aac]);
    assert.deepStrictEqual(result, opus);
  });

  it('skips formats that return unexpected strings like "no"', () => {
    const canPlay = (m: string) => (m === aac.mime ? 'probably' : 'no');
    const result = pickFormat(canPlay, [opus, aac]);
    assert.deepStrictEqual(result, aac);
  });

  it('handles canPlay throwing for some formats gracefully', () => {
    const canPlay = (m: string): string => {
      if (m === opus.mime) throw new Error('boom');
      return 'probably';
    };
    const result = pickFormat(canPlay, [opus, aac]);
    assert.deepStrictEqual(result, aac);
  });

  it('handles canPlay throwing for ALL formats — returns last', () => {
    const canPlay = (): string => {
      throw new Error('boom');
    };
    const result = pickFormat(canPlay, [opus, aac]);
    assert.deepStrictEqual(result, aac);
  });

  it('uses DEFAULT_FORMATS when no formats argument is given', () => {
    const result = pickFormat(() => 'probably');
    assert.deepStrictEqual(result, DEFAULT_FORMATS[0]);
  });

  it('uses DEFAULT_FORMATS fallback when nothing supported and no formats arg', () => {
    const result = pickFormat(() => '');
    assert.deepStrictEqual(result, DEFAULT_FORMATS[DEFAULT_FORMATS.length - 1]);
  });

  it('works with a single-element format list (supported)', () => {
    const result = pickFormat(() => 'probably', [wav]);
    assert.deepStrictEqual(result, wav);
  });

  it('works with a single-element format list (unsupported — still returns it)', () => {
    const result = pickFormat(() => '', [wav]);
    assert.deepStrictEqual(result, wav);
  });

  it('passes the correct mime string to canPlay', () => {
    const seen: string[] = [];
    pickFormat((m) => { seen.push(m); return ''; }, [opus, aac, wav]);
    assert.deepStrictEqual(seen, [opus.mime, aac.mime, wav.mime]);
  });

  it('stops probing after the first supported format', () => {
    const seen: string[] = [];
    pickFormat((m) => { seen.push(m); return 'probably'; }, [opus, aac, wav]);
    assert.deepStrictEqual(seen, [opus.mime]);
  });
});

// ---------------------------------------------------------------------------
// makeUrlResolver
// ---------------------------------------------------------------------------
describe('makeUrlResolver', () => {
  const opus: AudioFormat = { ext: 'opus', mime: 'audio/ogg; codecs=opus' };
  const aac: AudioFormat = { ext: 'm4a', mime: 'audio/mp4; codecs="mp4a.40.2"' };

  it('returns a function', () => {
    assert.equal(typeof makeUrlResolver(opus), 'function');
  });

  it('resolves a simple key with default base', () => {
    const resolve = makeUrlResolver(opus);
    assert.equal(resolve('music/forest_day'), '/audio/music/forest_day.opus');
  });

  it('uses the format ext in the URL', () => {
    const resolve = makeUrlResolver(aac);
    assert.equal(resolve('music/forest_day'), '/audio/music/forest_day.m4a');
  });

  it('strips leading slashes from the key', () => {
    const resolve = makeUrlResolver(opus);
    assert.equal(resolve('/music/forest_day'), '/audio/music/forest_day.opus');
  });

  it('strips multiple leading slashes from the key', () => {
    const resolve = makeUrlResolver(opus);
    assert.equal(resolve('///music/forest_day'), '/audio/music/forest_day.opus');
  });

  it('handles a key with no subdirectory', () => {
    const resolve = makeUrlResolver(opus);
    assert.equal(resolve('click'), '/audio/click.opus');
  });

  it('handles a deeply nested key', () => {
    const resolve = makeUrlResolver(opus);
    assert.equal(resolve('a/b/c/d'), '/audio/a/b/c/d.opus');
  });

  it('uses a custom base that already ends with /', () => {
    const resolve = makeUrlResolver(opus, '/static/sounds/');
    assert.equal(resolve('click'), '/static/sounds/click.opus');
  });

  it('appends / to a custom base that does not end with /', () => {
    const resolve = makeUrlResolver(opus, '/static/sounds');
    assert.equal(resolve('click'), '/static/sounds/click.opus');
  });

  it('works with an empty base string (appends /)', () => {
    const resolve = makeUrlResolver(opus, '');
    assert.equal(resolve('click'), '/click.opus');
  });

  it('works with base "/"', () => {
    const resolve = makeUrlResolver(opus, '/');
    assert.equal(resolve('click'), '/click.opus');
  });

  it('preserves internal slashes in the key', () => {
    const resolve = makeUrlResolver(opus);
    assert.equal(resolve('ui/buttons/click'), '/audio/ui/buttons/click.opus');
  });

  it('does not double-slash when key is empty string', () => {
    const resolve = makeUrlResolver(opus);
    // edge: empty key → '/audio/.opus'
    assert.equal(resolve(''), '/audio/.opus');
  });

  it('different format objects produce different extensions', () => {
    const rOpus = makeUrlResolver(opus)('x');
    const rAac = makeUrlResolver(aac)('x');
    assert.notEqual(rOpus, rAac);
    assert.ok(rOpus.endsWith('.opus'));
    assert.ok(rAac.endsWith('.m4a'));
  });

  it('resolver is reusable for multiple keys', () => {
    const resolve = makeUrlResolver(opus);
    const a = resolve('a');
    const b = resolve('b');
    assert.equal(a, '/audio/a.opus');
    assert.equal(b, '/audio/b.opus');
  });

  it('two resolvers from same args produce identical results', () => {
    const r1 = makeUrlResolver(opus);
    const r2 = makeUrlResolver(opus);
    assert.equal(r1('test'), r2('test'));
  });
});
