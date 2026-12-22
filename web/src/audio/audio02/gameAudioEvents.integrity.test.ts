/**
 * Integrity tests for gameAudioEvents.ts
 *
 * Pins actual code behaviour. Uses plain fake objects for SfxPlayer and AudioBuses.
 * No DOM, network, timers, or three.js.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  cuesForEvent,
  GameAudioRouter,
  type GameAudioEvent,
} from './gameAudioEvents.ts';

// ---------------------------------------------------------------------------
// Helpers / fakes
// ---------------------------------------------------------------------------

interface PlayCall {
  cue: string;
  opts: { pos?: { x: number; y: number; z: number }; sourceId?: string; eventId?: string };
}

function fakeSfx() {
  const calls: PlayCall[] = [];
  return {
    calls,
    play(cue: string, opts: Record<string, unknown> = {}) {
      const entry: PlayCall = { cue, opts: opts as PlayCall['opts'] };
      calls.push(entry);
      return { stop() {} } as any;
    },
  };
}

interface DuckCall {
  bus: string;
  seconds: number;
  opts: { depth: number };
}

function fakeBuses() {
  const calls: DuckCall[] = [];
  return {
    calls,
    duckFor(bus: string, seconds: number, opts: { depth: number }) {
      calls.push({ bus, seconds, opts });
    },
  };
}

// ---------------------------------------------------------------------------
// cuesForEvent — chop
// ---------------------------------------------------------------------------
describe('cuesForEvent', () => {
  describe('chop', () => {
    it('returns gather.chop when felled is falsy', () => {
      assert.deepEqual(cuesForEvent({ type: 'chop' }), ['gather.chop']);
    });

    it('returns gather.chop when felled is explicitly false', () => {
      assert.deepEqual(cuesForEvent({ type: 'chop', felled: false }), ['gather.chop']);
    });

    it('returns gather.chop AND gather.fell when felled is true', () => {
      assert.deepEqual(cuesForEvent({ type: 'chop', felled: true }), ['gather.chop', 'gather.fell']);
    });
  });

  // -------------------------------------------------------------------------
  // mine
  // -------------------------------------------------------------------------
  describe('mine', () => {
    it('returns gather.mine when broken is falsy', () => {
      assert.deepEqual(cuesForEvent({ type: 'mine' }), ['gather.mine']);
    });

    it('returns gather.mine when broken is explicitly false', () => {
      assert.deepEqual(cuesForEvent({ type: 'mine', broken: false }), ['gather.mine']);
    });

    it('returns gather.mine AND gather.break when broken is true', () => {
      assert.deepEqual(cuesForEvent({ type: 'mine', broken: true }), ['gather.mine', 'gather.break']);
    });
  });

  // -------------------------------------------------------------------------
  // pickup
  // -------------------------------------------------------------------------
  describe('pickup', () => {
    it('returns gather.pickup', () => {
      assert.deepEqual(cuesForEvent({ type: 'pickup' }), ['gather.pickup']);
    });
  });

  // -------------------------------------------------------------------------
  // craft
  // -------------------------------------------------------------------------
  describe('craft', () => {
    it('returns craft.complete for stage complete', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'complete' }), ['craft.complete']);
    });

    it('returns craft.fail for stage fail', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'fail' }), ['craft.fail']);
    });

    it('returns craft.hammer for stage work with no station', () => {
      // station is undefined → regex /saw|wood|bench|carp/i does NOT match → hammer
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work' }), ['craft.hammer']);
    });

    it('returns craft.saw for station "sawhorse"', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'sawhorse' }), ['craft.saw']);
    });

    it('returns craft.saw for station "workbench" (matches /bench/i)', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'workbench' }), ['craft.saw']);
    });

    it('returns craft.hammer for station "anvil" (no regex match)', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'anvil' }), ['craft.hammer']);
    });

    it('returns craft.hammer for station "forge" (no regex match)', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'forge' }), ['craft.hammer']);
    });

    it('returns craft.saw for station containing "wood" (case-insensitive)', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'Woodshop' }), ['craft.saw']);
    });

    it('returns craft.saw for station containing "carp" (carpenter)', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'carpenter' }), ['craft.saw']);
    });

    it('returns craft.hammer for an unknown station that does not match regex', () => {
      assert.deepEqual(cuesForEvent({ type: 'craft', stage: 'work', station: 'alchemy' }), ['craft.hammer']);
    });
  });

  // -------------------------------------------------------------------------
  // swing
  // -------------------------------------------------------------------------
  describe('swing', () => {
    it('returns combat.swing', () => {
      assert.deepEqual(cuesForEvent({ type: 'swing' }), ['combat.swing']);
    });
  });

  // -------------------------------------------------------------------------
  // hit
  // -------------------------------------------------------------------------
  describe('hit', () => {
    it('returns combat.hit when heavy is falsy', () => {
      assert.deepEqual(cuesForEvent({ type: 'hit' }), ['combat.hit']);
    });

    it('returns combat.hit when heavy is false', () => {
      assert.deepEqual(cuesForEvent({ type: 'hit', heavy: false }), ['combat.hit']);
    });

    it('returns combat.hitHeavy when heavy is true', () => {
      assert.deepEqual(cuesForEvent({ type: 'hit', heavy: true }), ['combat.hitHeavy']);
    });
  });

  // -------------------------------------------------------------------------
  // block
  // -------------------------------------------------------------------------
  describe('block', () => {
    it('returns combat.block', () => {
      assert.deepEqual(cuesForEvent({ type: 'block' }), ['combat.block']);
    });
  });

  // -------------------------------------------------------------------------
  // ui
  // -------------------------------------------------------------------------
  describe('ui', () => {
    it('returns ui.click for kind click', () => {
      assert.deepEqual(cuesForEvent({ type: 'ui', kind: 'click' }), ['ui.click']);
    });

    it('returns ui.confirm for kind confirm', () => {
      assert.deepEqual(cuesForEvent({ type: 'ui', kind: 'confirm' }), ['ui.confirm']);
    });

    it('returns ui.deny for kind deny', () => {
      assert.deepEqual(cuesForEvent({ type: 'ui', kind: 'deny' }), ['ui.deny']);
    });
  });

  // -------------------------------------------------------------------------
  // bossRoar
  // -------------------------------------------------------------------------
  describe('bossRoar', () => {
    it('returns an empty array (no cues)', () => {
      assert.deepEqual(cuesForEvent({ type: 'bossRoar' }), []);
    });

    it('returns an empty array even with duckSeconds set', () => {
      assert.deepEqual(cuesForEvent({ type: 'bossRoar', duckSeconds: 5 }), []);
    });
  });
});

// ---------------------------------------------------------------------------
// GameAudioRouter
// ---------------------------------------------------------------------------
describe('GameAudioRouter', () => {
  let sfx: ReturnType<typeof fakeSfx>;
  let buses: ReturnType<typeof fakeBuses>;
  let router: GameAudioRouter;

  beforeEach(() => {
    sfx = fakeSfx();
    buses = fakeBuses();
    router = new GameAudioRouter(sfx, buses as unknown as ConstructorParameters<typeof GameAudioRouter>[1]);
  });

  // -------------------------------------------------------------------------
  // Basic forwarding
  // -------------------------------------------------------------------------
  it('forwards cue and pos to sfx.play', () => {
    const pos = { x: 1, y: 2, z: 3 };
    router.handle({ type: 'swing', pos });
    assert.equal(sfx.calls.length, 1);
    assert.equal(sfx.calls[0].cue, 'combat.swing');
    assert.deepEqual(sfx.calls[0].opts.pos, pos);
  });

  it('forwards sourceId to sfx.play', () => {
    router.handle({ type: 'pickup', sourceId: 'player42' });
    assert.equal(sfx.calls[0].opts.sourceId, 'player42');
  });

  it('returns one PlayResult per cue', () => {
    const results = router.handle({ type: 'chop', felled: true, eventId: 'e1' });
    // chop+felled → 2 cues
    assert.equal(results.length, 2);
  });

  // -------------------------------------------------------------------------
  // eventId forwarding
  // -------------------------------------------------------------------------
  it('passes eventId unchanged for the first cue (index 0)', () => {
    router.handle({ type: 'chop', felled: true, eventId: 'abc' });
    assert.equal(sfx.calls[0].opts.eventId, 'abc');
  });

  it('appends #index for second cue when eventId is provided', () => {
    router.handle({ type: 'chop', felled: true, eventId: 'abc' });
    assert.equal(sfx.calls[1].opts.eventId, 'abc#1');
  });

  it('passes undefined eventId when none is provided', () => {
    router.handle({ type: 'chop', felled: true });
    assert.equal(sfx.calls[0].opts.eventId, undefined);
    assert.equal(sfx.calls[1].opts.eventId, undefined);
  });

  it('passes undefined eventId for single-cue events without eventId', () => {
    router.handle({ type: 'swing' });
    assert.equal(sfx.calls[0].opts.eventId, undefined);
  });

  // -------------------------------------------------------------------------
  // mine broken → two cues with correct eventIds
  // -------------------------------------------------------------------------
  it('mine broken produces two cues with correct eventIds', () => {
    router.handle({ type: 'mine', broken: true, eventId: 'm1' });
    assert.equal(sfx.calls.length, 2);
    assert.equal(sfx.calls[0].cue, 'gather.mine');
    assert.equal(sfx.calls[0].opts.eventId, 'm1');
    assert.equal(sfx.calls[1].cue, 'gather.break');
    assert.equal(sfx.calls[1].opts.eventId, 'm1#1');
  });

  // -------------------------------------------------------------------------
  // bossRoar — ducking
  // -------------------------------------------------------------------------
  it('bossRoar ducks music and ambience buses', () => {
    router.handle({ type: 'bossRoar' });
    assert.equal(buses.calls.length, 2);
    assert.equal(buses.calls[0].bus, 'music');
    assert.equal(buses.calls[1].bus, 'ambience');
  });

  it('bossRoar uses default 2.5 seconds when duckSeconds omitted', () => {
    router.handle({ type: 'bossRoar' });
    assert.equal(buses.calls[0].seconds, 2.5);
    assert.equal(buses.calls[1].seconds, 2.5);
  });

  it('bossRoar uses provided duckSeconds', () => {
    router.handle({ type: 'bossRoar', duckSeconds: 4 });
    assert.equal(buses.calls[0].seconds, 4);
    assert.equal(buses.calls[1].seconds, 4);
  });

  it('bossRoar ducks music with depth 0.3 and ambience with depth 0.4', () => {
    router.handle({ type: 'bossRoar' });
    assert.deepEqual(buses.calls[0].opts, { depth: 0.3 });
    assert.deepEqual(buses.calls[1].opts, { depth: 0.4 });
  });

  it('bossRoar returns empty PlayResult array', () => {
    const results = router.handle({ type: 'bossRoar' });
    assert.deepEqual(results, []);
  });

  it('bossRoar does not call sfx.play', () => {
    router.handle({ type: 'bossRoar' });
    assert.equal(sfx.calls.length, 0);
  });

  // -------------------------------------------------------------------------
  // Router without buses (optional dependency)
  // -------------------------------------------------------------------------
  it('works without buses (bossRoar does not throw)', () => {
    const noBusRouter = new GameAudioRouter(sfx);
    assert.doesNotThrow(() => noBusRouter.handle({ type: 'bossRoar' }));
  });

  it('works without buses for normal events', () => {
    const noBusRouter = new GameAudioRouter(sfx);
    const results = noBusRouter.handle({ type: 'hit', heavy: true });
    assert.equal(results.length, 1);
    assert.equal(sfx.calls[0].cue, 'combat.hitHeavy');
  });

  // -------------------------------------------------------------------------
  // NOTE on de-dupe: The header comment says "a server echo of your own
  // predicted hit doesn't play twice" via eventId, but the actual code in
  // GameAudioRouter.handle() does NOT perform de-duplication itself — it
  // merely forwards eventId to sfx.play. De-dupe is presumably in SfxPlayer.
  // We pin the code: router always calls sfx.play even with repeated eventIds.
  // -------------------------------------------------------------------------
  it('does not de-duplicate — calls sfx.play for repeated eventIds', () => {
    router.handle({ type: 'hit', eventId: 'dup1' });
    router.handle({ type: 'hit', eventId: 'dup1' });
    assert.equal(sfx.calls.length, 2);
  });
});
