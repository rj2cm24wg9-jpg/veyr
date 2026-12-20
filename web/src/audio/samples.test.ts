import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { SFX, LOOPS, sfxFiles, loopFile, level, pickTake, type SfxId } from "./samples.ts";
import { playableLoopFile, playableSfxFiles, withheldAudioFiles } from "./delivery.ts";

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
  for (const id of Object.keys(SFX) as SfxId[]) {
    const stems = sfxFiles(id);
    for (const stem of [...stems, ...playableSfxFiles(stems)]) known.add(stem.split("/").pop()!);
  }
  for (const id of LOOPS) {
    const stem = loopFile(id);
    known.add(stem.split("/").pop()!);
    known.add(playableLoopFile(stem).split("/").pop()!);
  }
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
  for (const id of Object.keys(SFX) as SfxId[]) {
    const used = src.includes(`"${id}"`) || bridge.includes(`id: '${id}'`) || (id.startsWith("step_") && src.includes("`step_${surface}`"));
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
