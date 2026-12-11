import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LISTENER,
  DEFAULT_VOLUMES,
  FAR_MAX,
  FAR_MIN,
  NATURE_IDS,
  SPATIAL,
  farSpot,
  footstepCue,
  gatherVoice,
  spentVoice,
  mixLevels,
  natureGain,
  natureVoice,
  setVolumeState,
  sidePan,
  spatialPlan,
  type VolumeState,
} from '../engineBridge.ts';
import { distanceGain } from '../spatialAudio.ts';
import { SFX, sfxFiles } from '../../samples.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const fresh = (): VolumeState => ({ vol: { ...DEFAULT_VOLUMES }, ambienceLinked: true });
const flags = { muted: false, musicMuted: false, duck: 0 };

describe('mixLevels keeps the engine mix exactly as it was', () => {
  it('defaults reproduce the pre-Batch-3 constants', () => {
    const l = mixLevels(DEFAULT_VOLUMES, flags);
    assert.equal(l.master, 0.9); // was: master 0.9
    assert.equal(l.sfx, 0.8); // was: vol.sfx
    assert.ok(Math.abs(l.amb - 0.62 * 0.8) < 1e-12); // was: 0.62 * vol.sfx
    assert.ok(Math.abs(l.mus - 0.46 * 0.7) < 1e-12); // was: 0.46 * vol.music
    assert.equal(l.rec, 0.7); // was: vol.music
  });
  it('mute, music mute and combat duck', () => {
    assert.equal(mixLevels(DEFAULT_VOLUMES, { ...flags, muted: true }).master, 0);
    const mm = mixLevels(DEFAULT_VOLUMES, { ...flags, musicMuted: true });
    assert.equal(mm.mus, 0);
    assert.equal(mm.rec, 0);
    assert.equal(mm.sfx, 0.8);
    assert.ok(Math.abs(mixLevels(DEFAULT_VOLUMES, { ...flags, duck: 0.4 }).amb - 0.62 * 0.8 * 0.6) < 1e-12);
  });
  it('master scales the master node only', () => {
    const s = setVolumeState(fresh(), 'master', 0.5);
    const l = mixLevels(s.vol, flags);
    assert.equal(l.master, 0.45);
    assert.equal(l.sfx, 0.8);
  });
});

describe('setVolumeState', () => {
  it('ambience follows effects until it is set on its own', () => {
    let s = setVolumeState(fresh(), 'sfx', 0.3);
    assert.equal(s.vol.ambience, 0.3);
    s = setVolumeState(s, 'ambience', 0.9);
    assert.equal(s.ambienceLinked, false);
    s = setVolumeState(s, 'sfx', 0.1);
    assert.equal(s.vol.ambience, 0.9);
    assert.equal(s.vol.sfx, 0.1);
  });
  it('clamps and rejects NaN', () => {
    assert.equal(setVolumeState(fresh(), 'music', 4).vol.music, 1);
    assert.equal(setVolumeState(fresh(), 'music', -1).vol.music, 0);
    assert.equal(setVolumeState(fresh(), 'music', Number.NaN).vol.music, 0);
  });
  it('does not mutate its input', () => {
    const a = fresh();
    setVolumeState(a, 'sfx', 0.1);
    assert.equal(a.vol.sfx, 0.8);
  });
});

describe('spatialPlan', () => {
  const L = DEFAULT_LISTENER; // at origin facing -z, right is +x
  it('right is positive pan, left negative, ahead centred', () => {
    assert.ok(spatialPlan(L, { pos: { x: 10, y: 0, z: 0 } }).pan > 0.8);
    assert.ok(spatialPlan(L, { pos: { x: -10, y: 0, z: 0 } }).pan < -0.8);
    assert.ok(Math.abs(spatialPlan(L, { pos: { x: 0, y: 0, z: -10 } }).pan) < 1e-9);
    assert.equal(spatialPlan(L, { pos: { x: 0, y: 0, z: 0 } }).pan, 0);
  });
  it('turning the listener turns the sound', () => {
    const facingX = { ...L, forward: { x: 1, y: 0, z: 0 } }; // now right is +z
    assert.ok(spatialPlan(facingX, { pos: { x: 0, y: 0, z: 10 } }).pan > 0.8);
  });
  it('close sounds stay near the centre', () => {
    assert.ok(Math.abs(spatialPlan(L, { pos: { x: 0.5, y: 0, z: 0 } }).pan) < 0.3);
  });
  it('gain follows the spec inverse model with the shared constants, times at.vol', () => {
    const g = spatialPlan(L, { pos: { x: 0, y: 0, z: -12 }, vol: 0.5 }).gain;
    assert.ok(Math.abs(g - 0.5 * distanceGain(12, 'inverse', SPATIAL.refDistance, SPATIAL.maxDistance, SPATIAL.rolloff)) < 1e-12);
  });
  it('culls far and too-quiet sounds', () => {
    assert.equal(spatialPlan(L, { pos: { x: 0, y: 0, z: -(SPATIAL.cullDistance + 1) } }).cull, true);
    assert.equal(spatialPlan(L, { pos: { x: 0, y: 0, z: -20 }, vol: 0.01 }).cull, true);
    assert.equal(spatialPlan(L, { pos: { x: 0, y: 0, z: -20 } }).cull, false);
  });
});

describe('footstepCue', () => {
  it('maps driver cues to the four recorded surfaces', () => {
    assert.deepEqual(footstepCue('footstep.grass'), { surface: 'grass', land: false });
    assert.deepEqual(footstepCue('footstep.wood'), { surface: 'wood', land: false });
    assert.deepEqual(footstepCue('land.stone'), { surface: 'stone', land: true });
    for (const s of ['sand', 'snow', 'water', 'dirt']) assert.equal(footstepCue(`footstep.${s}`)!.surface, 'dirt');
    assert.equal(footstepCue('combat.hit'), null);
  });
});

describe('Batch 4: gatherVoice', () => {
  it('keeps wood and fibre exactly as before (same pool, rate 1, level 0.6, no accent)', () => {
    assert.deepEqual(gatherVoice('mat_wood'), { id: 'chop', family: 'wood', rate: 1, vol: 0.6, accent: null });
    assert.deepEqual(gatherVoice('mat_fibre'), { id: 'fibre', family: 'fibre', rate: 1, vol: 0.6, accent: null });
  });
  it('gives each rock material its own voice from the shared mine takes', () => {
    const [stone, flint, copper, iron] = ['mat_stone', 'mat_flint', 'mat_copper', 'mat_iron'].map(gatherVoice);
    for (const v of [stone, flint, copper, iron]) assert.equal(v.id, 'mine');
    assert.ok(iron.rate < copper.rate && copper.rate < stone.rate && stone.rate < flint.rate, 'heavier is lower');
    assert.equal(iron.accent?.kind, 'ring');
    assert.equal(copper.accent?.kind, 'ring');
    assert.equal(flint.accent?.kind, 'crack');
    assert.equal(stone.accent, null);
  });
  it('unknown materials fall back to the plain stone voice', () => {
    assert.deepEqual(gatherVoice('mat_mithril'), gatherVoice('mat_stone'));
  });
  it('rates stay in a range that still sounds like the same recording', () => {
    for (const k of ['mat_wood', 'mat_fibre', 'mat_stone', 'mat_flint', 'mat_copper', 'mat_iron']) {
      const r = gatherVoice(k).rate;
      assert.ok(r >= 0.8 && r <= 1.2, `${k} ${r}`);
    }
  });
});

describe('Batch 4: spentVoice', () => {
  it('is lower than a normal strike, with a thud for wood and rock but not fibre', () => {
    for (const k of ['mat_wood', 'mat_stone', 'mat_iron', 'mat_fibre']) {
      const s = spentVoice(k);
      assert.ok(s.main.rate < gatherVoice(k).rate, k);
      assert.equal(s.main.id, gatherVoice(k).id);
    }
    assert.equal(spentVoice('mat_fibre').thud, null);
    const wood = spentVoice('mat_wood').thud!;
    const rock = spentVoice('mat_stone').thud!;
    assert.ok(wood.rate < rock.rate && wood.vol > rock.vol, 'a trunk lands deeper and fuller than rubble');
  });
});

// ------------------------------------------------------------------ Batch 5: nature
const L = { x: 100, y: 3, z: -40 };
/** a deterministic spread of [0, 1) triples */
const grid = (n: number) => Array.from({ length: n }, (_, i) => [((i * 0.6180339887) % 1), ((i * 0.7548776662) % 1), ((i * 0.5698402910) % 1)] as const);

describe('Batch 5: nature one-shots', () => {
  it('owl, wolf and crow are placed in the world; thunder and drips are panned', () => {
    for (const id of NATURE_IDS) assert.equal(natureVoice(id).placed, id === 'owl' || id === 'wolf' || id === 'crow', id);
    assert.equal(farSpot(L, 'thunder', [0.5, 0.5, 0.5]), null);
    assert.equal(farSpot(L, 'drip', [0.5, 0.5, 0.5]), null);
  });

  it('a placed voice is always 35-70 m away, and the whole ring is used', () => {
    let lo = Infinity;
    let hi = 0;
    for (const id of ['owl', 'wolf', 'crow'] as const)
      for (const r of grid(2000)) {
        const p = farSpot(L, id, r)!;
        const d = Math.hypot(p.x - L.x, p.z - L.z);
        assert.ok(d >= FAR_MIN - 1e-9 && d <= FAR_MAX + 1e-9, `${id} at ${d} m`);
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
      }
    assert.ok(lo < FAR_MIN + 1 && hi > FAR_MAX - 1, `used ${lo}..${hi}`);
    // the edges of the random range stay inside too
    for (const r of [0, 0.999999, 1, -1] as const) {
      const p = farSpot(L, 'owl', [r, r, r])!;
      const d = Math.hypot(p.x - L.x, p.z - L.z);
      assert.ok(d >= FAR_MIN - 1e-9 && d <= FAR_MAX + 1e-9, `r=${r}: ${d}`);
    }
  });

  it('every direction is used', () => {
    const q = new Set<string>();
    for (const r of grid(400)) {
      const p = farSpot(L, 'wolf', r)!;
      q.add(`${p.x > L.x}${p.z > L.z}`);
    }
    assert.equal(q.size, 4);
  });

  it('heights are sensible: owl in the trees, wolf on the ground, crow in the air', () => {
    for (const r of grid(500)) {
      const owl = farSpot(L, 'owl', r)!.y - L.y;
      const wolf = farSpot(L, 'wolf', r)!.y - L.y;
      const crow = farSpot(L, 'crow', r)!.y - L.y;
      assert.ok(owl >= 6 && owl <= 12, `owl ${owl}`);
      assert.equal(wolf, 0);
      assert.ok(crow >= 8 && crow <= 20, `crow ${crow}`);
    }
  });

  it('placed voices are neither culled nor inaudible anywhere in the 35-70 m ring', () => {
    for (const id of ['owl', 'wolf', 'crow'] as const)
      for (const r of grid(300)) {
        const pos = farSpot(DEFAULT_LISTENER.pos, id, r)!;
        const plan = spatialPlan(DEFAULT_LISTENER, { pos, vol: natureVoice(id).vol });
        assert.equal(plan.cull, false, `${id} culled at ${Math.hypot(pos.x, pos.y, pos.z)} m`);
      }
    for (const id of ['owl', 'wolf', 'crow'] as const)
      for (const d of [FAR_MIN, (FAR_MIN + FAR_MAX) / 2, FAR_MAX]) assert.ok(natureGain(id, d) >= 0.1, `${id} at ${d} m is ${natureGain(id, d)}`);
  });

  it('thunder and drips pan to either side, within the range the synthesised cues used', () => {
    for (const [id, max] of [['thunder', 0.7], ['drip', 0.8]] as const) {
      const pans = grid(400).map((r) => sidePan(id, r[0]));
      assert.ok(pans.every((p) => Math.abs(p) <= max + 1e-12), id);
      assert.ok(pans.some((p) => p < -0.5 * max) && pans.some((p) => p > 0.5 * max), `${id} uses both sides`);
    }
  });

  it('the five pools exist and are empty until takes are imported', () => {
    for (const id of NATURE_IDS) {
      assert.ok(id in SFX, id);
      assert.equal(sfxFiles(id).length, SFX[id], id);
    }
  });

  it('the engine tries a recording first for each cue and keeps the synthesised voice as the fallback', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../game/engine/audio.ts'), 'utf8');
    for (const id of NATURE_IDS) assert.ok(src.includes(`!this.nature("${id}")`), `${id} is not tried first`);
    // the synthesised voices are still there: crow, owl, wolf, thunder and drip
    for (const marker of ['tone(620, 0.2, "sawtooth"', 'tone(330, 1.8, "sine"', 'tone(392, l, "sine"', 'this.tone(52, 2.6', 'tone(f, 0.09, "sine"'])
      assert.ok(src.includes(marker), `lost the synthesised fallback ${marker}`);
  });

  it('spatial audio is not asked for thunder or drips', () => {
    // panned cues go through Samples.play with a pan; only placed voices touch the spatial bus
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../game/engine/audio.ts'), 'utf8');
    const body = src.slice(src.indexOf('private nature('), src.indexOf('// ---------------------------------------------------------- position'));
    assert.match(body, /if \(v\.placed\)/);
    assert.match(body, /sm\.play\(id, this\.amb, \{ vol: v\.vol, rate, pan: sidePan\(id, Math\.random\(\)\) \}\)/);
  });
});
