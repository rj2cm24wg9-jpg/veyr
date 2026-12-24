// NIGHT-01: every creature model must reach the KTX2 loader, or the foe silently keeps its stand-in body.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NIGHT_CREATURE_MODELS } from "./nightCreatures.ts";

const web = new URL("../../../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, web));
const gltf = (url: string) => {
  const b = read(`public${url}`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")) as { extensionsRequired?: string[] };
};

test("the night creatures' models need KTX2 and loadModel gives it to them", () => {
  for (const url of NIGHT_CREATURE_MODELS) assert.ok(gltf(url).extensionsRequired?.includes("KHR_texture_basisu"), url);
  assert.match(read("src/game/engine/models.ts").toString(), /for \(const u of NIGHT_CREATURE_MODELS\) KTX2_URLS\.add\(u\);/);
});

test("every creature body named in the NIGHT-01 block of mobs.ts is on the list", () => {
  const src = read("src/game/play/mobs.ts").toString();
  const from = src.indexOf("// NIGHT-01: the creature pack");
  const block = src.slice(from, src.indexOf("\n};", from));
  const used = [...new Set(block.match(/\/models\/shared_mob_\w+\.glb/g))];
  assert.ok(used.length >= 8, `found ${used.length}`);
  for (const url of used) assert.ok(NIGHT_CREATURE_MODELS.includes(url), url);
});
