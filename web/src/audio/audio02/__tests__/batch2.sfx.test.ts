import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AudioBuses } from '../audioBuses.ts';
import { SpatialAudio } from '../spatialAudio.ts';
import { CUES, CUE_IDS, coverageReport, directTakes, resolveCue, type Inventory } from '../sfxCatalog.ts';
import { SfxPlayer, ShuffleBag, semitonesToRate } from '../sfxPlayer.ts';
import { FakeContext, FakeGain } from './fakeAudio.ts';

/** Fixture shaped like AUDIO-01 naming. NOT the real repo listing. */
const INV: Inventory = {
  stems: Object.fromEntries(
    [
      'sfx/footstep_grass_01', 'sfx/footstep_grass_02', 'sfx/footstep_grass_03',
      'sfx/footstep_dirt_01', 'sfx/footstep_dirt_02',
      'sfx/footstep_stone_01', 'sfx/footstep_stone_02',
      'sfx/footstep_wood_01', 'sfx/footstep_wood_02', 'sfx/footstep_wood_03',
      'sfx/chop_wood_01', 'sfx/chop_wood_02', 'sfx/tree_fall_01',
      'sfx/mining_rock_01', 'sfx/mining_rock_02',
      'sfx/hit_flesh_01', 'sfx/hit_flesh_02', 'sfx/heavy_impact_01',
      'sfx/block_shield_01', 'sfx/sword_swing_01',
      'sfx/ui_click_01', 'sfx/ui_deny_01', 'sfx/item_pickup_01',
      'music/forest_day', 'amb/forest_loop',
    ].map((s) => [s, ['m4a', 'opus']]),
  ),
};

const seq = (...vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('sfxCatalog matching', () => {
  it('matches surfaces without cross-talk', () => {
    assert.deepEqual(directTakes('footstep.grass', INV), ['sfx/footstep_grass_01', 'sfx/footstep_grass_02', 'sfx/footstep_grass_03']);
    assert.deepEqual(directTakes('footstep.stone', INV), ['sfx/footstep_stone_01', 'sfx/footstep_stone_02']);
    assert.ok(!directTakes('gather.mine', INV).some((s) => s.includes('footstep')));
    assert.ok(!directTakes('combat.hit', INV).some((s) => /chop|mining|heavy|block/.test(s)));
    assert.deepEqual(directTakes('gather.chop', INV), ['sfx/chop_wood_01', 'sfx/chop_wood_02']);
    assert.deepEqual(directTakes('gather.fell', INV), ['sfx/tree_fall_01']);
    assert.deepEqual(directTakes('combat.hitHeavy', INV), ['sfx/heavy_impact_01']);
  });

  it('never picks music/ambience for SFX', () => {
    for (const c of CUE_IDS) assert.ok(directTakes(c, INV).every((s) => s.startsWith('sfx/')), c);
  });

  it('word boundaries stop short tokens matching inside words', () => {
    const inv: Inventory = { stems: { 'sfx/forest_birds': ['m4a'], 'sfx/build_menu_ui': ['m4a'], 'sfx/rune_glow': ['m4a'] } };
    assert.deepEqual(directTakes('gather.mine', inv), []); // "ore" in "forest"
    assert.deepEqual(directTakes('footstep.dirt', inv), []); // "run" in "rune"
    assert.deepEqual(directTakes('ui.click', inv), ['sfx/build_menu_ui']);
  });

  it('follows fallbacks and reports the source cue', () => {
    const snow = resolveCue('footstep.snow', INV);
    assert.equal(snow.source, 'footstep.dirt');
    assert.deepEqual(snow.chain, ['footstep.snow', 'footstep.dirt']);
    assert.equal(resolveCue('craft.saw', INV).source, 'gather.chop');
    assert.equal(resolveCue('land.grass', INV).source, 'footstep.grass');
  });

  it('every fallback chain terminates (no cycles) and points at real cues', () => {
    for (const c of CUE_IDS) {
      const fb = CUES[c].fallback;
      if (fb) assert.ok(fb in CUES, `${c} -> ${fb}`);
      const r = resolveCue(c, { stems: {} });
      assert.equal(r.source, null);
      assert.ok(r.chain.length <= CUE_IDS.length);
    }
  });

  it('pins override patterns and drop unknown stems', () => {
    const pins = { 'footstep.grass': ['sfx/footstep_grass_02', 'sfx/does_not_exist'] };
    assert.deepEqual(directTakes('footstep.grass', INV, pins), ['sfx/footstep_grass_02']);
  });

  it('coverage report flags OK / FALLBACK / SILENT', () => {
    const r = coverageReport(INV);
    assert.match(r, /OK +footstep\.grass +3 take/);
    assert.match(r, /FALLBACK footstep\.snow .*via footstep\.dirt/);
    assert.ok(!/SILENT/.test(r.split('\n').slice(1).join('\n')), r);
  });
});

describe('ShuffleBag', () => {
  it('uses every take before repeating and never repeats back-to-back', () => {
    for (let trial = 0; trial < 50; trial++) {
      let x = trial + 1;
      const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
      const bag = new ShuffleBag(4, rnd);
      const picks = Array.from({ length: 40 }, () => bag.next());
      for (let i = 0; i < 40; i += 4) assert.deepEqual([...picks.slice(i, i + 4)].sort(), [0, 1, 2, 3]);
      for (let i = 1; i < 40; i++) assert.notEqual(picks[i], picks[i - 1]);
    }
  });
  it('handles 0/1 takes', () => {
    assert.equal(new ShuffleBag(1, Math.random).next(), 0);
    assert.equal(new ShuffleBag(0, Math.random).next(), 0);
  });
});

describe('SfxPlayer', () => {
  const setup = (opts: { random?: () => number } = {}) => {
    const ctx = new FakeContext();
    const buses = new AudioBuses(ctx, { storage: null });
    const spatial = new SpatialAudio(ctx, buses.input('sfx'), { maxVoices: 99, maxVoicesPerKey: 99 });
    let t = 0;
    const loads: string[] = [];
    const sfx = new SfxPlayer({
      ctx, buses, spatial, inventory: INV,
      resolveUrl: (s) => `/audio/${s}.opus`,
      loadBuffer: async (url) => {
        loads.push(url);
        return { url };
      },
      now: () => t,
      random: opts.random ?? seq(0.5),
    });
    return { ctx, buses, spatial, sfx, loads, tick: (ms: number) => (t += ms) };
  };

  it('skips (not late-plays) an unloaded cue, loads once, then plays', async () => {
    const { sfx, loads, ctx } = setup();
    assert.equal(sfx.play('ui.click'), 'loading');
    assert.equal(sfx.play('ui.click'), 'loading');
    await sfx.preload(['ui.click']);
    assert.deepEqual(loads, ['/audio/sfx/ui_click_01.opus']);
    assert.equal(sfx.play('ui.click'), 'played');
    assert.equal(ctx.sources.length, 1);
  });

  it('flat cues go straight to the SFX bus; positional cues through a panner', async () => {
    const { sfx, ctx, buses } = setup();
    await sfx.preload(['ui.click', 'combat.hit']);
    sfx.play('ui.click');
    assert.equal(ctx.panners.length, 0);
    const flatGain = ctx.gains[ctx.gains.length - 1] as FakeGain;
    assert.deepEqual(flatGain.outputs, [buses.input('sfx')]);
    sfx.play('combat.hit', { pos: { x: 1, y: 0, z: 1 } });
    assert.equal(ctx.panners.length, 1);
  });

  it('rate-limits per cue AND per source', async () => {
    const { sfx, tick } = setup();
    await sfx.preload(['combat.hit']);
    const pos = { x: 0, y: 0, z: 0 };
    assert.equal(sfx.play('combat.hit', { pos, sourceId: 'p1' }), 'played');
    assert.equal(sfx.play('combat.hit', { pos, sourceId: 'p1' }), 'rate-limited');
    assert.equal(sfx.play('combat.hit', { pos, sourceId: 'p2' }), 'played');
    tick(CUES['combat.hit'].minIntervalMs);
    assert.equal(sfx.play('combat.hit', { pos, sourceId: 'p1' }), 'played');
  });

  it('applies pitch and volume jitter within the cue limits', async () => {
    const { sfx, ctx } = setup({ random: seq(0.99, 1, 0) });
    await sfx.preload(['combat.hit']);
    sfx.play('combat.hit', { pos: { x: 0, y: 0, z: 0 } }); // bag, pitch=+max, vol=-max
    const def = CUES['combat.hit'];
    assert.ok(Math.abs(ctx.sources[0].playbackRate.value - semitonesToRate(def.pitchJitter)) < 1e-9);
    const g = ctx.gains[ctx.gains.length - 1].gain.value;
    assert.ok(Math.abs(g - def.volume * (1 - def.volumeJitter)) < 1e-9);
  });

  it('cycles through takes (variation actually happens)', async () => {
    let x = 7;
    const { sfx, loads } = setup({ random: () => ((x = (x * 9301 + 49297) % 233280) / 233280) });
    await sfx.preload(['footstep.grass']);
    assert.equal(loads.length, 3);
    const urls = new Set<string>();
    for (let i = 0; i < 3; i++) {
      // distinct sources sidestep the rate limit
      sfx.play('footstep.grass', { pos: { x: 0, y: 0, z: 0 }, sourceId: `s${i}` });
    }
    const { ctx } = { ctx: (sfx as unknown as { deps: { ctx: FakeContext } }).deps.ctx };
    for (const s of ctx.sources) urls.add((s.buffer as { url: string }).url);
    assert.equal(urls.size, 3);
  });

  it('silent cue and load failure are reported, never thrown', async () => {
    const ctx = new FakeContext();
    const buses = new AudioBuses(ctx, { storage: null });
    const sfx = new SfxPlayer({
      ctx, buses, spatial: new SpatialAudio(ctx, buses.input('sfx')),
      inventory: { stems: {} }, resolveUrl: (s) => s,
      loadBuffer: async () => {
        throw new Error('404');
      },
    });
    assert.equal(sfx.play('combat.block'), 'silent-cue');
    const sfx2 = new SfxPlayer({
      ctx, buses, spatial: new SpatialAudio(ctx, buses.input('sfx')),
      inventory: INV, resolveUrl: (s) => s,
      loadBuffer: async () => {
        throw new Error('404');
      },
    });
    await sfx2.preload(['ui.click']);
    assert.equal(sfx2.stats.loadErrors, 1);
    assert.equal(sfx2.play('ui.click'), 'loading');
    assert.equal(sfx2.stats.loadErrors, 1); // not retried in a loop
  });

  it('de-dupes replicated events through SpatialAudio', async () => {
    const { sfx } = setup();
    await sfx.preload(['combat.block']);
    const pos = { x: 0, y: 0, z: 0 };
    assert.equal(sfx.play('combat.block', { pos, eventId: 'e1', sourceId: 'a' }), 'played');
    assert.equal(sfx.play('combat.block', { pos, eventId: 'e1', sourceId: 'b' }), 'culled-or-deduped');
  });
});
