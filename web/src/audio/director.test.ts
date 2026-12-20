import test from "node:test";
import assert from "node:assert/strict";
import { Director, type Deck, type DirectorOpts } from "./director.ts";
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

const scene = (o: Partial<Scene> = {}): Scene => ({ mode: "play", zone: "over", region: "hearthfen", indoor: false, boss: null, combat: 0, ...o });
const TITLE = scene({ mode: "title" });
const WORLD = "exploration_day";
const NIGHT = "night_calm";
const BOSS = "boss_start";
const WAR = "combat_start";
const KING = "boss_grave_king";
const menuCue = { id: "menu", when: { modes: ["title"] }, playlist: [NIGHT], gapSec: 6 };
const worldCue = { id: "world", when: { modes: WORLD_MODES, indoor: false }, playlist: [WORLD, NIGHT], gapSec: 20 };

function rig(opts: DirectorOpts = {}) {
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
  // recorded in a soundtrack licence lock.
  const lock = JSON.parse(readFileSync(new URL("../../../tools/audio02/cc0-music.lock.json", import.meta.url), "utf8")) as Record<string, { page: string }>;
  const storyLock = JSON.parse(readFileSync(new URL("../../../tools/audio02/storyline-audio.lock.json", import.meta.url), "utf8")) as { sources: Record<string, { page: string }> };
  const lockedPages = new Set([...Object.values(lock), ...Object.values(storyLock.sources)].map((e) => e.page));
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
  assert.deepEqual(run(TITLE, 0.2), { cue: "menu", track: "main_menu", synth: false });
  assert.equal(run(scene(), 2).track, WORLD);
  assert.deepEqual(tape.log, ["play main_menu @0 fade 0", "park main_menu", `play ${WORLD} @0 fade 2`]);
});

test("character selection and creation keep the recorded title cue", () => {
  const { tape, d, run } = rig();
  d.unlock();
  for (const mode of ["title", "select", "create", "title"]) {
    assert.deepEqual(run(scene({ mode }), 2), { cue: "menu", track: "main_menu", synth: false });
  }
  assert.equal(tape.plays("main_menu"), 1);
});
test("the menu piece carries into the world without restarting", () => {
  const { tape, d, run } = rig({ cues: [menuCue, worldCue] });
  d.unlock();
  run(TITLE, 20);
  const st = run(scene(), 30);
  assert.deepEqual(st, { cue: "world", track: NIGHT, synth: false });
  assert.equal(tape.plays(), 1);
});

test("ordinary zone, region and menu changes never restart the world cue", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  assert.equal(tape.log.length, 1);
  for (const s of [scene({ region: "forest" }), scene({ zone: "kingdom", region: "harrenvale" }), scene({ zone: "mire", region: "" }), scene({ combat: 0.4 })]) run(s, 5);
  for (const mode of WORLD_MODES.filter((m) => m !== "dead" && m !== "reward")) run(scene({ mode }), 3);
  assert.deepEqual(tape.log, [`play ${WORLD} @0 fade 0`]);
});

test("a finished piece is followed by a pause, then the next in the list, round and round", () => {
  const { tape, run, end, d } = rig({ cues: [worldCue] });
  d.unlock();
  run(scene(), 100);
  end(WORLD);
  assert.deepEqual(run(scene(), 19), { cue: "world", track: null, synth: false });
  assert.equal(tape.plays(), 1);
  assert.equal(run(scene(), 2).track, NIGHT);
  end(NIGHT);
  assert.equal(run(scene(), 21).track, WORLD);
  assert.equal(tape.plays(), 3);
});

test("a one-piece list repeats after its pause, and only once", () => {
  const { tape, run, end, d } = rig({ cues: [menuCue] });
  d.unlock();
  run(TITLE, 50);
  end(NIGHT);
  assert.equal(run(TITLE, 5).track, null);
  assert.equal(run(TITLE, 30).track, NIGHT);
  assert.equal(tape.plays(NIGHT), 2);
});

test("returning to the title crossfades to the menu piece; going back in keeps it", () => {
  const { tape, run, d } = rig({ cues: [menuCue, worldCue] });
  d.unlock();
  run(scene(), 30);
  run(TITLE, 5);
  assert.deepEqual(tape.log.slice(1), [`park ${WORLD}`, `play ${NIGHT} @0 fade 2`]);
  assert.equal(tape.playing.size, 1);
  run(scene(), 5);
  assert.equal(tape.log.length, 3);
});

test("a boss hands over to the recorded boss piece at once, a dungeon to the synthesised theme, and the piece resumes after", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 40);
  // AUDIO-02: every boss but the Grave King gets the recorded boss piece, not the synth.
  assert.deepEqual(d.update(scene({ boss: "cookie" }), 40.2, true), { cue: "boss", track: BOSS, synth: false });
  assert.equal(tape.playing.size, 1);
  run(scene({ boss: "cookie" }), 60);
  // the boss piece holds for the 1.5s settle after the fight ends, then the world piece resumes where it parked
  assert.equal(run(scene(), 2).track, WORLD);
  assert.match(tape.log.at(-1)!, /^play exploration_day @4\d fade 2$/);
  run(scene({ zone: "castle", indoor: true }), 5);
  assert.equal(tape.log.at(-1), `park ${WORLD}`);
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
  const { tape, run, d } = rig({ resumeWithinSec: 60, cues: [worldCue] });
  d.unlock();
  run(scene(), 30);
  run(scene({ zone: "castle", indoor: true }), 90);
  assert.equal(run(scene(), 1).track, NIGHT);
  assert.equal(tape.log.at(-1), `play ${NIGHT} @0 fade 0`);
});

test("muting parks the piece and unmuting takes it up where it was", () => {
  const { tape, run, d } = rig();
  d.unlock();
  run(scene(), 25);
  assert.deepEqual(run(scene(), 10, false), { cue: null, track: null, synth: true });
  assert.equal(tape.playing.size, 0);
  run(scene(), 1);
  assert.match(tape.log.at(-1)!, /^play exploration_day @25 fade 2$/);
  assert.equal(tape.plays(), 2);
});

test("a refused play waits for the next gesture; a failed file is skipped and then left to the synth", () => {
  const { tape, run, d } = rig({ cues: [worldCue] });
  d.unlock();
  run(scene(), 1);
  tape.playing.clear();
  d.blocked(WORLD);
  assert.equal(run(scene(), 10).track, null);
  d.unlock();
  assert.equal(run(scene(), 1).track, WORLD);
  tape.playing.clear();
  d.fail(WORLD);
  assert.equal(run(scene(), 1).track, NIGHT);
  tape.playing.clear();
  d.fail(NIGHT);
  assert.deepEqual(run(scene(), 5), { cue: null, track: null, synth: true });
  assert.equal(tape.playing.size, 0);
});

test("new music is a data change: a boss cue and a region cue placed above the broad ones win", () => {
  const tracks: Record<string, TrackDef> = { ...TRACKS, king: { ...TRACKS.exploration_day, title: "King" }, fen: { ...TRACKS.exploration_day, title: "Fen" } };
  const cues = [
    { id: "boss_king", when: { boss: ["grave_king"] }, playlist: ["king"], gapSec: 0 },
    { id: "fight", when: { modes: ["play"], combatMin: 0.5, boss: false }, playlist: ["king"], gapSec: 0 },
    { id: "fen", when: { regions: ["hearthfen"], modes: WORLD_MODES }, playlist: ["fen"], gapSec: 10 },
    ...CUES,
  ];
  const { tape, run, d } = rig({ tracks, cues });
  d.unlock();
  assert.equal(run(scene(), 3).track, "fen");
  assert.equal(run(scene({ region: "forest" }), 3).track, WORLD);
  assert.equal(run(scene({ region: "forest", combat: 1 }), 3).cue, "fight");
  assert.equal(d.update(scene({ zone: "citadel", indoor: true, boss: "grave_king" }), 100, true).cue, "boss_king");
  assert.ok(tape.playing.size === 1 && tape.playing.has("king"));
});

test("a piece resumed after its fade-out goes on from where the deck stopped, not from where the fade began", () => {
  const tape = new Tape();
  const d = new Director(tape, { settleSec: 0 });
  d.unlock();
  d.update(scene(), 0, true);
  tape.pos[WORLD] = 40;
  d.update(scene({ indoor: true }), 40, true);
  tape.pos[WORLD] = 42; // it played on through the fade
  d.update(scene(), 60, true);
  assert.equal(tape.log.at(-1), `play ${WORLD} @42 fade 2`);
});

test("fighting brings in the battle loop once, crossfaded, and more foes do not restart it", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  // under the settle time nothing changes
  assert.equal(run(scene({ combat: 0.5 }), 1).track, WORLD);
  assert.deepEqual(run(scene({ combat: 0.5 }), 2), { cue: "combat", track: WAR, synth: false });
  assert.equal(tape.log.at(-1), `play ${WAR} @0 fade 2`);
  for (const c of [1, 0.5, 1, 0.5, 1]) run(scene({ combat: c }), 4);
  for (const mode of ["bag", "pause", "play"]) run(scene({ mode, combat: 1 }), 3);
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
  assert.deepEqual(st, { cue: "world", track: WORLD, synth: false });
  assert.match(tape.log.at(-1)!, /^play exploration_day @1\d(\.\d+)? fade 2$/);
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

test("the Grave King's piece is his alone: at once on introduction, held through phases and menus, gone when he falls", () => {
  const { tape, d, run } = rig();
  d.unlock();
  run(scene(), 10);
  const fight = (o: Partial<Scene> = {}) => scene({ zone: "citadel", indoor: true, boss: "grave_king", combat: 0.2, ...o });
  assert.equal(run(fight(), 0.2).track, KING);
  for (const c of [0.5, 0.9, 1]) run(fight({ combat: c }), 20);
  run(fight({ mode: "pause" }), 5);
  run(fight(), 5);
  assert.equal(tape.plays(KING), 1);
  assert.ok(tape.playing.size === 1 && tape.playing.has(KING));
  // he falls: no boss, no fighting
  assert.deepEqual(run(scene({ zone: "citadel", indoor: true }), 3), { cue: null, track: null, synth: true });
  assert.equal(tape.playing.size, 0);
  for (const boss of ["cookie", "boe", "finlay"]) {
    const st = run(scene({ zone: "castle", indoor: true, boss, combat: 1 }), 30);
    // AUDIO-02: the recorded boss piece, not the synthesised theme; the Grave King's piece stays his alone.
    assert.deepEqual(st, { cue: "boss", track: BOSS, synth: false }, boss);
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

test("Q04 moods follow the mine, build mode and calm and hostile nights", () => {
  const { run, d } = rig();
  d.unlock();
  assert.equal(run(scene({ zone: "mine", indoor: true }), 2).track, "cave_enter");
  assert.equal(run(scene({ night: true, building: true }), 2).track, "homestead_build");
  assert.equal(run(scene({ night: true }), 2).track, NIGHT);
  assert.equal(run(scene({ zone: "mire", night: true }), 2).track, "night_threat");
  assert.equal(run(scene({ zone: "mire", night: true, combat: 1 }), 2).track, WAR);
});

test("victory and defeat override a boss immediately and do not repeat in the same scene", () => {
  const { tape, run, end, d } = rig();
  d.unlock();
  const fight = scene({ boss: "cookie", combat: 1 });
  assert.equal(run(fight, 10).track, BOSS);
  const dead = { ...fight, mode: "dead" };
  assert.equal(run(dead, 0).track, "defeat_death");
  assert.deepEqual(tape.log.slice(-2), [`park ${BOSS}`, "play defeat_death @0 fade 0.15"]);
  end("defeat_death");
  assert.deepEqual(run(dead, 30), { cue: "defeat", track: null, synth: false });
  run(dead, 2, false);
  assert.equal(run(dead, 2).track, null);
  assert.equal(tape.plays("defeat_death"), 1);
  const win = { ...fight, mode: "reward" };
  assert.equal(run(win, 0).track, "victory_stinger");
  end("victory_stinger");
  assert.equal(run({ ...win, mode: "end" }, 10).track, null);
  assert.equal(run(fight, 0).track, BOSS);
  assert.equal(run(win, 0).track, "victory_stinger");
  assert.equal(tape.plays("victory_stinger"), 2);
});

test("boss reward effects take precedence over the soundtrack victory fanfare", () => {
  const { tape, run, d } = rig();
  d.unlock();
  const reward = scene({ mode: "reward", bossRewardSfx: true });
  assert.notEqual(run(reward, 0).track, "victory_stinger");
  assert.equal(tape.plays("victory_stinger"), 0);
});

test("Q04 catalogue has a credited and licensed entry with both encodings for each new recording", async () => {
  const { readFileSync } = await import("node:fs");
  const lock = JSON.parse(readFileSync(new URL("../../../tools/audio02/cc0-music.lock.json", import.meta.url), "utf8"));
  const credits = readFileSync(new URL("../../../AUDIO_ASSET_CREDITS.md", import.meta.url), "utf8");
  const entries = Object.entries<TrackDef>(TRACKS).filter(([, t]) => t.files[0].src.includes("/q04-"));
  assert.deepEqual(entries.map(([id]) => id).sort(), [
    "boss_grave_king", "boss_start", "cave_enter", "combat_start", "defeat_death", "exploration_day",
    "homestead_build", "main_menu", "night_calm", "night_threat", "victory_stinger",
  ]);
  for (const [id, track] of entries) {
    const entry = lock[id];
    assert.ok(entry && ["CC0", "CC-BY 4.0"].includes(entry.licenceText) && entry.author && entry.licenceCheckedOn, id);
    assert.equal(entry.page, track.source, id);
    assert.deepEqual(track.files.map(({ src }) => src.split(".").at(-1)).sort(), ["m4a", "opus"], id);
    assert.ok(CUES.some((cue) => cue.playlist.some((key) => key === id)), id);
    assert.ok(credits.split("\n").some((line) => line.includes(track.files[0].src.slice(1, -5)) && line.includes(entry.licenceText) && line.includes(entry.author)), id);
    assert.equal(track.loop ?? false, entry.loop, id);
  }
});

test("the title recording matches both locked delivery hashes", async () => {
  const { createHash } = await import("node:crypto");
  const { readFileSync } = await import("node:fs");
  const lock = JSON.parse(readFileSync(new URL("../../../tools/audio02/cc0-music.lock.json", import.meta.url), "utf8")).main_menu;
  for (const { src } of TRACKS.main_menu.files) {
    const bytes = readFileSync(new URL("../../public" + src, import.meta.url));
    const encoding = lock.encodings[src.split(".").at(-1)!];
    assert.equal(bytes.length, encoding.bytes, src);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), encoding.sha256, src);
  }
});
