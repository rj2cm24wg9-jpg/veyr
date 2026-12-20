import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  TRACKS,
  CUES,
  WORLD_MODES,
  cueMatches,
  validateManifest,
  type TrackDef,
  type TrackId,
  type Scene,
  type CueWhen,
} from "./manifest.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const trackEntries = Object.entries(TRACKS) as [TrackId, TrackDef][];
const trackIds = trackEntries.map(([id]) => id);

function scene(overrides: Partial<Scene> = {}): Scene {
  return { mode: "play", zone: "forest", region: "veyrmarch", indoor: false, boss: null, combat: 0, ...overrides };
}

// ---------------------------------------------------------------------------
// TRACKS – structural invariants
// ---------------------------------------------------------------------------

describe("TRACKS", () => {
  it("has at least one track", () => {
    assert.ok(trackEntries.length > 0);
  });

  it("every track has a non-empty title", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.title.length > 0, `${id}: empty title`);
    }
  });

  it("every track has at least one delivery file", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.files.length > 0, `${id}: no files`);
    }
  });

  it("every delivery file src starts with /audio/music/", () => {
    for (const [id, t] of trackEntries) {
      for (const f of t.files) {
        assert.ok(f.src.startsWith("/audio/music/"), `${id}: ${f.src}`);
      }
    }
  });

  it("every delivery file has a non-empty MIME type", () => {
    for (const [id, t] of trackEntries) {
      for (const f of t.files) {
        assert.ok(f.type.length > 0, `${id}: empty type for ${f.src}`);
      }
    }
  });

  it("every track has a positive duration", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.durationSec > 0, `${id}: durationSec=${t.durationSec}`);
    }
  });

  it("every track gain is in (0, 1]", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.gain > 0 && t.gain <= 1, `${id}: gain=${t.gain}`);
    }
  });

  it("outroFadeSec is non-negative and less than duration", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.outroFadeSec >= 0, `${id}: negative outroFadeSec`);
      assert.ok(t.outroFadeSec < t.durationSec, `${id}: outroFadeSec >= durationSec`);
    }
  });

  it("every track has a non-empty source string", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.source.length > 0, `${id}: empty source`);
    }
  });

  it("delivery file srcs are unique across all tracks", () => {
    const seen = new Set<string>();
    for (const [id, t] of trackEntries) {
      for (const f of t.files) {
        assert.ok(!seen.has(f.src), `${id}: duplicate src ${f.src}`);
        seen.add(f.src);
      }
    }
  });

  it("pins the exact set of track ids", () => {
    const expected = new Set([
      "veyrmarch_chronicle",
      "the_forgotten_kingdom",
      "war_of_the_veyrmarch",
      "the_grave_kings_awakening",
      "cc0_battle_theme_a",
      "cc0_battle_theme_b",
      "cc0_sinister_boss_appears",
      "main_menu", "exploration_day", "cave_enter", "night_calm", "night_threat", "combat_start",
      "boss_start", "boss_grave_king", "homestead_build", "victory_stinger", "defeat_death",
      "story_act_1", "story_act_2", "story_act_3", "story_act_4", "story_act_5",
    ]);
    assert.deepStrictEqual(new Set(trackIds), expected);
  });

  it("pins specific track durations", () => {
    assert.equal(TRACKS.veyrmarch_chronicle.durationSec, 348.03);
    assert.equal(TRACKS.the_forgotten_kingdom.durationSec, 155.04);
    assert.equal(TRACKS.war_of_the_veyrmarch.durationSec, 180.04);
    assert.equal(TRACKS.the_grave_kings_awakening.durationSec, 210.05);
    assert.equal(TRACKS.cc0_battle_theme_a.durationSec, 95.86);
    assert.equal(TRACKS.cc0_battle_theme_b.durationSec, 66.04);
    assert.equal(TRACKS.cc0_sinister_boss_appears.durationSec, 44.64);
  });

  it("pins specific track gains", () => {
    assert.equal(TRACKS.veyrmarch_chronicle.gain, 0.5);
    assert.equal(TRACKS.the_forgotten_kingdom.gain, 0.5);
    assert.equal(TRACKS.cc0_battle_theme_a.gain, 0.42);
    assert.equal(TRACKS.cc0_battle_theme_b.gain, 0.54);
    assert.equal(TRACKS.cc0_sinister_boss_appears.gain, 0.83);
  });

  it("pins outroFadeSec values", () => {
    assert.equal(TRACKS.veyrmarch_chronicle.outroFadeSec, 0);
    assert.equal(TRACKS.the_forgotten_kingdom.outroFadeSec, 5);
    assert.equal(TRACKS.war_of_the_veyrmarch.outroFadeSec, 0);
    assert.equal(TRACKS.the_grave_kings_awakening.outroFadeSec, 0);
  });

  it("every track offers opus first, then m4a", () => {
    for (const [id, t] of trackEntries) {
      assert.ok(t.files.length >= 2, `${id}: expected at least 2 files`);
      assert.ok(t.files[0].src.endsWith(".opus"), `${id}: first file not opus`);
      assert.ok(t.files[0].type.includes("opus"), `${id}: first type not opus`);
      assert.ok(t.files[1].src.endsWith(".m4a"), `${id}: second file not m4a`);
      assert.ok(t.files[1].type.includes("mp4a"), `${id}: second type not mp4a`);
    }
  });
});

// ---------------------------------------------------------------------------
// CUES – structural invariants
// ---------------------------------------------------------------------------

describe("CUES", () => {
  it("has at least one cue", () => {
    assert.ok(CUES.length > 0);
  });

  it("every cue id is unique", () => {
    const ids = CUES.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("every cue has a non-empty playlist", () => {
    for (const c of CUES) {
      assert.ok(c.playlist.length > 0, `cue ${c.id}: empty playlist`);
    }
  });

  it("every playlist track exists in TRACKS", () => {
    for (const c of CUES) {
      for (const t of c.playlist) {
        assert.ok(t in TRACKS, `cue ${c.id}: unknown track ${t}`);
      }
    }
  });

  it("gapSec is non-negative for every cue", () => {
    for (const c of CUES) {
      assert.ok(c.gapSec >= 0, `cue ${c.id}: negative gap`);
    }
  });

  it("holdSec is only present when combatMin is defined", () => {
    for (const c of CUES) {
      if (c.holdSec !== undefined) {
        assert.ok(c.when.combatMin !== undefined, `cue ${c.id}: holdSec without combatMin`);
        assert.ok(c.holdSec >= 0, `cue ${c.id}: negative holdSec`);
      }
    }
  });

  it("pins the exact cue ids in order", () => {
    assert.deepStrictEqual(
      CUES.map((c) => c.id),
      ["menu", "defeat", "victory", "grave_king", "boss", "combat", "homestead", "cave", "night_threat", "night", "story_act_1", "story_act_2", "story_act_3", "story_act_4", "story_act_5", "world"],
    );
  });

  it("pins the menu cue playlist", () => {
    const menu = CUES.find((c) => c.id === "menu")!;
    assert.deepStrictEqual(menu.playlist, ["main_menu"]);
    assert.equal(menu.gapSec, 6);
  });

  it("pins the combat cue playlist and holdSec", () => {
    const combat = CUES.find((c) => c.id === "combat")!;
    assert.deepStrictEqual(combat.playlist, ["combat_start", "cc0_battle_theme_a", "cc0_battle_theme_b"]);
    assert.equal(combat.gapSec, 0);
    assert.equal(combat.holdSec, 8);
    assert.equal(combat.when.combatMin, 0.5);
  });

  it("pins the world cue playlist and gap", () => {
    const world = CUES.find((c) => c.id === "world")!;
    assert.deepStrictEqual(world.playlist, ["exploration_day"]);
    assert.equal(world.gapSec, 6);
  });

  it("pins the grave_king cue boss list", () => {
    const gk = CUES.find((c) => c.id === "grave_king")!;
    assert.deepStrictEqual(gk.when.boss, ["grave_king"]);
    assert.deepStrictEqual(gk.playlist, ["boss_grave_king"]);
  });

  it("pins the generic boss cue", () => {
    const boss = CUES.find((c) => c.id === "boss")!;
    assert.equal(boss.when.boss, true);
    assert.deepStrictEqual(boss.playlist, ["boss_start", "cc0_sinister_boss_appears"]);
  });
});

// ---------------------------------------------------------------------------
// WORLD_MODES
// ---------------------------------------------------------------------------

describe("WORLD_MODES", () => {
  it("pins the exact set of world modes", () => {
    assert.deepStrictEqual(WORLD_MODES, ["play", "bag", "talk", "dead", "reward", "pause", "shop", "journal", "map"]);
  });

  it("does not include title/select/create", () => {
    for (const m of ["title", "select", "create"]) {
      assert.ok(!WORLD_MODES.includes(m), `${m} should not be a world mode`);
    }
  });
});

// ---------------------------------------------------------------------------
// validateManifest
// ---------------------------------------------------------------------------

describe("validateManifest", () => {
  it("returns no errors for the real manifest", () => {
    const errors = validateManifest();
    assert.deepStrictEqual(errors, []);
  });

  it("is deterministic across repeated calls", () => {
    assert.deepStrictEqual(validateManifest(), validateManifest());
  });

  it("detects a track with no delivery files", () => {
    const bad = { ...TRACKS, broken: { ...TRACKS.veyrmarch_chronicle, files: [] } };
    const errs = validateManifest(bad, CUES);
    assert.ok(errs.some((e) => e.includes("broken") && e.includes("no delivery file")));
  });

  it("detects a file src outside /audio/", () => {
    const bad = {
      ...TRACKS,
      broken: { ...TRACKS.veyrmarch_chronicle, files: [{ src: "/other/x.opus", type: "audio/ogg" }] },
    };
    const errs = validateManifest(bad, CUES);
    assert.ok(errs.some((e) => e.includes("broken") && e.includes("outside /audio/")));
  });

  it("detects zero or negative duration", () => {
    const bad = { ...TRACKS, broken: { ...TRACKS.veyrmarch_chronicle, durationSec: 0 } };
    const errs = validateManifest(bad, CUES);
    assert.ok(errs.some((e) => e.includes("broken") && e.includes("no duration")));
  });

  it("detects gain outside (0, 1]", () => {
    for (const g of [0, -0.1, 1.01]) {
      const bad = { ...TRACKS, broken: { ...TRACKS.veyrmarch_chronicle, gain: g } };
      const errs = validateManifest(bad, CUES);
      assert.ok(errs.some((e) => e.includes("broken") && e.includes("gain")), `gain=${g} should fail`);
    }
  });

  it("accepts gain at exactly 1", () => {
    const ok = { ...TRACKS, edge: { ...TRACKS.veyrmarch_chronicle, gain: 1 } };
    const errs = validateManifest(ok, CUES);
    assert.ok(!errs.some((e) => e.includes("edge") && e.includes("gain")));
  });

  it("detects negative outroFadeSec", () => {
    const bad = { ...TRACKS, broken: { ...TRACKS.veyrmarch_chronicle, outroFadeSec: -1 } };
    const errs = validateManifest(bad, CUES);
    assert.ok(errs.some((e) => e.includes("broken") && e.includes("outro fade")));
  });

  it("detects outroFadeSec >= durationSec", () => {
    const bad = { ...TRACKS, broken: { ...TRACKS.veyrmarch_chronicle, outroFadeSec: 999 } };
    const errs = validateManifest(bad, CUES);
    assert.ok(errs.some((e) => e.includes("broken") && e.includes("outro fade")));
  });

  it("detects duplicate cue ids", () => {
    const dupes = [...CUES, { ...CUES[0] }];
    const errs = validateManifest(TRACKS, dupes);
    assert.ok(errs.some((e) => e.includes("defined twice")));
  });

  it("detects empty playlist in a cue", () => {
    const bad = [{ id: "empty", when: {}, playlist: [], gapSec: 0 }];
    const errs = validateManifest(TRACKS, bad);
    assert.ok(errs.some((e) => e.includes("empty") && e.includes("empty playlist")));
  });

  it("detects unknown track in a cue playlist", () => {
    const bad = [{ id: "bad_ref", when: {}, playlist: ["nonexistent_track"], gapSec: 0 }];
    const errs = validateManifest(TRACKS, bad);
    assert.ok(errs.some((e) => e.includes("bad_ref") && e.includes("unknown track")));
  });

  it("detects negative gapSec", () => {
    const bad = [{ id: "neg_gap", when: {}, playlist: ["veyrmarch_chronicle"], gapSec: -1 }];
    const errs = validateManifest(TRACKS, bad);
    assert.ok(errs.some((e) => e.includes("neg_gap") && e.includes("negative gap")));
  });

  it("detects holdSec without combatMin", () => {
    const bad = [{ id: "bad_hold", when: {}, playlist: ["veyrmarch_chronicle"], gapSec: 0, holdSec: 5 }];
    const errs = validateManifest(TRACKS, bad);
    assert.ok(errs.some((e) => e.includes("bad_hold") && e.includes("holdSec")));
  });

  it("accepts holdSec when combatMin is present", () => {
    const ok = [{ id: "ok_hold", when: { combatMin: 0.5 }, playlist: ["combat_start"], gapSec: 0, holdSec: 5 }];
    const errs = validateManifest(TRACKS, ok);
    assert.ok(!errs.some((e) => e.includes("ok_hold")));
  });
});

// ---------------------------------------------------------------------------
// cueMatches – exhaustive field-by-field
// ---------------------------------------------------------------------------

describe("cueMatches", () => {
  it("empty when matches any scene", () => {
    assert.ok(cueMatches({}, scene()));
    assert.ok(cueMatches({}, scene({ mode: "title", indoor: true, boss: "grave_king", combat: 1 })));
  });

  // modes
  it("modes: matches when scene mode is in the list", () => {
    assert.ok(cueMatches({ modes: ["play", "bag"] }, scene({ mode: "play" })));
    assert.ok(cueMatches({ modes: ["play", "bag"] }, scene({ mode: "bag" })));
  });

  it("modes: rejects when scene mode is not in the list", () => {
    assert.ok(!cueMatches({ modes: ["title"] }, scene({ mode: "play" })));
  });

  // zones
  it("zones: matches when scene zone is in the list", () => {
    assert.ok(cueMatches({ zones: ["forest", "cave"] }, scene({ zone: "forest" })));
  });

  it("zones: rejects when scene zone is not in the list", () => {
    assert.ok(!cueMatches({ zones: ["cave"] }, scene({ zone: "forest" })));
  });

  // regions
  it("regions: matches when scene region is in the list", () => {
    assert.ok(cueMatches({ regions: ["veyrmarch"] }, scene({ region: "veyrmarch" })));
  });

  it("regions: rejects when scene region is not in the list", () => {
    assert.ok(!cueMatches({ regions: ["ashlands"] }, scene({ region: "veyrmarch" })));
  });

  // indoor
  it("indoor: matches when boolean matches", () => {
    assert.ok(cueMatches({ indoor: false }, scene({ indoor: false })));
    assert.ok(cueMatches({ indoor: true }, scene({ indoor: true })));
  });

  it("indoor: rejects when boolean differs", () => {
    assert.ok(!cueMatches({ indoor: true }, scene({ indoor: false })));
    assert.ok(!cueMatches({ indoor: false }, scene({ indoor: true })));
  });

  // boss – boolean true
  it("boss true: matches any boss fight", () => {
    assert.ok(cueMatches({ boss: true }, scene({ boss: "grave_king" })));
    assert.ok(cueMatches({ boss: true }, scene({ boss: "dragon" })));
  });

  it("boss true: rejects no boss", () => {
    assert.ok(!cueMatches({ boss: true }, scene({ boss: null })));
  });

  // boss – boolean false
  it("boss false: matches no boss", () => {
    assert.ok(cueMatches({ boss: false }, scene({ boss: null })));
  });

  it("boss false: rejects any boss", () => {
    assert.ok(!cueMatches({ boss: false }, scene({ boss: "grave_king" })));
  });

  // boss – string list
  it("boss list: matches listed boss", () => {
    assert.ok(cueMatches({ boss: ["grave_king"] }, scene({ boss: "grave_king" })));
    assert.ok(cueMatches({ boss: ["a", "b"] }, scene({ boss: "b" })));
  });

  it("boss list: rejects unlisted boss", () => {
    assert.ok(!cueMatches({ boss: ["grave_king"] }, scene({ boss: "dragon" })));
  });

  it("boss list: rejects null boss", () => {
    assert.ok(!cueMatches({ boss: ["grave_king"] }, scene({ boss: null })));
  });

  // combatMin
  it("combatMin: matches when combat >= threshold", () => {
    assert.ok(cueMatches({ combatMin: 0.5 }, scene({ combat: 0.5 })));
    assert.ok(cueMatches({ combatMin: 0.5 }, scene({ combat: 1 })));
  });

  it("combatMin: rejects when combat < threshold", () => {
    assert.ok(!cueMatches({ combatMin: 0.5 }, scene({ combat: 0.49 })));
    assert.ok(!cueMatches({ combatMin: 0.5 }, scene({ combat: 0 })));
  });

  it("combatMin 0 matches combat 0", () => {
    assert.ok(cueMatches({ combatMin: 0 }, scene({ combat: 0 })));
  });

  // combined fields
  it("all fields must match simultaneously", () => {
    const w: CueWhen = { modes: ["play"], zones: ["forest"], regions: ["veyrmarch"], indoor: false, boss: false, combatMin: 0.3 };
    assert.ok(cueMatches(w, scene({ mode: "play", zone: "forest", region: "veyrmarch", indoor: false, boss: null, combat: 0.5 })));
    // fail on one field
    assert.ok(!cueMatches(w, scene({ mode: "title", zone: "forest", region: "veyrmarch", indoor: false, boss: null, combat: 0.5 })));
    assert.ok(!cueMatches(w, scene({ mode: "play", zone: "cave", region: "veyrmarch", indoor: false, boss: null, combat: 0.5 })));
    assert.ok(!cueMatches(w, scene({ mode: "play", zone: "forest", region: "ashlands", indoor: false, boss: null, combat: 0.5 })));
    assert.ok(!cueMatches(w, scene({ mode: "play", zone: "forest", region: "veyrmarch", indoor: true, boss: null, combat: 0.5 })));
    assert.ok(!cueMatches(w, scene({ mode: "play", zone: "forest", region: "veyrmarch", indoor: false, boss: "x", combat: 0.5 })));
    assert.ok(!cueMatches(w, scene({ mode: "play", zone: "forest", region: "veyrmarch", indoor: false, boss: null, combat: 0.1 })));
  });

  it("is deterministic", () => {
    const w: CueWhen = { modes: ["play"], boss: true, combatMin: 0.5 };
    const s = scene({ mode: "play", boss: "x", combat: 0.8 });
    const r1 = cueMatches(w, s);
    const r2 = cueMatches(w, s);
    assert.equal(r1, r2);
    assert.equal(r1, true);
  });
});

// ---------------------------------------------------------------------------
// cueMatches against real CUES – first-match semantics
// ---------------------------------------------------------------------------

describe("cueMatches with real CUES (first-match)", () => {
  function firstCue(s: Scene): string | null {
    for (const c of CUES) {
      if (cueMatches(c.when, s)) return c.id;
    }
    return null;
  }

  it("title screen matches menu", () => {
    assert.equal(firstCue(scene({ mode: "title" })), "menu");
  });

  it("select screen matches menu", () => {
    assert.equal(firstCue(scene({ mode: "select" })), "menu");
  });

  it("create screen matches menu", () => {
    assert.equal(firstCue(scene({ mode: "create" })), "menu");
  });

  it("grave_king boss in play matches grave_king cue", () => {
    assert.equal(firstCue(scene({ mode: "play", boss: "grave_king", combat: 1 })), "grave_king");
  });

  it("other boss in play matches generic boss cue", () => {
    assert.equal(firstCue(scene({ mode: "play", boss: "dragon", combat: 1 })), "boss");
  });

  it("high combat outdoors no boss matches combat cue", () => {
    assert.equal(firstCue(scene({ mode: "play", boss: null, combat: 0.8, indoor: false })), "combat");
  });

  it("low combat outdoors no boss matches world cue", () => {
    assert.equal(firstCue(scene({ mode: "play", boss: null, combat: 0, indoor: false })), "world");
  });

  it("indoor play with no boss and no combat matches no cue", () => {
    // world cue requires indoor: false, so indoor play with no combat has no match
    assert.equal(firstCue(scene({ mode: "play", boss: null, combat: 0, indoor: true })), null);
  });

  it("high combat indoors no boss matches combat cue (combat has no indoor constraint)", () => {
    assert.equal(firstCue(scene({ mode: "play", boss: null, combat: 0.7, indoor: true })), "combat");
  });

  it("defeat takes priority even with a boss still active", () => {
    assert.equal(firstCue(scene({ mode: "dead", boss: "grave_king" })), "defeat");
    assert.equal(firstCue(scene({ mode: "dead", boss: "other" })), "defeat");
  });
});
