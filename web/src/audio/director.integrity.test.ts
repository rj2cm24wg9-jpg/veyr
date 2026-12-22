import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Director, type Deck, type DirectorOpts, type DirectorState } from "./director.ts";
import {
  TRACKS,
  CUES,
  cueMatches,
  validateManifest,
  WORLD_MODES,
  type TrackDef,
  type CueDef,
  type Scene,
} from "./manifest.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal track definition for tests. */
function mkTrack(overrides: Partial<TrackDef> = {}): TrackDef {
  return {
    title: "Test",
    files: [{ src: "/audio/music/test.opus", type: 'audio/ogg; codecs="opus"' }],
    source: "test.mp3",
    durationSec: 120,
    gain: 0.5,
    outroFadeSec: 0,
    ...overrides,
  };
}

/** A fake Deck that records every call for later assertions. */
class FakeDeck implements Deck {
  log: { method: string; id: string; args: number[] }[] = [];
  positions: Record<string, number> = {};

  play(id: string, from: number, fadeSec: number) {
    this.log.push({ method: "play", id, args: [from, fadeSec] });
    this.positions[id] = from;
  }
  park(id: string, fadeSec: number) {
    this.log.push({ method: "park", id, args: [fadeSec] });
  }
  position(id: string): number {
    return this.positions[id] ?? 0;
  }

  plays(id?: string) {
    return this.log.filter((e) => e.method === "play" && (id === undefined || e.id === id));
  }
  parks(id?: string) {
    return this.log.filter((e) => e.method === "park" && (id === undefined || e.id === id));
  }
  reset() {
    this.log = [];
  }
}

function baseScene(overrides: Partial<Scene> = {}): Scene {
  return { mode: "play", zone: "z1", region: "r1", indoor: false, boss: null, combat: 0, ...overrides };
}

// ---------------------------------------------------------------------------
// manifest.ts – cueMatches & validateManifest (pure, no Director needed)
// ---------------------------------------------------------------------------

describe("cueMatches", () => {
  it("empty when matches everything", () => {
    assert.ok(cueMatches({}, baseScene()));
  });

  it("modes filter", () => {
    assert.ok(cueMatches({ modes: ["play"] }, baseScene()));
    assert.ok(!cueMatches({ modes: ["title"] }, baseScene()));
  });

  it("zones filter", () => {
    assert.ok(cueMatches({ zones: ["z1"] }, baseScene()));
    assert.ok(!cueMatches({ zones: ["z2"] }, baseScene()));
  });

  it("regions filter", () => {
    assert.ok(cueMatches({ regions: ["r1"] }, baseScene()));
    assert.ok(!cueMatches({ regions: ["r2"] }, baseScene()));
  });

  it("indoor filter", () => {
    assert.ok(cueMatches({ indoor: false }, baseScene()));
    assert.ok(!cueMatches({ indoor: true }, baseScene()));
    assert.ok(cueMatches({ indoor: true }, baseScene({ indoor: true })));
  });

  it("boss boolean filter", () => {
    assert.ok(cueMatches({ boss: false }, baseScene()));
    assert.ok(!cueMatches({ boss: true }, baseScene()));
    assert.ok(cueMatches({ boss: true }, baseScene({ boss: "grave_king" })));
    assert.ok(!cueMatches({ boss: false }, baseScene({ boss: "grave_king" })));
  });

  it("boss list filter", () => {
    assert.ok(cueMatches({ boss: ["grave_king"] }, baseScene({ boss: "grave_king" })));
    assert.ok(!cueMatches({ boss: ["grave_king"] }, baseScene({ boss: "other" })));
    assert.ok(!cueMatches({ boss: ["grave_king"] }, baseScene()));
  });

  it("combatMin filter", () => {
    assert.ok(cueMatches({ combatMin: 0.5 }, baseScene({ combat: 0.5 })));
    assert.ok(cueMatches({ combatMin: 0.5 }, baseScene({ combat: 1 })));
    assert.ok(!cueMatches({ combatMin: 0.5 }, baseScene({ combat: 0.4 })));
  });

  it("multiple filters combine with AND", () => {
    assert.ok(cueMatches({ modes: ["play"], indoor: false, boss: false }, baseScene()));
    assert.ok(!cueMatches({ modes: ["play"], indoor: true, boss: false }, baseScene()));
  });
});

describe("validateManifest", () => {
  it("real manifest is valid", () => {
    const errs = validateManifest(TRACKS, CUES);
    assert.deepStrictEqual(errs, []);
  });

  it("detects missing delivery files", () => {
    const t = { bad: mkTrack({ files: [] }) };
    const errs = validateManifest(t, []);
    assert.ok(errs.some((e) => e.includes("no delivery file")));
  });

  it("detects src outside /audio/", () => {
    const t = { bad: mkTrack({ files: [{ src: "/other/x.opus", type: "audio/ogg" }] }) };
    const errs = validateManifest(t, []);
    assert.ok(errs.some((e) => e.includes("outside /audio/")));
  });

  it("detects zero or negative duration", () => {
    const t = { bad: mkTrack({ durationSec: 0 }) };
    assert.ok(validateManifest(t, []).some((e) => e.includes("no duration")));
    const t2 = { bad: mkTrack({ durationSec: -1 }) };
    assert.ok(validateManifest(t2, []).some((e) => e.includes("no duration")));
  });

  it("detects gain outside (0,1]", () => {
    assert.ok(validateManifest({ bad: mkTrack({ gain: 0 }) }, []).some((e) => e.includes("gain")));
    assert.ok(validateManifest({ bad: mkTrack({ gain: 1.1 }) }, []).some((e) => e.includes("gain")));
    assert.deepStrictEqual(validateManifest({ ok: mkTrack({ gain: 1 }) }, []), []);
  });

  it("detects bad outro fade", () => {
    assert.ok(validateManifest({ bad: mkTrack({ outroFadeSec: -1 }) }, []).some((e) => e.includes("outro")));
    assert.ok(validateManifest({ bad: mkTrack({ outroFadeSec: 120 }) }, []).some((e) => e.includes("outro")));
  });

  it("detects duplicate cue ids", () => {
    const c: CueDef[] = [
      { id: "a", when: {}, playlist: ["ok"], gapSec: 0 },
      { id: "a", when: {}, playlist: ["ok"], gapSec: 0 },
    ];
    assert.ok(validateManifest({ ok: mkTrack() }, c).some((e) => e.includes("defined twice")));
  });

  it("detects empty playlist", () => {
    const c: CueDef[] = [{ id: "a", when: {}, playlist: [], gapSec: 0 }];
    assert.ok(validateManifest({ ok: mkTrack() }, c).some((e) => e.includes("empty playlist")));
  });

  it("detects unknown track in playlist", () => {
    const c: CueDef[] = [{ id: "a", when: {}, playlist: ["nope"], gapSec: 0 }];
    assert.ok(validateManifest({ ok: mkTrack() }, c).some((e) => e.includes("unknown track")));
  });

  it("detects negative gap", () => {
    const c: CueDef[] = [{ id: "a", when: {}, playlist: ["ok"], gapSec: -1 }];
    assert.ok(validateManifest({ ok: mkTrack() }, c).some((e) => e.includes("negative gap")));
  });

  it("detects holdSec without combatMin", () => {
    const c: CueDef[] = [{ id: "a", when: {}, playlist: ["ok"], gapSec: 0, holdSec: 5 }];
    assert.ok(validateManifest({ ok: mkTrack() }, c).some((e) => e.includes("holdSec")));
  });

  it("holdSec with combatMin is fine", () => {
    const c: CueDef[] = [{ id: "a", when: { combatMin: 0.5 }, playlist: ["ok"], gapSec: 0, holdSec: 5 }];
    assert.deepStrictEqual(validateManifest({ ok: mkTrack() }, c), []);
  });
});

describe("WORLD_MODES", () => {
  it("contains the expected modes", () => {
    for (const m of ["play", "bag", "talk", "dead", "reward", "pause", "shop", "journal", "map"]) {
      assert.ok(WORLD_MODES.includes(m), `missing ${m}`);
    }
    assert.equal(WORLD_MODES.length, 9);
  });
});

// ---------------------------------------------------------------------------
// Director – construction & initial state
// ---------------------------------------------------------------------------

describe("Director", () => {
  let deck: FakeDeck;
  const T: Record<string, TrackDef> = {
    a: mkTrack({ durationSec: 100 }),
    b: mkTrack({ durationSec: 80 }),
    c: mkTrack({ durationSec: 60 }),
  };

  function simpleCues(extra: Partial<CueDef>[] = []): CueDef[] {
    return [
      { id: "boss_cue", when: { modes: ["play"], boss: true }, playlist: ["c"], gapSec: 0 },
      { id: "combat_cue", when: { modes: ["play"], boss: false, combatMin: 0.5 }, playlist: ["b"], gapSec: 0, holdSec: 5 },
      { id: "world_cue", when: { modes: ["play"], indoor: false, boss: false }, playlist: ["a", "b"], gapSec: 4 },
      ...extra,
    ] as CueDef[];
  }

  function mkDirector(cues?: CueDef[], opts?: Partial<DirectorOpts>): Director {
    return new Director(deck, { tracks: T, cues: cues ?? simpleCues(), settleSec: 0, ...opts });
  }

  beforeEach(() => {
    deck = new FakeDeck();
  });

  // -----------------------------------------------------------------------
  // Basics
  // -----------------------------------------------------------------------

  it("returns synth=true before unlock", () => {
    const d = mkDirector();
    const s = d.update(baseScene(), 0, true);
    assert.equal(s.synth, true);
    assert.equal(s.track, null);
    assert.equal(s.cue, null);
  });

  it("returns synth=true when disabled", () => {
    const d = mkDirector();
    d.unlock();
    const s = d.update(baseScene(), 0, false);
    assert.equal(s.synth, true);
  });

  it("plays the first matching cue after unlock", () => {
    const d = mkDirector();
    d.unlock();
    const s = d.update(baseScene(), 0, true);
    assert.equal(s.cue, "world_cue");
    assert.equal(s.track, "a");
    assert.equal(s.synth, false);
    assert.equal(deck.plays("a").length, 1);
  });

  it("starts counter is incremented on play", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    assert.equal(d.starts["a"], 1);
  });

  // -----------------------------------------------------------------------
  // Cue priority (first match wins)
  // -----------------------------------------------------------------------

  it("boss cue beats combat and world cues", () => {
    const d = mkDirector();
    d.unlock();
    const s = d.update(baseScene({ boss: "dragon", combat: 1 }), 0, true);
    assert.equal(s.cue, "boss_cue");
    assert.equal(s.track, "c");
  });

  it("combat cue beats world cue", () => {
    const d = mkDirector();
    d.unlock();
    const s = d.update(baseScene({ combat: 0.8 }), 0, true);
    assert.equal(s.cue, "combat_cue");
    assert.equal(s.track, "b");
  });

  // -----------------------------------------------------------------------
  // No matching cue → synth
  // -----------------------------------------------------------------------

  it("returns synth when no cue matches", () => {
    const d = mkDirector();
    d.unlock();
    const s = d.update(baseScene({ mode: "title" }), 0, true);
    assert.equal(s.synth, true);
    assert.equal(s.track, null);
  });

  // -----------------------------------------------------------------------
  // Track carries on when new cue also lists it
  // -----------------------------------------------------------------------

  it("keeps a track that the new cue also lists", () => {
    // world_cue has ["a","b"], combat_cue has ["b"]
    const d = mkDirector();
    d.unlock();
    // start world_cue → plays "a"
    d.update(baseScene(), 0, true);
    // end "a" → gap
    d.ended("a");
    // advance past gap (4 s)
    d.update(baseScene(), 5, true);
    // now "b" should be playing under world_cue
    const s1 = d.update(baseScene(), 5, true);
    assert.equal(s1.track, "b");
    deck.reset();
    // switch to combat → "b" is in combat_cue's playlist, so no park/play
    const s2 = d.update(baseScene({ combat: 0.8 }), 6, true);
    assert.equal(s2.track, "b");
    assert.equal(s2.cue, "combat_cue");
    assert.equal(deck.parks().length, 0);
    assert.equal(deck.plays().length, 0);
  });

  // -----------------------------------------------------------------------
  // ended → gap → next track
  // -----------------------------------------------------------------------

  it("waits the gap then plays the next track", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    assert.equal(d.starts["a"], 1);
    d.ended("a");
    // still in gap
    const s1 = d.update(baseScene(), 2, true);
    assert.equal(s1.track, null);
    assert.equal(s1.cue, "world_cue");
    // gap over (4 s)
    const s2 = d.update(baseScene(), 5, true);
    assert.equal(s2.track, "b");
    assert.equal(d.starts["b"], 1);
  });

  // -----------------------------------------------------------------------
  // blocked → unlock again → plays
  // -----------------------------------------------------------------------

  it("blocked resets unlock and decrements starts", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    assert.equal(d.starts["a"], 1);
    d.blocked("a");
    // now locked again
    const s = d.update(baseScene(), 1, true);
    assert.equal(s.synth, true);
    assert.equal(s.track, null);
    assert.equal(d.starts["a"], 0);
    // unlock again → should play "a" again (it was put back as next)
    d.unlock();
    const s2 = d.update(baseScene(), 2, true);
    assert.equal(s2.track, "a");
    assert.equal(d.starts["a"], 1);
  });

  // -----------------------------------------------------------------------
  // fail → skip track
  // -----------------------------------------------------------------------

  it("fail skips the track and moves to the next", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    d.fail("a");
    // should immediately try next
    const s = d.update(baseScene(), 1, true);
    assert.equal(s.track, "b");
  });

  it("fail of all tracks in a cue returns synth", () => {
    const cues: CueDef[] = [{ id: "only", when: { modes: ["play"] }, playlist: ["a"], gapSec: 0 }];
    const d = mkDirector(cues);
    d.unlock();
    d.update(baseScene(), 0, true);
    d.fail("a");
    const s = d.update(baseScene(), 1, true);
    assert.equal(s.synth, true);
    assert.equal(s.track, null);
  });

  // -----------------------------------------------------------------------
  // park & resume
  // -----------------------------------------------------------------------

  it("parks when cue changes and resumes when it returns", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    deck.positions["a"] = 30;
    // switch to boss → parks "a"
    d.update(baseScene({ boss: "dragon" }), 2, true);
    assert.ok(deck.parks("a").length >= 1);
    // boss ends → world cue returns → resumes "a" from ~30
    deck.reset();
    const s = d.update(baseScene(), 4, true);
    assert.equal(s.track, "a");
    const playA = deck.plays("a");
    assert.ok(playA.length >= 1);
    assert.ok(playA[0].args[0] >= 30, "should resume from parked position");
  });

  it("does not resume a parked track after resumeWithinSec expires", () => {
    const d = mkDirector(undefined, { resumeWithinSec: 10 });
    d.unlock();
    d.update(baseScene(), 0, true);
    deck.positions["a"] = 30;
    // switch to boss
    d.update(baseScene({ boss: "dragon" }), 2, true);
    // come back way later
    deck.reset();
    const s = d.update(baseScene(), 200, true);
    // parked resume expired; playlist next pointer had advanced past "a",
    // so the next track "b" starts from its beginning
    assert.equal(s.track, "b");
    const playB = deck.plays("b");
    assert.ok(playB.length >= 1);
    assert.equal(playB[0].args[0], 0);
  });

  // -----------------------------------------------------------------------
  // settle delay
  // -----------------------------------------------------------------------

  it("non-boss cue change waits settleSec", () => {
    const d = mkDirector(undefined, { settleSec: 2 });
    d.unlock();
    d.update(baseScene(), 0, true);
    // switch to indoor (no cue matches) at t=1
    const s1 = d.update(baseScene({ indoor: true }), 1, true);
    // still playing old cue because settle hasn't elapsed
    assert.equal(s1.track, "a");
    // at t=3.5 settle has passed
    const s2 = d.update(baseScene({ indoor: true }), 3.5, true);
    assert.equal(s2.synth, true);
  });

  it("boss fight skips settle delay", () => {
    const d = mkDirector(undefined, { settleSec: 10 });
    d.unlock();
    d.update(baseScene(), 0, true);
    // boss appears at t=1 → immediate switch
    const s = d.update(baseScene({ boss: "dragon" }), 1, true);
    assert.equal(s.cue, "boss_cue");
    assert.equal(s.track, "c");
  });

  // -----------------------------------------------------------------------
  // holdSec for combat
  // -----------------------------------------------------------------------

  it("combat music holds for holdSec after combat drops", () => {
    const d = mkDirector(undefined, { settleSec: 0 });
    d.unlock();
    // start combat
    d.update(baseScene({ combat: 0.8 }), 0, true);
    assert.equal(d.update(baseScene({ combat: 0.8 }), 1, true).cue, "combat_cue");
    // combat drops at t=2
    const s1 = d.update(baseScene({ combat: 0 }), 2, true);
    // still held (holdSec=5, only 0s since last met)
    assert.equal(s1.cue, "combat_cue");
    // at t=6 still held (metAt was 1, so 6-1=5 which is not < 5)
    // Actually holdSec check: this.now - this.metAt < c.holdSec → 6-1=5 < 5 is false
    // But the rest of `when` must still hold (modes, boss:false) and it does, so it falls through
    // to world_cue
    const s2 = d.update(baseScene({ combat: 0 }), 7, true);
    assert.equal(s2.cue, "world_cue");
  });

  // -----------------------------------------------------------------------
  // Crossfade parameter
  // -----------------------------------------------------------------------

  it("crossfade is applied when switching between cues", () => {
    const d = mkDirector(undefined, { crossfadeSec: 3, settleSec: 0 });
    d.unlock();
    d.update(baseScene(), 0, true);
    deck.positions["a"] = 10;
    deck.reset();
    // switch to boss
    d.update(baseScene({ boss: "dragon" }), 1, true);
    // park should use crossfadeSec
    const parkA = deck.parks("a");
    assert.ok(parkA.length >= 1);
    assert.equal(parkA[0].args[0], 3);
  });

  it("first track from beginning has fadeSec=0 when no prior cue active", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    const playA = deck.plays("a");
    assert.equal(playA[0].args[1], 0, "first track should not fade in");
  });

  // -----------------------------------------------------------------------
  // Playlist cycling
  // -----------------------------------------------------------------------

  it("cycles through the playlist round-robin", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    assert.equal(d.starts["a"], 1);
    d.ended("a");
    d.update(baseScene(), 10, true); // past gap
    assert.equal(d.starts["b"], 1);
    d.ended("b");
    d.update(baseScene(), 20, true); // past gap
    assert.equal(d.starts["a"], 2); // wraps back to "a"
  });

  // -----------------------------------------------------------------------
  // Disabling parks current track
  // -----------------------------------------------------------------------

  it("parks when disabled mid-track", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    deck.reset();
    d.update(baseScene(), 1, false);
    assert.ok(deck.parks("a").length >= 1);
  });

  // -----------------------------------------------------------------------
  // blocked for a track not currently playing is ignored
  // -----------------------------------------------------------------------

  it("blocked for a non-current track still locks the director", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    // blocked() clears the unlock before checking the current track,
    // so even a non-current id parks playback until the next gesture
    d.blocked("b");
    const s = d.update(baseScene(), 1, true);
    assert.equal(s.track, null);
    assert.equal(s.synth, true);
  });

  // -----------------------------------------------------------------------
  // ended for a non-current track is ignored
  // -----------------------------------------------------------------------

  it("ended for a non-current track is a no-op", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    d.ended("b");
    const s = d.update(baseScene(), 1, true);
    assert.equal(s.track, "a");
  });

  // -----------------------------------------------------------------------
  // fail for a non-current track marks it failed
  // -----------------------------------------------------------------------

  it("fail for a non-current track still marks it failed", () => {
    const cues: CueDef[] = [
      { id: "w", when: { modes: ["play"] }, playlist: ["a", "b"], gapSec: 0 },
    ];
    const d = mkDirector(cues);
    d.unlock();
    d.update(baseScene(), 0, true);
    // fail "b" while "a" is playing
    d.fail("b");
    d.ended("a");
    // next should be "a" again since "b" is failed
    const s = d.update(baseScene(), 1, true);
    assert.equal(s.track, "a");
  });

  // -----------------------------------------------------------------------
  // Multiple parked tracks: second park moves first to places
  // -----------------------------------------------------------------------

  it("second park moves first parked track to places map", () => {
    const cues: CueDef[] = [
      { id: "boss1", when: { modes: ["play"], boss: ["b1"] }, playlist: ["c"], gapSec: 0 },
      { id: "boss2", when: { modes: ["play"], boss: ["b2"] }, playlist: ["b"], gapSec: 0 },
      { id: "world", when: { modes: ["play"], boss: false }, playlist: ["a"], gapSec: 0 },
    ];
    const d = mkDirector(cues, { settleSec: 0 });
    d.unlock();
    // play world → "a"
    d.update(baseScene(), 0, true);
    deck.positions["a"] = 20;
    // boss1 → parks "a", plays "c"
    d.update(baseScene({ boss: "b1" }), 1, true);
    deck.positions["c"] = 10;
    // boss2 → parks "c", "a" goes to places
    d.update(baseScene({ boss: "b2" }), 2, true);
    // back to world → should resume "a" from places
    deck.reset();
    const s = d.update(baseScene(), 3, true);
    assert.equal(s.track, "a");
    const playA = deck.plays("a");
    assert.ok(playA.length >= 1);
    assert.ok(playA[0].args[0] >= 20, "should resume from places position");
  });

  // -----------------------------------------------------------------------
  // Does not resume a track near its end (< 10 s remaining)
  // -----------------------------------------------------------------------

  it("does not resume a parked track with less than 10s remaining", () => {
    const d = mkDirector();
    d.unlock();
    d.update(baseScene(), 0, true);
    // "a" has durationSec=100; park it at 95s (only 5s left)
    deck.positions["a"] = 95;
    d.update(baseScene({ boss: "dragon" }), 1, true);
    // return to world
    deck.reset();
    const s = d.update(baseScene(), 3, true);
    // should NOT resume "a" from 95; should start fresh
    // The playlist next pointer was advanced past "a" when it was started,
    // so it should try "b" or start "a" from 0
    assert.equal(s.track, "b");
    const playB = deck.plays("b");
    assert.ok(playB.length >= 1);
    assert.equal(playB[0].args[0], 0, "next track starts from beginning, not a near-end resume");
  });

  // -----------------------------------------------------------------------
  // Real TRACKS and CUES: menu cue
  // -----------------------------------------------------------------------

  it("real manifest: title mode triggers menu cue", () => {
    const realDeck = new FakeDeck();
    const d = new Director(realDeck, { settleSec: 0 });
    d.unlock();
    const s = d.update({ mode: "title", zone: "", region: "", indoor: false, boss: null, combat: 0 }, 0, true);
    assert.equal(s.cue, "menu");
    assert.equal(s.track, "veyrmarch_chronicle");
    assert.equal(s.synth, false);
  });

  it("real manifest: grave_king boss triggers grave_king cue", () => {
    const realDeck = new FakeDeck();
    const d = new Director(realDeck, { settleSec: 0 });
    d.unlock();
    const s = d.update({ mode: "play", zone: "z", region: "r", indoor: false, boss: "grave_king", combat: 1 }, 0, true);
    assert.equal(s.cue, "grave_king");
    assert.equal(s.track, "the_grave_kings_awakening");
  });

  it("real manifest: generic boss triggers boss cue", () => {
    const realDeck = new FakeDeck();
    const d = new Director(realDeck, { settleSec: 0 });
    d.unlock();
    const s = d.update({ mode: "play", zone: "z", region: "r", indoor: false, boss: "other_boss", combat: 1 }, 0, true);
    assert.equal(s.cue, "boss");
    assert.equal(s.track, "cc0_sinister_boss_appears");
  });

  it("real manifest: high combat triggers combat cue", () => {
    const realDeck = new FakeDeck();
    const d = new Director(realDeck, { settleSec: 0 });
    d.unlock();
    const s = d.update({ mode: "play", zone: "z", region: "r", indoor: false, boss: null, combat: 0.8 }, 0, true);
    assert.equal(s.cue, "combat");
    assert.equal(s.track, "war_of_the_veyrmarch");
  });

  it("real manifest: outdoor play triggers world cue", () => {
    const realDeck = new FakeDeck();
    const d = new Director(realDeck, { settleSec: 0 });
    d.unlock();
    const s = d.update({ mode: "play", zone: "z", region: "r", indoor: false, boss: null, combat: 0 }, 0, true);
    assert.equal(s.cue, "world");
    assert.equal(s.track, "the_forgotten_kingdom");
  });

  it("real manifest: indoor play with no combat returns synth", () => {
    const realDeck = new FakeDeck();
    const d = new Director(realDeck, { settleSec: 0 });
    d.unlock();
    const s = d.update({ mode: "play", zone: "z", region: "r", indoor: true, boss: null, combat: 0 }, 0, true);
    assert.equal(s.synth, true);
  });

  // -----------------------------------------------------------------------
  // Default opts
  // -----------------------------------------------------------------------

  it("uses default opts when none provided", () => {
    const realDeck = new FakeDeck();
    // Just ensure construction with no opts doesn't throw
    const d = new Director(realDeck);
    d.unlock();
    // update with a scene that matches menu
    const s = d.update({ mode: "title", zone: "", region: "", indoor: false, boss: null, combat: 0 }, 0, true);
    assert.equal(s.cue, "menu");
  });

  // -----------------------------------------------------------------------
  // Combat settle delay (combatMin cue waits even with no current track)
  // -----------------------------------------------------------------------

  it("combat cue waits settleSec even when nothing is playing", () => {
    const d = mkDirector(undefined, { settleSec: 2 });
    d.unlock();
    // indoor scene → no cue → synth
    d.update(baseScene({ indoor: true }), 0, true);
    // now switch to combat scene at t=1
    const s1 = d.update(baseScene({ combat: 0.8 }), 1, true);
    // combat_cue has combatMin, so settle applies even with no current track
    // But wait: the scene also matches world_cue (outdoor, no boss). Let's check:
    // Actually combat: 0.8 + indoor: false + boss: null → combat_cue matches first (boss:false, combatMin:0.5)
    // But world_cue also matches. combat_cue is first. The settle check:
    // `!scene.boss && (this.cur || cue?.when.combatMin !== undefined)` → true, so settle applies.
    // active was null, want changes to combat_cue at t=1, settle=2, so at t=1 it hasn't settled.
    // But active is null and want is combat_cue... the code checks `id !== this.active` → true,
    // and `now - this.wantSince < settle` → 0 < 2 → true, so returns current state (synth).
    assert.equal(s1.synth, true);
    // at t=3.5 settle has passed
    const s2 = d.update(baseScene({ combat: 0.8 }), 3.5, true);
    assert.equal(s2.cue, "combat_cue");
  });
});
