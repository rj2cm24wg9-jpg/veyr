import test from "node:test";
import assert from "node:assert/strict";
import { Director, type Deck } from "./director.ts";
import { CUES, TRACKS, WORLD_MODES, validateManifest, type CueDef, type Scene, type TrackDef } from "./manifest.ts";

/** A deck that writes down its orders and keeps time like a player would. */
class Tape implements Deck {
  log: string[] = [];
  playing = new Set<string>();
  pos: Record<string, number> = {};
  play(id: string, from: number, fade: number) {
    this.log.push(`play ${id} @${Math.round(from)} fade ${fade}`);
    this.playing.add(id);
    this.pos[id] = from;
  }
  park(id: string, fade: number) {
    this.log.push(`park ${id}`);
    this.playing.delete(id);
  }
  position(id: string) {
    return this.pos[id] ?? 0;
  }
  plays(id?: string) {
    return this.log.filter((l) => l.startsWith("play" + (id ? " " + id : ""))).length;
  }
}

// region "" is out of doors where no region cue claims it, so the broad "world" cue plays; the
// region, zone and boss cues are tested on their own further down.
const scene = (o: Partial<Scene> = {}): Scene => ({ mode: "play", zone: "over", region: "", indoor: false, boss: null, combat: 0, ...o });
const TITLE = scene({ mode: "title" });

function rig(opts = {}) {
  const tape = new Tape();
  const d = new Director(tape, opts);
  let now = 0;
  /** run `sec` seconds of frames in one scene */
  const run = (s: Scene, sec: number, enabled = true) => {
    let st = d.update(s, now, enabled);
    for (let t = 0; t < sec; t += 0.1) {
      now += 0.1;
      for (const id of tape.playing) tape.pos[id] += 0.1;
      st = d.update(s, now, enabled);
    }
    return st;
  };
  const end = (id: string) => {
    tape.playing.delete(id);
    d.ended(id);
  };
  return { tape, d, run, end };
}

test("the shipped manifest is sound, and every delivery file exists", async () => {
  assert.deepEqual(validateManifest(), []);
  const { existsSync, readFileSync } = await import("node:fs");
  // A track's source is either a source file kept in the repo, or a URL
  // recorded in the CC0 licence lock file (tools/audio02/cc0-music.lock.json).
  const lock = JSON.parse(readFileSync(new URL("../../../tools/audio02/cc0-music.lock.json", import.meta.url), "utf8")) as Record<string, { page: string }>;
  const lockedPages = new Set(Object.values(lock).map((e) => e.page));
  for (const t of Object.values(TRACKS)) {
    for (const f of t.files) assert.ok(existsSync(new URL("../../public" + f.src, import.meta.url)), f.src);
    if (t.source.startsWith("http://") || t.source.startsWith("https://")) {
      assert.ok(lockedPages.has(t.source.split(" ")[0]), t.source);
    } else {
      assert.ok(existsSync(new URL("../../../" + t.source, import.meta.url)), t.source);
    }
  }
});

test("validateManifest names what is wrong", () => {
  const bad: Record<string, TrackDef> = { a: { title: "A", files: [], source: "", durationSec: 0, gain: 2, outroFadeSec: -1 } };
  const cues = [{ id: "x", when: {}, playlist: ["nope"], gapSec: -1 }, { id: "x", when: {}, playlist: [], gapSec: 0 }];
  assert.equal(validateManifest(bad, cues).length, 8);
});

test("nothing plays before a user gesture", () => {
  const { tape, d, run } = rig();
  assert.deepEqual(run(TITLE, 5), { cue: null, track: null, synth: true });
  assert.equal(tape.plays(), 0);
  d.unlock();
  assert.equal(run(TITLE, 0.2).track, "veyrmarch_chronicle");
  assert.deepEqual(tape.log, ["play veyrmarch_chronicle @0 fade 0"]);
});

test("the menu piece carries into the world without restarting", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(TITLE, 20);
  const st = run(scene(), 30);
  assert.deepEqual(st, { cue: "world", track: "veyrmarch_chronicle", synth: false });
  assert.equal(tape.plays(), 1);
});

test("menus over play, death, respawn and light fighting never restart the music", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  assert.equal(tape.log.length, 1);
  for (const s of [scene({ combat: 0.4 }), scene({ indoor: false }), scene({ combat: 0.2 })]) run(s, 5);
  for (const mode of WORLD_MODES) run(scene({ mode }), 3);
  assert.deepEqual(tape.log, ["play the_forgotten_kingdom @0 fade 0"]);
});

test("a finished piece is followed by a pause, then the next in the list, round and round", () => {
  const { tape, run, end, d } = rig();
  d.unlock();
  run(scene(), 100);
  end("the_forgotten_kingdom");
  assert.deepEqual(run(scene(), 19), { cue: "world", track: null, synth: false });
  assert.equal(tape.plays(), 1);
  assert.equal(run(scene(), 2).track, "veyrmarch_chronicle");
  end("veyrmarch_chronicle");
  assert.equal(run(scene(), 21).track, "the_forgotten_kingdom");
  assert.equal(tape.plays(), 3);
});

test("a one-piece list repeats after its pause, and only once", () => {
  const { tape, run, end, d } = rig();
  d.unlock();
  run(TITLE, 50);
  end("veyrmarch_chronicle");
  assert.equal(run(TITLE, 5).track, null);
  assert.equal(run(TITLE, 30).track, "veyrmarch_chronicle");
  assert.equal(tape.plays("veyrmarch_chronicle"), 2);
});

test("returning to the title crossfades to the menu piece; going back in keeps it", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 30);
  run(TITLE, 5);
  assert.deepEqual(tape.log.slice(1), ["park the_forgotten_kingdom", "play veyrmarch_chronicle @0 fade 2"]);
  assert.equal(tape.playing.size, 1);
  run(scene(), 5);
  assert.equal(tape.log.length, 3);
});

test("a boss hands over to the recorded boss piece at once, a dungeon to the synthesised theme, and the piece resumes after", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 40);
  // every boss gets a recorded piece, not the synth; Cookie has a piece of their own.
  assert.deepEqual(d.update(scene({ boss: "cookie" }), 40.2, true), { cue: "boss_cookie", track: "el_boss_cookie", synth: false });
  assert.equal(tape.playing.size, 1);
  run(scene({ boss: "cookie" }), 60);
  // the boss piece holds for the 1.5s settle after the fight ends, then the world piece resumes where it parked
  assert.equal(run(scene(), 2).track, "the_forgotten_kingdom");
  assert.match(tape.log.at(-1)!, /^play the_forgotten_kingdom @4\d fade 2$/);
  run(scene({ zone: "castle", indoor: true }), 5);
  assert.equal(tape.log.at(-1), "park the_forgotten_kingdom");
});

test("a brush with another scene shorter than the settle time changes nothing", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 10);
  run(scene({ zone: "castle", indoor: true }), 1);
  run(scene(), 5);
  assert.equal(tape.log.length, 1);
});

test("a parked piece left too long is not resumed; the list moves on", () => {
  const { tape, run, d } = rig({ resumeWithinSec: 60 });
  d.unlock();
  run(scene(), 30);
  run(scene({ zone: "castle", indoor: true }), 90);
  assert.equal(run(scene(), 1).track, "veyrmarch_chronicle");
  assert.equal(tape.log.at(-1), "play veyrmarch_chronicle @0 fade 0");
});

test("muting parks the piece and unmuting takes it up where it was", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 25);
  assert.deepEqual(run(scene(), 10, false), { cue: null, track: null, synth: true });
  assert.equal(tape.playing.size, 0);
  run(scene(), 1);
  assert.match(tape.log.at(-1)!, /^play the_forgotten_kingdom @25 fade 2$/);
  assert.equal(tape.plays(), 2);
});

test("a refused play waits for the next gesture; a failed file is skipped and then left to the synth", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 1);
  tape.playing.clear();
  d.blocked("the_forgotten_kingdom");
  assert.equal(run(scene(), 10).track, null);
  d.unlock();
  assert.equal(run(scene(), 1).track, "the_forgotten_kingdom");
  tape.playing.clear();
  d.fail("the_forgotten_kingdom");
  assert.equal(run(scene(), 1).track, "veyrmarch_chronicle");
  tape.playing.clear();
  d.fail("veyrmarch_chronicle");
  assert.deepEqual(run(scene(), 5), { cue: null, track: null, synth: true });
  assert.equal(tape.playing.size, 0);
});

test("new music is a data change: a boss cue and a region cue placed above the broad ones win", () => {
  const tracks: Record<string, TrackDef> = { ...TRACKS, king: { ...TRACKS.veyrmarch_chronicle, title: "King" }, fen: { ...TRACKS.veyrmarch_chronicle, title: "Fen" } };
  const cues = [
    { id: "boss_king", when: { boss: ["grave_king"] }, playlist: ["king"], gapSec: 0 },
    { id: "fight", when: { modes: ["play"], combatMin: 0.5, boss: false }, playlist: ["king"], gapSec: 0 },
    { id: "fen", when: { regions: ["hearthfen"], modes: WORLD_MODES }, playlist: ["fen"], gapSec: 10 },
    ...CUES,
  ];
  const { tape, run, d } = rig({ tracks, cues });
  d.unlock();
  assert.equal(run(scene({ region: "hearthfen" }), 3).track, "fen");
  assert.equal(run(scene(), 3).track, "the_forgotten_kingdom");
  assert.equal(run(scene({ combat: 1 }), 3).cue, "fight");
  assert.equal(d.update(scene({ zone: "citadel", indoor: true, boss: "grave_king" }), 100, true).cue, "boss_king");
  assert.ok(tape.playing.size === 1 && tape.playing.has("king"));
});

test("a piece resumed after its fade-out goes on from where the deck stopped, not from where the fade began", () => {
  const tape = new Tape();
  const d = new Director(tape, { settleSec: 0 });
  d.unlock();
  d.update(scene(), 0, true);
  tape.pos.the_forgotten_kingdom = 40;
  d.update(scene({ indoor: true }), 40, true);
  tape.pos.the_forgotten_kingdom = 42; // it played on through the fade
  d.update(scene(), 60, true);
  assert.equal(tape.log.at(-1), "play the_forgotten_kingdom @42 fade 2");
});

const WAR = "war_of_the_veyrmarch";
const KING = "the_grave_kings_awakening";

test("fighting brings in War of the Veyrmarch once, crossfaded, and more foes do not restart it", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  // under the settle time nothing changes
  assert.equal(run(scene({ combat: 0.5 }), 1).track, "the_forgotten_kingdom");
  assert.deepEqual(run(scene({ combat: 0.5 }), 2), { cue: "combat", track: WAR, synth: false });
  assert.equal(tape.log.at(-1), `play ${WAR} @0 fade 2`);
  for (const c of [1, 0.5, 1, 0.5, 1]) run(scene({ combat: c }), 4);
  for (const mode of ["bag", "dead", "play"]) run(scene({ mode, combat: 1 }), 3);
  assert.equal(tape.plays(WAR), 1);
  assert.ok(tape.playing.size === 1 && tape.playing.has(WAR));
});

test("a lull shorter than the hold keeps the battle music; a longer one returns the world piece where it left off", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  run(scene({ combat: 1 }), 10);
  assert.equal(run(scene({ combat: 0 }), 6).track, WAR);
  assert.equal(run(scene({ combat: 1 }), 5).track, WAR);
  assert.equal(tape.plays(WAR), 1);
  const st = run(scene({ combat: 0 }), 12);
  assert.deepEqual(st, { cue: "world", track: "the_forgotten_kingdom", synth: false });
  assert.match(tape.log.at(-1)!, /^play the_forgotten_kingdom @1\d(\.\d+)? fade 2$/);
  assert.ok(tape.playing.size === 1);
  // a second fight soon after takes the battle piece up again from where it stopped
  run(scene({ combat: 1 }), 5);
  assert.match(tape.log.at(-1)!, new RegExp(`^play ${WAR} @[1-9]`));
});

test("battle music is heard indoors too, and gives the scene back to the synthesised theme there", () => {
  const { d, run } = rig();
  d.unlock();
  run(scene({ indoor: true, zone: "castle" }), 5);
  assert.equal(run(scene({ indoor: true, zone: "castle", combat: 1 }), 3).track, WAR);
  assert.deepEqual(run(scene({ indoor: true, zone: "castle" }), 12), { cue: null, track: null, synth: true });
});

test("a brush with a foe under a synthesised theme does not start the battle piece", () => {
  const { d, run } = rig();
  d.unlock();
  run(scene({ indoor: true, zone: "castle" }), 5);
  assert.deepEqual(run(scene({ indoor: true, zone: "castle", combat: 1 }), 1), { cue: null, track: null, synth: true });
  assert.deepEqual(run(scene({ indoor: true, zone: "castle" }), 12), { cue: null, track: null, synth: true });
  assert.equal(d.starts[WAR] ?? 0, 0);
});

test("the Grave King's piece is his alone: at once on his introduction, held through phases and death, gone when he falls", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  const fight = (o: Partial<Scene> = {}) => scene({ zone: "citadel", indoor: true, boss: "grave_king", combat: 0.2, ...o });
  assert.equal(run(fight(), 0.2).track, KING);
  for (const c of [0.5, 0.9, 1]) run(fight({ combat: c }), 20);
  run(fight({ mode: "dead" }), 5);
  run(fight(), 5);
  assert.equal(tape.plays(KING), 1);
  assert.ok(tape.playing.size === 1 && tape.playing.has(KING));
  // he falls: no boss, no fighting; the citadel's own piece takes over
  assert.deepEqual(run(scene({ zone: "citadel", indoor: true }), 3), { cue: "citadel", track: "el_dead_citadel", synth: false });
  assert.ok(tape.playing.size === 1 && tape.playing.has("el_dead_citadel"));
  const own: Record<string, string> = { cookie: "el_boss_cookie", boe: "el_boss_boe", finlay: "el_boss_finlay" };
  for (const boss of ["cookie", "boe", "finlay"]) {
    const st = run(scene({ zone: "castle", indoor: true, boss, combat: 1 }), 30);
    // each boss has their own recorded piece; the Grave King's piece stays his alone.
    assert.deepEqual(st, { cue: "boss_" + boss, track: own[boss], synth: false }, boss);
  }
  assert.equal(tape.plays(KING), 1);
  assert.equal(tape.plays(WAR), 0);
});

test("the Grave King's piece comes round again without a gap; muting silences it and unmuting resumes it", () => {
  const { tape, d, run, end } = rig();
  d.unlock();
  const fight = scene({ zone: "citadel", indoor: true, boss: "grave_king" });
  run(fight, 30);
  run(fight, 3, false);
  assert.equal(tape.playing.size, 0);
  run(fight, 1);
  assert.match(tape.log.at(-1)!, new RegExp(`^play ${KING} @3\\d`));
  end(KING);
  assert.equal(run(fight, 0.3).track, KING);
  assert.equal(tape.log.at(-1), `play ${KING} @0 fade 0`);
});

test("every region and zone with its own piece plays it, and crossing between them crossfades", () => {
  const { tape, d, run } = rig();
  d.unlock();
  const where: [Partial<Scene>, string, string][] = [
    [{ region: "hearthfen" }, "hearthfen", "el_hearthfen_hearth"],
    [{ region: "forest" }, "forest", "el_giant_forest"],
    [{ region: "castle" }, "cookies_hill", "el_cookies_hill"],
    [{ region: "bridge" }, "kingsbridge", "el_kingsbridge_road"],
    [{ region: "gate" }, "kingsbridge", "el_kingsbridge_road"],
    [{ zone: "castle", indoor: true, region: "dungeon" }, "cookies_castle", "el_cookies_castle_depths"],
    [{ zone: "castle", indoor: true, region: "nursery" }, "cookies_hill", "el_cookies_hill"],
    [{ zone: "kingdom", region: "kingdom" }, "kingdom", "el_harrenvale_kingdom"],
    [{ zone: "hunt", region: "hunt" }, "hunt", "el_blackwood_hunt"],
    [{ zone: "kennel", indoor: true, region: "kennel" }, "kennel", "el_royal_kennels"],
    [{ zone: "mire", region: "mire" }, "mire", "el_dark_mire"],
    [{ zone: "keep", indoor: true, region: "keep" }, "keep", "el_black_keep"],
    [{ zone: "waste", region: "waste" }, "waste", "el_undead_wasteland"],
    [{ zone: "citadel", indoor: true, region: "citadel" }, "citadel", "el_dead_citadel"],
    [{ zone: "mine", indoor: true, region: "galleries" }, "mine", "el_lanternvein_mine"],
  ];
  for (const [o, cue, track] of where) assert.deepEqual(run(scene(o), 3), { cue, track, synth: false }, cue);
  // bridge to gate is the same cue: the road piece is not restarted
  assert.equal(tape.plays("el_kingsbridge_road"), 1);
  assert.match(tape.log.find((l) => l.startsWith("play el_giant_forest"))!, /fade 2$/);
});

test("a boss without a piece of their own falls back to the shared boss piece; fighting in a biome is still battle music", () => {
  const { d, run } = rig();
  d.unlock();
  assert.equal(run(scene({ zone: "keep", indoor: true, boss: "bram", combat: 1 }), 3).track, "cc0_sinister_boss_appears");
  assert.equal(run(scene({ region: "forest", combat: 1 }), 3).cue, "combat");
});
