import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ELITE_KINDS, eliteCue } from "./eliteAudio.ts";
import { SFX, LOOPS, sfxFiles, loopFile, level, pickTake, storylineFile, type SfxId } from "./samples.ts";
import { CREATURE_SFX, creatureCue } from "./creatureAudio.ts";
import { INTERACTION_SFX, PORTAL_BED, interactionCue } from "./interactionAudio.ts";
import { WEAPON_COMBAT_SFX, weaponCue, type WeaponCombatSfx, type WeaponHitEvent } from "./weaponCombatAudio.ts";
import { advanceHooves, RESTING_HOOVES, STEED_WATER_SFX, steedCue, waterCue, type SteedMotion } from "./steedWaterAudio.ts";
import { enteredZone, PORTAL_QUEST_SFX, QUEST_STINGERS, REALM_CUES, questStingerKey } from "./portalQuestAudio.ts";
import { playableLoopFile, playableSfxFiles, withheldAudioFiles } from "./delivery.ts";
import { STORYLINE_STINGERS } from "./storylineAudio.ts";

const pub = join(dirname(fileURLToPath(import.meta.url)), "../../public");

test("every recorded effect and bed has both delivery files", () => {
  const want: string[] = [];
  for (const id of Object.keys(SFX) as SfxId[]) want.push(...sfxFiles(id));
  for (const { id } of Object.values(STORYLINE_STINGERS)) want.push(storylineFile(id));
  for (const id of LOOPS) want.push(loopFile(id));
  for (const base of want)
    for (const ext of ["opus", "m4a"]) {
      const f = join(pub, `${base}.${ext}`);
      assert.ok(existsSync(f) && statSync(f).size > 500, `${base}.${ext} missing or empty`);
    }
});

test("no stray files under audio/sfx or audio/amb", () => {
  const known = new Set<string>();
  for (const id of Object.keys(SFX) as SfxId[]) {
    const stems = sfxFiles(id);
    for (const stem of [...stems, ...playableSfxFiles(stems)]) known.add(stem.split("/").pop()!);
  }
  for (const id of LOOPS) {
    const stem = loopFile(id);
    known.add(stem.split("/").pop()!);
    known.add(playableLoopFile(stem).split("/").pop()!);
  }
  for (const { id } of Object.values(STORYLINE_STINGERS)) known.add(storylineFile(id).split("/").pop()!);
  for (const dir of ["audio/sfx", "audio/amb"])
    for (const f of readdirSync(join(pub, dir))) assert.ok(known.has(f.replace(/\.(opus|m4a)$/, "")), `${dir}/${f} is not declared in samples.ts`);
});

test("retired takes are registered originals and their playable replacements are credited CC0", () => {
  const root = join(pub, "../..");
  const register = readFileSync(join(root, "Docs/art/ASSET_REGISTER.csv"), "utf8").split("\n");
  const credits = readFileSync(join(root, "AUDIO_ASSET_CREDITS.md"), "utf8");
  const lock = JSON.parse(readFileSync(join(root, "tools/audio02/elevenlabs-replacement.lock.json"), "utf8"));
  const rows = new Map(register.map((row) => [row.slice(0, row.indexOf(",")), row]));
  const excluded = new Set(withheldAudioFiles);
  assert.equal(excluded.size, 114);
  const active = new Set<string>();
  const credited = (stem: string) => {
    assert.ok(credits.includes(`\`${stem.slice(1)}\``), stem);
    for (const ext of ["opus", "m4a"]) {
      assert.match(rows.get(`${stem.slice(1)}.${ext}`) ?? "", /,CC0-1\.0,/, stem);
    }
  };
  const locked = (stem: string) => {
    credited(stem);
    for (const ext of ["opus", "m4a"]) {
      const data = readFileSync(join(pub, `${stem}.${ext}`));
      assert.equal(data.length, lock[stem.slice(1)].encodings[ext].bytes);
      assert.equal(createHash("sha256").update(data).digest("hex"), lock[stem.slice(1)].encodings[ext].sha256);
    }
  };
  for (const id of Object.keys(SFX) as SfxId[]) {
    const original = sfxFiles(id);
    const playable = playableSfxFiles(original);
    for (const stem of playable) active.add(stem);
    for (const stem of playable.filter((stem) => !original.includes(stem))) locked(stem);
    if (playable.every((stem, i) => stem === original[i]) && playable.length === original.length) continue;
    assert.ok(playable.length >= Math.min(3, original.length), `${id} must retain variation`);
    for (const stem of playable) credited(stem);
  }
  for (const id of LOOPS) {
    const original = loopFile(id);
    const replacement = playableLoopFile(original);
    active.add(replacement);
    if (replacement !== original) locked(replacement);
  }
  for (const path of excluded) {
    assert.match(rows.get(path.slice(1)) ?? "", /ElevenLabs/, path);
    assert.equal(active.has(path.replace(/\.(?:opus|m4a)$/, "")), false, path);
  }
  for (const [path, row] of rows) {
    if (/^audio\/(sfx|amb)\//.test(path) && /,ElevenLabs Terms of Service/.test(row)) {
      assert.ok(excluded.has(`/${path}`), `${path} is not excluded from delivery`);
    }
  }
});

test("level follows the loud part of a take, not its silence", () => {
  const make = (amp: number, pad: number) => {
    const n = 4800 + pad;
    const d = new Float32Array(n);
    for (let i = 0; i < 4800; i++) d[i] = amp * Math.sin(i * 0.3);
    return { numberOfChannels: 1, sampleRate: 48000, length: n, getChannelData: () => d };
  };
  // the same hit with a second of silence after it reads the same
  assert.ok(Math.abs(level(make(0.5, 0)) - level(make(0.5, 48000))) < 1e-3);
  // twice the amplitude reads twice as loud
  assert.ok(Math.abs(level(make(0.5, 0)) / level(make(0.25, 0)) - 2) < 1e-3);
});

test("pickTake never repeats the last take and reaches every other take evenly", () => {
  for (const n of [2, 3, 5]) {
    for (let last = 0; last < n; last++) {
      const seen = new Map<number, number>();
      for (let k = 0; k < 1000; k++) {
        const i = pickTake(n, last, k / 1000);
        assert.ok(i >= 0 && i < n, `take ${i} out of range for ${n}`);
        assert.notEqual(i, last, `take ${last} of ${n} repeated`);
        seen.set(i, (seen.get(i) ?? 0) + 1);
      }
      assert.equal(seen.size, n - 1, `not every other take of ${n} is reachable`);
      for (const c of seen.values()) assert.ok(Math.abs(c - 1000 / (n - 1)) <= 2, `uneven pick for ${n}: ${[...seen]}`);
    }
    // the first play may be any take, including the last index
    assert.equal(pickTake(n, undefined, 0.9999), n - 1);
  }
  assert.equal(pickTake(1, 0, 0.5), 0);
  // a run of plays with a real random source never repeats
  let last: number | undefined;
  for (let k = 0; k < 500; k++) {
    const i = pickTake(5, last, Math.random());
    assert.notEqual(i, last);
    last = i;
  }
});

test("frequent actions have at least three takes", () => {
  for (const id of ["step_grass", "step_dirt", "step_stone", "step_wood", "chop", "mine", "hit_l", "hit_h", "block", "ui"] as SfxId[]) {
    assert.ok(SFX[id] >= 3, `${id} has ${SFX[id]} takes`);
    assert.ok(playableSfxFiles(sfxFiles(id)).length >= 3, `${id} has fewer than three playable takes`);
  }
});

test("every recorded effect is played by a cue in engine/audio.ts", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const src = readFileSync(join(here, "../game/engine/audio.ts"), "utf8");
  // AUDIO-02 Batch 4: gather and spent pick their pool through gatherVoice() in the engine bridge
  const bridge = readFileSync(join(here, "audio02/engineBridge.ts"), "utf8");
  const elite = readFileSync(join(here, "eliteAudio.ts"), "utf8");
  const dedicated = new Set<SfxId>(ELITE_KINDS.flatMap((kind) => (["engage", "defeat"] as const)
    .map((type) => eliteCue({ elite: kind, type }))));
  const terrain = readFileSync(join(here, "terrain.ts"), "utf8");
  const creature = readFileSync(join(here, "creatureAudio.ts"), "utf8");
  const interactions = readFileSync(join(here, "interactionAudio.ts"), "utf8");
  const weapon = readFileSync(join(here, "weaponCombatAudio.ts"), "utf8");
  const motion = readFileSync(join(here, "steedWaterAudio.ts"), "utf8");
  for (const id of Object.keys(SFX) as SfxId[]) {
    const used = src.includes(`"${id}"`) || bridge.includes(`id: '${id}'`) || (id.startsWith("step_") && src.includes("`step_${surface}`"))
      || (id.startsWith("elite_") && src.includes("eliteCue(event)") && (dedicated.has(id) || elite.includes(`"${id}"`)))
      || (src.includes("terrainVoice(event)") && terrain.includes(`"${id}"`))
      || (Object.hasOwn(CREATURE_SFX, id) && src.includes("creatureCue(event)") && creature.includes(`id: "${id}"`))
      || (Object.hasOwn(INTERACTION_SFX, id) && src.includes("interactionCue(event)") && interactions.includes(`"${id}"`))
      || (Object.hasOwn(WEAPON_COMBAT_SFX, id) && src.includes("weaponCue(event)") && weapon.includes(`"${id}"`))
      || (Object.hasOwn(STEED_WATER_SFX, id) && src.includes("steedCue(event)") && src.includes("waterCue(event)") && motion.includes(`"${id}"`))
      || (src.includes("REALM_CUES[event.type]") && src.includes("QUEST_STINGERS[event.type]")
        && [...Object.values(REALM_CUES), ...Object.values(QUEST_STINGERS)].some((cue) => cue.id === id));
    assert.ok(used, `${id} is declared but no cue plays it`);
  }
});

test("weapon pools ship two different CC0 takes with exact paired delivery sizes", () => {
  const root = join(pub, "../..");
  const lock = JSON.parse(readFileSync(join(root, "tools/audio02/weapon-combat.lock.json"), "utf8"));
  const notes = readFileSync(join(root, "Docs/audio/WEAPON_COMBAT_AUDIO_NOTES.md"), "utf8");
  const ids = Object.keys(WEAPON_COMBAT_SFX) as WeaponCombatSfx[];
  const seen = new Set<string>();
  const stems = ids.flatMap((id) => sfxFiles(id).map((f) => f.slice(1)));
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const id of ids) {
    assert.equal(sfxFiles(id).length, 2);
    for (const base of sfxFiles(id)) {
      const row = lock[base.slice(1)];
      assert.equal(row.licence, "CC0-1.0");
      assert.match(row.drivePath, /^Veyrmarch Master Asset Library \/ 13 — Sound Effects and Ambience \/ .+ \/ .+/);
      assert.match(row.driveId, /^[\w-]{25,}$/);
      assert.match(row.publisher, /^https:\/\//);
      assert.match(row.sourceSha256, /^[a-f\d]{64}$/);
      assert.equal(seen.has(row.sourceSha256), false, `${id} reuses a source recording`);
      seen.add(row.sourceSha256);
      for (const value of [row.drivePath, row.driveId, row.publisher, row.author, row.licence]) assert.ok(notes.includes(value), value);
      for (const ext of ["opus", "m4a"]) {
        const delivered = readFileSync(join(pub, `${base.slice(1)}.${ext}`));
        assert.equal(delivered.length, row.encodings[ext].bytes);
        assert.equal(createHash("sha256").update(delivered).digest("hex"), row.encodings[ext].sha256);
      }
      assert.ok(Math.abs(row.encodings.opus.loudest50MsDbfs - row.encodings.m4a.loudest50MsDbfs) < 0.35, base);
    }
    for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
      assert.equal(pickTake(WEAPON_COMBAT_SFX[id], 0, r), 1);
      assert.equal(pickTake(WEAPON_COMBAT_SFX[id], 1, r), 0);
    }
  }
});

test("weapon family, material and attack type select the intended variations", () => {
  const expected = {
    sword: ["wc_sw_blade", "wc_hit_blade"], greatsword: ["wc_sw_weight", "wc_hit_blade"],
    axe: ["wc_sw_weight", "wc_hit_axe"], mace: ["wc_sw_weight", "wc_hit_blunt"],
    dagger: ["wc_sw_quick", "wc_hit_thrust"], spear: ["wc_sw_quick", "wc_hit_thrust"],
    staff: ["wc_sw_blade", "wc_hit_blunt"], fists: ["wc_sw_quick", "wc_hit_fist"],
    pick: ["wc_sw_weight", "wc_hit_thrust"],
  } as const;
  for (const weapon of Object.keys(expected) as (keyof typeof expected)[]) {
    assert.deepEqual([weaponCue({ weapon, type: "swing" }).id, weaponCue({ weapon, type: "hit" }).id], expected[weapon]);
  }
  const hit = { weapon: "sword", type: "hit" } satisfies WeaponHitEvent;
  assert.equal(weaponCue({ ...hit, surface: "bone" }).id, "wc_hit_bone");
  assert.equal(weaponCue({ ...hit, surface: "metal" }).id, "wc_hit_metal");
  assert.equal(weaponCue({ ...hit, surface: "wood" }).id, "wc_hit_wood");
  assert.equal(weaponCue({ weapon: "shield", type: "block" }).id, "wc_hit_wood");
  assert.ok(weaponCue({ ...hit, type: "crit" }).gain > weaponCue(hit).gain);
  assert.ok(weaponCue({ ...hit, heavy: true }).rate < weaponCue(hit).rate);
  assert.ok(weaponCue({ ...hit, weapon: "dagger" }).rate > weaponCue({ ...hit, weapon: "spear" }).rate);
});

test("steed and water catalogue ties each CC0 source to both exact delivery sizes", () => {
  const root = join(pub, "../..");
  const lock = JSON.parse(readFileSync(join(root, "tools/audio02/steed-water.lock.json"), "utf8"));
  const notes = readFileSync(join(root, "Docs/audio/STEED_WATER_AUDIO_NOTES.md"), "utf8");
  const stems = Object.keys(STEED_WATER_SFX).map((id) => `audio/sfx/${id}_1`);
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const stem of stems) {
    const row = lock[stem];
    assert.match(row.drivePath, /^Veyrmarch Master Asset Library \/ 13 — Sound Effects and Ambience \/ .+ \/ .+/);
    assert.match(row.driveId, /^[\w-]{25,}$/);
    assert.match(row.publisher, /^https:\/\//);
    assert.match(row.sourceSha256, /^[a-f\d]{64}$/);
    assert.equal(row.licence, "CC0-1.0");
    for (const value of [row.drivePath, row.driveId, row.publisher, row.author, row.licence]) assert.ok(notes.includes(value), value);
    for (const ext of ["opus", "m4a"])
      assert.equal(statSync(join(pub, `${stem}.${ext}`)).size, row.encodings[ext].bytes);
    assert.ok(Math.abs(row.encodings.opus.loudest50MsDbfs - row.encodings.m4a.loudest50MsDbfs) < 0.2, stem);
  }
});

test("hoof contacts follow distance, preserve progress across gaits, and reset at rest", () => {
  const motion: SteedMotion = { type: "gait", gait: "trot", surface: "dirt", speed: 6, dt: 0.01 };
  const contacts = (o: SteedMotion) => {
    let state = RESTING_HOOVES;
    const hits = [];
    for (let i = 0; i < 200; i++) {
      const next = advanceHooves(state, o);
      state = next.state;
      if (next.hit) hits.push(i);
    }
    return hits;
  };
  assert.ok(contacts(motion).length > contacts({ ...motion, speed: 3 }).length);
  assert.equal(contacts({ ...motion, speed: 0 }).length, 0);
  const [a, b, c, d] = contacts({ ...motion, gait: "gallop", speed: 10.8 });
  assert.ok(c - b > b - a && c - b > d - c, "gallop has a longer final gap");
  const partial = advanceHooves(RESTING_HOOVES, { ...motion, dt: 0.10 }).state;
  const transition = advanceHooves(partial, { ...motion, gait: "walk", dt: 0.01 });
  assert.ok(transition.state.fraction > partial.fraction);
  assert.deepEqual(advanceHooves(transition.state, { ...motion, speed: 0 }).state, RESTING_HOOVES);
});

test("surface families and water intensity choose distinct cues", () => {
  const motion: SteedMotion = { type: "gait", gait: "walk", surface: "grass", speed: 2, dt: 0.016 };
  assert.equal(steedCue(motion).id, "sw_hoof_soft");
  assert.equal(steedCue({ ...motion, surface: "stone" }).id, "sw_hoof_hard");
  assert.notEqual(steedCue({ ...motion, surface: "stone" }).rate, steedCue({ ...motion, surface: "wood" }).rate);
  assert.equal(waterCue({ type: "wade", intensity: -1 }).gain, 0);
  assert.equal(waterCue({ type: "wade", intensity: 0.5 }).gain, waterCue({ type: "wade" }).gain / 2);
  assert.notEqual(waterCue({ type: "wade" }).id, waterCue({ type: "stroke" }).id);
});

test("realm and quest cues each ship exact paired CC0 encodings with credits", () => {
  const root = join(pub, "../..");
  const notes = readFileSync(join(root, "Docs/audio/PORTAL_QUEST_AUDIO_NOTES.md"), "utf8");
  const credits = readFileSync(join(root, "AUDIO_ASSET_CREDITS.md"), "utf8");
  const lock = JSON.parse(readFileSync(join(root, "tools/audio02/portal-quest.lock.json"), "utf8"));
  const ids = [...Object.values(REALM_CUES), ...Object.values(QUEST_STINGERS)].map((cue) => cue.id);
  assert.deepEqual(ids.sort(), Object.keys(PORTAL_QUEST_SFX).sort());
  const stems = ids.map((id) => `audio/sfx/${id}_1`);
  assert.deepEqual(Object.keys(lock).sort(), stems.sort());
  for (const stem of stems) {
    const row = lock[stem];
    assert.match(row.drivePath, /^Veyrmarch Master Asset Library \/ 1[23] — .+ \/ .+ \/ .+/);
    assert.match(row.driveId, /^[\w-]{25,}$/);
    assert.match(row.publisher, /^https:\/\//);
    assert.match(row.sourceSha256, /^[a-f\d]{64}$/);
    assert.equal(row.licence, "CC0-1.0");
    assert.ok(credits.includes(`${stem}\``));
    for (const value of [row.drivePath, row.driveId, row.author, row.publisher, row.licence]) assert.ok(notes.includes(value), value);
    for (const ext of ["opus", "m4a"])
      assert.equal(statSync(join(pub, `${stem}.${ext}`)).size, row.encodings[ext].bytes);
    assert.ok(Math.abs(row.encodings.opus.loudest100MsDbfs - row.encodings.m4a.loudest100MsDbfs) < 0.25, stem);
  }
});

test("an automatic arrival is only an active play-to-play zone change", () => {
  const home = { mode: "play", zone: "over" };
  const castle = { ...home, zone: "castle" };
  assert.equal(enteredZone(home, castle), true);
  assert.equal(enteredZone(home, home), false);
  assert.equal(enteredZone(null, castle), false);
  assert.equal(enteredZone({ ...home, mode: "title" }, castle), false);
  assert.equal(enteredZone(home, { ...castle, mode: "map" }), false);
  assert.equal(enteredZone(home), false);
});

test("quest identity distinguishes objective stages and accepts canonical replicated IDs", () => {
  const beat = { type: "objective" as const, questId: "road", stage: "first" };
  assert.equal(questStingerKey(beat), questStingerKey({ ...beat }));
  assert.notEqual(questStingerKey(beat), questStingerKey({ ...beat, stage: "second" }));
  assert.notEqual(questStingerKey(beat), questStingerKey({ ...beat, questId: "other" }));
  assert.equal(questStingerKey({ ...beat, eventId: "42" }), questStingerKey({ ...beat, stage: "second", eventId: "42" }));
  assert.notEqual(questStingerKey({ ...beat, eventId: "42" }), questStingerKey({ ...beat, type: "complete", eventId: "42" }));
});
test("every take that is not an ElevenLabs original is credited and registered as CC0 or explicitly attributed CC BY", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  const credits = readFileSync(join(root, "AUDIO_ASSET_CREDITS.md"), "utf8");
  const register = readFileSync(join(root, "Docs/art/ASSET_REGISTER.csv"), "utf8").split("\n");
  // never a non-commercial or no-derivatives licence
  assert.doesNotMatch(credits, /\|\s*CC[- ]BY[- ](NC|ND)/i);
  const paths = readdirSync(join(pub, "audio/sfx")).map((f) => `audio/sfx/${f}`);
  paths.push(...["opus", "m4a"].map((ext) => `audio/amb/${PORTAL_BED}.${ext}`));
  for (const f of paths) {
    const row = register.find((l) => l.startsWith(`${f},`));
    assert.ok(row, `${f} has no register row`);
    if (/ElevenLabs/.test(row!)) continue;
    assert.ok(credits.includes(`\`${f.replace(/\.(opus|m4a)$/, "")}\``), `${f} is not in AUDIO_ASSET_CREDITS.md`);
    if (/^audio\/sfx\/wild_boar_grunt_1\.(opus|m4a)$/.test(f)) {
      assert.match(row, /,CC-BY-3\.0,Erdie,.*?,audio,confirmed,Docs\/audio\/CREATURE_AUDIO_NOTES\.md,/);
      assert.match(credits, /Pig grunt - Erdie\.ogg — Erdie.*creativecommons\.org\/licenses\/by\/3\.0/);
    } else {
      assert.match(row!, /,CC0-1\.0,/, `${f} is not registered as CC0-1.0`);
    }
  }
});

test("creature recordings cover actual configured beats, with exact delivery sizes and source provenance", () => {
  const root = join(pub, "../../");
  const lock = JSON.parse(readFileSync(join(root, "tools/audio02/creature.lock.json"), "utf8"));
  const notes = readFileSync(join(root, "Docs/audio/CREATURE_AUDIO_NOTES.md"), "utf8");
  assert.deepEqual(Object.keys(lock).sort(), Object.keys(CREATURE_SFX).map((id) => `audio/sfx/${id}_1`).sort());
  for (const [path, row] of Object.entries(lock) as [string, {
    drivePath: string; driveId: string; publisher: string; author: string; licence: string; sourceSha256: string;
    encodings: Record<string, { bytes: number; loudest50MsDbfs: number }>;
  }][]) {
    assert.match(row.drivePath, /^Veyrmarch Master Asset Library \/ 13 — Sound Effects and Ambience \/ Wildlife \/ .+/);
    assert.match(row.driveId, /^[\w-]{25,}$/);
    assert.match(row.publisher, /^https:\/\//);
    assert.ok(row.author);
    assert.equal(row.licence, path === "audio/sfx/wild_boar_grunt_1" ? "CC-BY-3.0" : "CC0-1.0");
    assert.match(row.sourceSha256, /^[a-f\d]{64}$/);
    for (const value of [row.drivePath, row.driveId, row.publisher, row.licence]) assert.ok(notes.includes(value), value);
    for (const ext of ["opus", "m4a"])
      assert.equal(statSync(join(pub, `${path}.${ext}`)).size, row.encodings[ext].bytes);
    assert.ok(Math.abs(row.encodings.opus.loudest50MsDbfs - row.encodings.m4a.loudest50MsDbfs) < 0.2, path);
  }
  assert.equal(creatureCue({ kind: "mouse", type: "hurt" })?.id, "wild_mouse_hurt");
  assert.equal(creatureCue({ kind: "bird", type: "idle" })?.id, "wild_bird_takeoff");
  assert.deepEqual(creatureCue({ kind: "wolf", type: "idle" }), creatureCue({ kind: "blackwolf", type: "idle" }));
  assert.equal(creatureCue({ kind: "deer", type: "attack" }), undefined);
});
