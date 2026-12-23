// The boar, the crocodile, the hound and the skeleton raider must load (KTX2), move (every clip the game asks for) and be light on Low.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANIMAL_BODIES, BANDIT_BODIES, BANDIT_CLIPS, BEAST_CLIPS, BEAST_MODELS, beastLow, clipsOf, RAIDER_BODY, RAIDER_CLIPS, WARLORD_BODY } from "./beasts.ts";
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
  for (const [url, clips] of BEAST_MODELS.flatMap((u) => [[u, clipsOf(u)], [beastLow(u), clipsOf(u)]] as const)) {
    const g = gltf(url);
    assert.deepEqual(g.animations?.map((a) => a.name).sort(), clips, url);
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

test("Low takes the light copy: at most 3,000 triangles, 5,500 for the one warlord", () => {
  for (const url of BEAST_MODELS) {
    assert.equal(LOW_TIER_MODELS[url], beastLow(url));
    assert.ok(tris(gltf(beastLow(url))) <= (url === WARLORD_BODY ? 5500 : 3000), url);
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

test("all four bandits have every clip a Gobkit body is asked for, and hands for their weapons", () => {
  const src = text("src/game/play/mobs.ts"), from = src.indexOf("private animateGob(");
  const block = src.slice(from, src.indexOf("\n  }", from));
  for (const clip of BANDIT_CLIPS) assert.ok(block.includes(`"${clip}"`), clip);
  assert.equal(BANDIT_BODIES.length, 4);
  assert.match(src, new RegExp(`bandit: \\{ urls: \\[(?:"/models/shared_mob_(?:pathfinder|outlaw_\\w+)_a\\.glb"(?:, )?){4}\\]`)); // none of the big-headed Gobkit men
  for (const url of BANDIT_BODIES.flatMap((u) => [u, beastLow(u)])) for (const slot of ["handslot.r", "handslot.l"]) assert.ok(gltf(url).nodes?.some((n) => n.name === slot), `${url} ${slot}`);
});

test("the warlord idles, reels and falls by the shared names", () => {
  for (const url of [WARLORD_BODY, beastLow(WARLORD_BODY)]) for (const clip of ["Idle", "Idle_Combat", "Hit_A", "Death_A"]) assert.ok(gltf(url).animations?.some((a) => a.name === clip), `${url} ${clip}`);
});
