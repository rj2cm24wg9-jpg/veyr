import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LISTENER,
  DEFAULT_VOLUMES,
  SPATIAL,
  footstepCue,
  gatherVoice,
  spentVoice,
  mixLevels,
  setVolumeState,
  spatialPlan,
  type VolumeState,
} from '../engineBridge.ts';
import { distanceGain } from '../spatialAudio.ts';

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
