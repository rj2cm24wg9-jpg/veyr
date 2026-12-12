import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FootstepDriver, surfaceFromHint } from '../footsteps.ts';
import type { SurfaceId } from '../sfxCatalog.ts';
import { GameAudioRouter, cuesForEvent } from '../gameAudioEvents.ts';
import type { SfxPlayOptions } from '../sfxPlayer.ts';

class SpySfx {
  calls: { cue: string; o: SfxPlayOptions }[] = [];
  play(cue: string, o: SfxPlayOptions = {}) {
    this.calls.push({ cue, o });
    return 'played' as const;
  }
}

const drive = (speed: number, seconds: number, opts: { fps?: number; grounded?: boolean; surface?: SurfaceId } = {}) => {
  const fps = opts.fps ?? 60;
  let t = 0;
  const spy = new SpySfx();
  const feet = new FootstepDriver(spy, { now: () => t });
  for (let i = 0; i <= seconds * fps; i++) {
    t = i / fps;
    feet.update('p1', { position: { x: speed * t, y: 0, z: 0 }, grounded: opts.grounded ?? true, surface: opts.surface ?? 'grass' });
  }
  return { spy, feet };
};

describe('surfaceFromHint', () => {
  it('maps material/biome names', () => {
    assert.equal(surfaceFromHint('ForestGrass'), 'grass');
    assert.equal(surfaceFromHint('cobblestone_road'), 'stone');
    assert.equal(surfaceFromHint('wooden_bridge'), 'wood');
    assert.equal(surfaceFromHint('mud_path'), 'dirt');
    assert.equal(surfaceFromHint('ShallowWater'), 'water');
    assert.equal(surfaceFromHint('snowfield'), 'snow');
    assert.equal(surfaceFromHint(undefined), 'dirt');
    assert.equal(surfaceFromHint('mystery'), 'dirt');
  });
});

describe('FootstepDriver', () => {
  it('walk cadence ≈ 2 steps/s, run cadence faster, run steps louder', () => {
    const walk = drive(1.6, 10).spy.calls;
    const run = drive(5.5, 10).spy.calls;
    assert.ok(walk.length >= 19 && walk.length <= 21, `walk ${walk.length}`);
    assert.ok(run.length >= 43 && run.length <= 45, `run ${run.length}`);
    assert.ok((run[0].o.volume ?? 0) > (walk[0].o.volume ?? 0));
    assert.ok(walk.every((c) => c.cue === 'footstep.grass' && c.o.sourceId === 'p1'));
  });

  it('frame rate does not change step count', () => {
    assert.equal(drive(3, 10, { fps: 30 }).spy.calls.length, drive(3, 10, { fps: 144 }).spy.calls.length);
  });

  it('standing still or airborne makes no steps', () => {
    assert.equal(drive(0, 5).spy.calls.length, 0);
    assert.equal(drive(4, 5, { grounded: false }).spy.calls.length, 0);
  });

  it('alternates feet with a slight pitch difference', () => {
    const c = drive(1.6, 3).spy.calls;
    assert.notEqual(c[0].o.pitch, c[1].o.pitch);
    assert.equal(c[0].o.pitch, c[2].o.pitch);
  });

  it('plays a landing after real air time, not after a hop', () => {
    let t = 0;
    const spy = new SpySfx();
    const f = new FootstepDriver(spy, { now: () => t });
    const at = (time: number, grounded: boolean) => {
      t = time;
      f.update('p', { position: { x: 0, y: grounded ? 0 : 1, z: 0 }, grounded, surface: 'stone' });
    };
    at(0, true);
    at(0.1, false);
    at(0.2, true); // 0.1 s hop
    assert.equal(spy.calls.length, 0);
    at(1, false);
    at(1.6, true); // 0.6 s fall
    assert.equal(spy.calls.length, 1);
    assert.equal(spy.calls[0].cue, 'land.stone');
  });

  it('teleports / net corrections do not fire a burst', () => {
    let t = 0;
    const spy = new SpySfx();
    const f = new FootstepDriver(spy, { now: () => t });
    f.update('p', { position: { x: 0, y: 0, z: 0 }, grounded: true, surface: 'dirt' });
    t = 0.016;
    f.update('p', { position: { x: 50, y: 0, z: 0 }, grounded: true, surface: 'dirt' });
    assert.equal(spy.calls.length, 0);
  });

  it('tracks several characters independently and forgets them', () => {
    let t = 0;
    const spy = new SpySfx();
    const f = new FootstepDriver(spy, { now: () => t });
    for (let i = 0; i <= 120; i++) {
      t = i / 60;
      f.update('local', { position: { x: 1.6 * t, y: 0, z: 0 }, grounded: true, surface: 'grass' });
      f.update('remote:7', { position: { x: 0, y: 0, z: 5.5 * t }, grounded: true, surface: 'wood' });
    }
    assert.ok(spy.calls.some((c) => c.o.sourceId === 'remote:7' && c.cue === 'footstep.wood'));
    assert.ok(spy.calls.some((c) => c.o.sourceId === 'local' && c.cue === 'footstep.grass'));
    f.forget('remote:7');
    assert.equal(f.trackedCount(), 1);
  });

  it('sneaking is quieter', () => {
    let t = 0;
    const spy = new SpySfx();
    const f = new FootstepDriver(spy, { now: () => t });
    for (let i = 0; i <= 60; i++) {
      t = i / 60;
      f.update('p', { position: { x: 1.6 * t, y: 0, z: 0 }, grounded: true, surface: 'grass', loudness: 0.4 });
    }
    assert.ok((spy.calls[0].o.volume ?? 1) < 0.4);
  });
});

describe('GameAudioRouter', () => {
  it('maps gathering, crafting, combat and UI events to cues', () => {
    assert.deepEqual(cuesForEvent({ type: 'chop' }), ['gather.chop']);
    assert.deepEqual(cuesForEvent({ type: 'chop', felled: true }), ['gather.chop', 'gather.fell']);
    assert.deepEqual(cuesForEvent({ type: 'mine', broken: true }), ['gather.mine', 'gather.break']);
    assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'anvil' }), ['craft.hammer']);
    assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'workbench' }), ['craft.saw']);
    assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'complete' }), ['craft.complete']);
    assert.deepEqual(cuesForEvent({ type: 'hit', heavy: true }), ['combat.hitHeavy']);
    assert.deepEqual(cuesForEvent({ type: 'ui', kind: 'deny' }), ['ui.deny']);
  });

  it('passes position/source/eventId and gives paired cues distinct ids', () => {
    const spy = new SpySfx();
    const r = new GameAudioRouter(spy);
    r.handle({ type: 'chop', felled: true, pos: { x: 1, y: 2, z: 3 }, sourceId: 'p2', eventId: 'ev9' });
    assert.deepEqual(spy.calls.map((c) => c.o.eventId), ['ev9', 'ev9#1']);
    assert.ok(spy.calls.every((c) => c.o.sourceId === 'p2' && c.o.pos?.z === 3));
  });

  it('boss roar ducks music and ambience, plays nothing itself', () => {
    const spy = new SpySfx();
    const ducks: [string, number][] = [];
    const r = new GameAudioRouter(spy, { duckFor: (bus: string, s: number) => (ducks.push([bus, s]), { release() {} }) });
    assert.deepEqual(r.handle({ type: 'bossRoar' }), []);
    assert.deepEqual(ducks, [['music', 2.5], ['ambience', 2.5]]);
    assert.equal(spy.calls.length, 0);
  });
});
