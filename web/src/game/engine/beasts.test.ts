// The boar, the crocodile, the hound and the skeleton raider must load (KTX2), move (every clip the game asks for) and be light on Low.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANIMAL_BODIES, BEAST_CLIPS, BEAST_MODELS, beastLow, RAIDER_BODY, RAIDER_CLIPS } from "./beasts.ts";
import { LOW_TIER_MODELS } from "./lowTier.ts";

const web = new URL("../../../", import.meta.url);
const text = (p: string) => readFileSync(new URL(p, web), "utf8");
type Gltf = {
  extensionsRequired?: string[]; nodes?: { name?: string }[]; animations?: { name: string }[]; skins?: { joints: number[] }[]; materials: unknown[];
  meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { count: number }[];
};
const gltf = (url: string): Gltf => {
  const b = readFileSync(new URL(`public${url}`, web));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
};
const tris = (g: Gltf) => g.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + g.accessors[p.indices].count / 3, 0);

test("their textures need KTX2 and loadModel gives it to them", () => {
  for (const url of BEAST_MODELS) assert.ok(gltf(url).extensionsRequired?.includes("KHR_texture_basisu"), url);
  assert.match(text("src/game/engine/models.ts"), /for \(const u of BEAST_MODELS\) KTX2_URLS\.add\(u\);/);
});

test("mobs.ts wears them all", () => {
  for (const url of BEAST_MODELS) assert.ok(text("src/game/play/mobs.ts").includes(`"${url}"`), url);
});

test("each, and its Low copy, is skinned, one draw, and has every clip the game asks its kind for", () => {
  for (const url of BEAST_MODELS.flatMap((u) => [u, beastLow(u)])) {
    const g = gltf(url);
    assert.deepEqual(g.animations?.map((a) => a.name).sort(), url.includes("raider") ? RAIDER_CLIPS : BEAST_CLIPS, url);
    assert.equal(g.skins?.length, 1, url);
    assert.equal(g.meshes.flatMap((m) => m.primitives).length, 1, url);
    assert.ok("JOINTS_0" in g.meshes[0].primitives[0].attributes, url);
  }
});

test("the clips are the ones play/mobs.ts plays", () => {
  const src = text("src/game/play/mobs.ts");
  const from = src.indexOf("if (this.beast) {");
  const block = src.slice(from, src.indexOf("return;", from));
  for (const clip of BEAST_CLIPS) assert.ok(block.includes(`"${clip}"`), clip);
});

test("Low takes the light copy: at most 3,000 triangles", () => {
  for (const url of BEAST_MODELS) {
    assert.equal(LOW_TIER_MODELS[url], beastLow(url));
    assert.ok(tris(gltf(beastLow(url))) <= 3000, url);
    assert.ok(tris(gltf(beastLow(url))) < tris(gltf(url)), url);
  }
});

test("the raider has the stock skeletons' clips and hand slots, so its weapon goes into its hand", () => {
  const stock = gltf("/models/skeleton_warrior.glb");
  const names = (g: Gltf) => new Set(g.nodes?.map((n) => n.name));
  for (const clip of RAIDER_CLIPS) assert.ok(stock.animations?.some((a) => a.name === clip), clip);
  for (const url of [RAIDER_BODY, beastLow(RAIDER_BODY)]) for (const slot of ["handslot.r", "handslot.l"]) assert.ok(names(gltf(url)).has(slot) && names(stock).has(slot), `${url} ${slot}`);
});

test("the hound's two bodies are asked for the same clips", () => {
  const husky = gltf("/models/animal_husky.glb").animations?.map((a) => a.name) ?? [];
  assert.ok(ANIMAL_BODIES.some((u) => u.includes("amberfang")));
  for (const clip of BEAST_CLIPS) assert.ok(husky.includes(clip), clip);
});
