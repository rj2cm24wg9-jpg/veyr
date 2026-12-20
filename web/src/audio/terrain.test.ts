import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { caveLevels, terrainMaterial, terrainVoice } from "./terrain.ts";
import { LOOPS, SFX, loopFile, sfxFiles, type SfxId } from "./samples.ts";

const at = { pos: { x: 0, y: 0, z: 0 } };
test("terrain impacts distinguish materials and heavier picks without sharing the rubble cue", () => {
  for (const material of ["soil", "stone", "ore"] as const) {
    const light = terrainVoice({ type: "impact", material, tier: 2, at });
    const heavy = terrainVoice({ type: "impact", material, tier: 4, at });
    assert.equal(light.id, `terrain_${material}`);
    assert.ok(heavy.rate < light.rate && heavy.gain > light.gain);
  }
  assert.equal(terrainMaterial("flint"), "stone");
  assert.equal(terrainMaterial("copper"), "ore");
  assert.equal(terrainMaterial("wood"), undefined);
  const rubble = terrainVoice({ type: "rubble", at });
  const collapse = terrainVoice({ type: "collapse", at });
  assert.equal(rubble.id, "terrain_rubble");
  assert.equal(collapse.id, rubble.id);
  assert.ok(collapse.rate < rubble.rate && collapse.gain > rubble.gain);
});

test("mine depth brings in the deep layer, and both fade out away from Lanternvein", () => {
  const mouth = caveLevels("mine", "mouth");
  const galleries = caveLevels("mine", "galleries");
  const lake = caveLevels("mine", "lake");
  const deep = caveLevels("mine", "deep");
  assert.equal(mouth.deep, 0);
  assert.ok(mouth.drips > 0 && lake.drips > deep.drips);
  assert.ok(galleries.deep > 0 && deep.deep > galleries.deep);
  assert.deepEqual(caveLevels("over", "deep"), { drips: 0, deep: 0 });
});

test("every terrain recording has the two registered delivery formats, credits and a licence lock", () => {
  const root = new URL("../../../", import.meta.url);
  const credits = readFileSync(new URL("AUDIO_ASSET_CREDITS.md", root), "utf8");
  const lock = JSON.parse(readFileSync(new URL("tools/audio02/terrain.lock.json", root), "utf8"));
  const register = readFileSync(new URL("Docs/art/ASSET_REGISTER.csv", root), "utf8").split("\n");
  const hits = (Object.keys(SFX) as SfxId[]).filter((id) => id.startsWith("terrain_")).flatMap(sfxFiles);
  const loops = LOOPS.filter((id) => id.startsWith("terrain_")).map(loopFile);
  const paths = [...hits, ...loops].map((p) => p.slice(1));
  assert.deepEqual(Object.keys(lock).sort(), paths.sort());
  for (const path of paths) {
    const rec = lock[path];
    assert.equal(rec.loop, path.startsWith("audio/amb/"));
    assert.equal(rec.licence, "CC0-1.0");
    assert.match(rec.driveId, /^[\w-]+$/);
    assert.ok(credits.split("\n").some((row) => row.includes(path) && row.includes(rec.publisher) && row.includes(rec.author)));
    for (const ext of ["opus", "m4a"]) {
      assert.equal(statSync(new URL(`web/public/${path}.${ext}`, root)).size, rec.bytes[ext]);
      assert.ok(register.some((row) => row.startsWith(`${path}.${ext},${rec.publisher},${rec.licence},`)));
    }
  }
});
