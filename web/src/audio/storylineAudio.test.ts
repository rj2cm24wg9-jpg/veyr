import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CUES, TRACKS, cueMatches, type Scene } from "./manifest.ts";
import { STORYLINE_ACTS, STORYLINE_STINGERS, storylineAct, storylineChapterEvent } from "./storylineAudio.ts";

test("only existing main-road quest milestones activate story audio", () => {
  assert.equal(storylineAct({ q_bell: {}, stevie: {}, boss_stevie: {} }), undefined);
  assert.equal(storylineAct({ q_cookie: {} }), 1);
  assert.equal(storylineAct({ q_cookie: {}, q_collar: {} }), 2);
  assert.equal(storylineAct({ q_cookie: {}, q_causeway: {} }), 3);
  assert.equal(storylineAct({ q_keep: {} }), 3);
  assert.equal(storylineAct({ q_keep: {}, q_wasteland: {} }), 4);
  for (const [quest, chapter] of [["q_cookie", 1], ["q_collar", 5], ["q_keep", 11]] as const) {
    assert.deepEqual(storylineChapterEvent(quest, "start"), { type: "start", chapter });
    assert.deepEqual(storylineChapterEvent(quest, "complete"), { type: "complete", chapter });
  }
  assert.equal(storylineChapterEvent("q_wasteland", "start"), undefined);
  assert.deepEqual(storylineChapterEvent("q_wasteland", "complete"), { type: "complete", chapter: 14 });
  assert.equal(storylineChapterEvent("stevie", "complete"), undefined);
});

test("all five act cues yield to combat and bosses and do not replace indoor or menu music", () => {
  const scene: Scene = { mode: "play", zone: "over", region: "", indoor: false, boss: null, combat: 0 };
  const cue = (over: Partial<Scene>) => CUES.find((c) => cueMatches(c.when, { ...scene, ...over }))?.id;
  assert.equal(cue({}), "world");
  for (const act of STORYLINE_ACTS) {
    assert.equal(cue({ storylineAct: act }), `story_act_${act}`);
    assert.equal(cue({ storylineAct: act, combat: 1 }), "combat");
    assert.equal(cue({ storylineAct: act, boss: "grave_king" }), "grave_king");
    assert.equal(cue({ storylineAct: act, indoor: true }), undefined);
    assert.equal(cue({ storylineAct: act, night: true }), "night");
    assert.equal(cue({ storylineAct: act, building: true }), "homestead");
    assert.equal(cue({ storylineAct: act, zone: "kennel", indoor: true }), "cave");
    assert.equal(cue({ storylineAct: act, mode: "title" }), "menu");
  }
});

test("storyline track and stinger deliveries match the provenance lock", () => {
  const lock = JSON.parse(readFileSync(new URL("../../../tools/audio02/storyline-audio.lock.json", import.meta.url), "utf8"));
  const register = readFileSync(new URL("../../../Docs/art/ASSET_REGISTER.csv", import.meta.url), "utf8");
  const paths = [
    ...STORYLINE_ACTS.flatMap((act) => TRACKS[`story_act_${act}`].files.map(({ src }) => src)),
    ...Object.values(STORYLINE_STINGERS).flatMap(({ id }) => ["opus", "m4a"].map((ext) => `/audio/sfx/${id}_1.${ext}`)),
  ];
  assert.equal(Object.keys(lock.deliveries).length, paths.length);
  for (const src of paths) {
    const path = src.slice(1);
    const entry = lock.deliveries[path];
    const bytes = readFileSync(new URL("../../public" + src, import.meta.url));
    assert.equal(bytes.length, entry.bytes, path);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256, path);
    const source = lock.sources[entry.source];
    assert.ok(register.includes(`${path},${source.page},${source.licence},`), path);
  }
});
