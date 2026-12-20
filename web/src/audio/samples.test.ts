import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ELITE_KINDS, eliteCue } from "./eliteAudio.ts";
import { SFX, LOOPS, sfxFiles, loopFile, level, pickTake, type SfxId } from "./samples.ts";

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
  for (const id of Object.keys(SFX) as SfxId[]) {
    const used = src.includes(`"${id}"`) || bridge.includes(`id: '${id}'`) || (id.startsWith("step_") && src.includes("`step_${surface}`"))
      || (id.startsWith("elite_") && src.includes("eliteCue(event)") && (dedicated.has(id) || elite.includes(`"${id}"`)))
      || (src.includes("terrainVoice(event)") && terrain.includes(`"${id}"`));
    assert.ok(used, `${id} is declared but no cue plays it`);
  }
});

test("every take that is not an ElevenLabs original is credited, CC0 and registered", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  const credits = readFileSync(join(root, "AUDIO_ASSET_CREDITS.md"), "utf8");
  const register = readFileSync(join(root, "Docs/art/ASSET_REGISTER.csv"), "utf8").split("\n");
  // never a non-commercial or no-derivatives licence
  assert.doesNotMatch(credits, /\|\s*CC[- ]BY[- ](NC|ND)/i);
  for (const f of readdirSync(join(pub, "audio/sfx"))) {
    const row = register.find((l) => l.startsWith(`audio/sfx/${f},`));
    assert.ok(row, `audio/sfx/${f} has no register row`);
    if (/ElevenLabs/.test(row!)) continue;
    assert.ok(credits.includes(`\`audio/sfx/${f.replace(/\.(opus|m4a)$/, "")}\``), `${f} is not in AUDIO_ASSET_CREDITS.md`);
    assert.match(row!, /,CC0-1\.0,/, `${f} is not registered as CC0-1.0`);
  }
});
