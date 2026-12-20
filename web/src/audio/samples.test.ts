import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ELITE_KINDS, eliteCue } from "./eliteAudio.ts";
import { SFX, LOOPS, sfxFiles, loopFile, level, pickTake, type SfxId } from "./samples.ts";
import { CREATURE_SFX, creatureCue } from "./creatureAudio.ts";
import { INTERACTION_SFX, PORTAL_BED, interactionCue } from "./interactionAudio.ts";

const pub = join(dirname(fileURLToPath(import.meta.url)), "../../public");

test("every recorded effect and bed has both delivery files", () => {
  const want: string[] = [];
  for (const id of Object.keys(SFX) as SfxId[]) want.push(...sfxFiles(id));
  for (const id of LOOPS) want.push(loopFile(id));
  for (const base of want)
    for (const ext of ["opus", "m4a"]) {
      const f = join(pub, `${base}.${ext}`);
      assert.ok(existsSync(f) && statSync(f).size > 500, `${base}.${ext} missing or empty`);
    }
});

test("no stray files under audio/sfx or audio/amb", () => {
  const known = new Set<string>();
  for (const id of Object.keys(SFX) as SfxId[]) for (const b of sfxFiles(id)) known.add(b.split("/").pop()!);
  for (const id of LOOPS) known.add(loopFile(id).split("/").pop()!);
  for (const dir of ["audio/sfx", "audio/amb"])
    for (const f of readdirSync(join(pub, dir))) assert.ok(known.has(f.replace(/\.(opus|m4a)$/, "")), `${dir}/${f} is not declared in samples.ts`);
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
  for (const id of ["step_grass", "step_dirt", "step_stone", "step_wood", "chop", "mine", "hit_l", "hit_h", "block", "ui"] as SfxId[])
    assert.ok(SFX[id] >= 3, `${id} has ${SFX[id]} takes`);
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
  for (const id of Object.keys(SFX) as SfxId[]) {
    const used = src.includes(`"${id}"`) || bridge.includes(`id: '${id}'`) || (id.startsWith("step_") && src.includes("`step_${surface}`"))
      || (id.startsWith("elite_") && src.includes("eliteCue(event)") && (dedicated.has(id) || elite.includes(`"${id}"`)))
      || (src.includes("terrainVoice(event)") && terrain.includes(`"${id}"`))
      || (Object.hasOwn(CREATURE_SFX, id) && src.includes("creatureCue(event)") && creature.includes(`id: "${id}"`))
      || (Object.hasOwn(INTERACTION_SFX, id) && src.includes("interactionCue(event)") && interactions.includes(`"${id}"`));
    assert.ok(used, `${id} is declared but no cue plays it`);
  }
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
