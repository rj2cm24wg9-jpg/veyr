import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readGlb } from "./glbInfo.ts";
import { beastLow, BRAM_BODY, CORPSES, DEER_BODIES, FIGURE_BODIES, FINLAY_BODY, GRAVE_KING_BODY, PACK_BODIES } from "./beasts.ts";
import { LOW_TIER_MODELS, LOW_TIER_PROPS, setLowTierModels, starterScatter, tierModelUrl, tierPropUrl } from "./lowTier.ts";

test("starter scatter reductions are opt-in and exclusive to Low", () => {
  assert.equal(starterScatter("low", false), null);
  for (const quality of ["medium", "high", "ultra"]) {
    assert.equal(starterScatter(quality, true), starterScatter(quality, false));
    assert.equal(starterScatter(quality, true), null);
  }
  assert.deepEqual(starterScatter("low", true), { forest: 52, clutter: 32, fern: 36, near: 40 });
});

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const MODELS_DIR = at("../../../public/models/");
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");

type GlbJson = {
  skins?: { joints?: number[] }[];
  animations?: { name?: string }[];
  images?: { mimeType?: string }[];
  extensionsRequired?: string[];
};

function readGlbJson(path: string): GlbJson {
  const bytes = readFileSync(path);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    if (type === 0x4e4f534a) return JSON.parse(bytes.toString("utf8", offset + 8, offset + 8 + length)) as GlbJson;
    offset += 8 + length;
  }
  throw new Error(`${path}: no JSON chunk`);
}

/** Whose a body is and on what terms, as its register row must say (path, source, licence, author). The rest are Meshy's, CC BY 4.0. */
const RIGHTS = new Map<string, { licence: string; maker: RegExp }>(([
  [CORPSES, "CC-BY-4.0", /vinish/],
  [DEER_BODIES, "CC0-1.0", /Gruginski/],
  [[...FIGURE_BODIES, ...PACK_BODIES], "CC0-1.0", /\bMint\b/],
] as const).flatMap(([urls, licence, maker]) => urls.map((u): [string, { licence: string; maker: RegExp }] => [beastLow(u), { licence, maker }])));
assert.ok([BRAM_BODY, GRAVE_KING_BODY, FINLAY_BODY].every((u) => RIGHTS.has(beastLow(u))));

for (const [baseUrl, lowUrl] of Object.entries(LOW_TIER_MODELS)) {
  const baseFile = baseUrl.split("/").pop()!;
  const lowFile = lowUrl.split("/").pop()!;
  const basePath = MODELS_DIR + baseFile;
  const lowPath = MODELS_DIR + lowFile;

  test(`${lowFile}: preserves the rig, clip, and KTX2 texture while reducing triangles`, () => {
    assert.ok(existsSync(lowPath), lowPath);
    const base = readGlb(basePath);
    const low = readGlb(lowPath);
    assert.ok(low.tris < base.tris, `${low.tris} must be fewer than ${base.tris}`);
    assert.ok(low.tris <= base.tris * 0.5, `${low.tris} must be at most half of ${base.tris}`);

    const baseJson = readGlbJson(basePath);
    const lowJson = readGlbJson(lowPath);
    assert.ok(baseJson.skins);
    assert.ok(lowJson.skins);
    assert.equal(lowJson.skins.length, baseJson.skins.length);
    assert.deepEqual(
      lowJson.animations?.map((animation) => animation.name),
      baseJson.animations?.map((animation) => animation.name),
    );
    const baseJoints = baseJson.skins[0]?.joints;
    const lowJoints = lowJson.skins[0]?.joints;
    assert.ok(baseJoints);
    assert.ok(lowJoints);
    assert.equal(lowJoints.length, baseJoints.length);
    const images = lowJson.images ?? [];
    assert.ok(images.length);
    for (const image of images) assert.equal(image.mimeType, "image/ktx2");
    // three's GLTFLoader decodes KHR_mesh_quantization natively (gltf-transform meshopt quantises).
    const allowedRequired = ["KHR_texture_basisu", "EXT_meshopt_compression", "KHR_mesh_quantization"];
    for (const extension of lowJson.extensionsRequired ?? []) assert.ok(allowedRequired.includes(extension), extension);

    const rows = readFileSync(REGISTER_CSV, "utf8").split(/\r?\n/);
    const rights = RIGHTS.get(lowUrl);
    for (const file of rights ? [baseFile, lowFile] : [lowFile]) {
      const row = rows.find((line) => line.startsWith(`models/${file},`));
      assert.ok(row, `${file} has no register row`);
      const [, , licence, author] = row.split(",");
      assert.equal(licence, rights?.licence ?? "CC-BY-4.0", `${file} register row licence`);
      if (rights) assert.match(author!, rights.maker, `${file} register row names its maker`);
    }
  });
}

test("the Low warlord moves on the same skeleton and clips, at a quarter of the triangles", () => {
  const url = "/models/shared_boss_warlord_ironclad.glb";
  const files = [url, LOW_TIER_MODELS[url]!].map((u) => MODELS_DIR + u.split("/").pop());
  assert.ok(readGlb(files[1]!).tris <= 7600);
  type Rigged = { nodes: { name?: string; children?: number[] }[]; skins: { joints: number[] }[]; animations: { channels: { target: { node: number; path: string } }[] }[] };
  const [base, low] = files.map((f) => {
    const j = readGlbJson(f) as unknown as Rigged;
    const name = (i: number) => j.nodes[i]!.name;
    return {
      joints: j.skins[0]!.joints.map(name),
      tree: Object.fromEntries(j.nodes.map((n) => [n.name, (n.children ?? []).map(name).sort()])),
      tracks: j.animations.map((a) => a.channels.map((c) => `${name(c.target.node)}.${c.target.path}`).sort()),
    };
  });
  assert.deepEqual(low, base);
});

test("tierModelUrl selects Low stand-ins only on the Low tier", () => {
  const [baseUrl, lowUrl] = Object.entries(LOW_TIER_MODELS)[0]!;
  try {
    setLowTierModels(() => false);
    assert.equal(tierModelUrl(baseUrl), baseUrl);
    setLowTierModels(() => true);
    assert.equal(tierModelUrl(baseUrl), lowUrl);
    assert.equal(tierModelUrl("/models/unmapped.glb"), "/models/unmapped.glb");
  } finally {
    setLowTierModels(() => false);
  }
});

test("model loading and mob spawning use the Low-tier resolver", () => {
  assert.ok(readFileSync(at("./models.ts"), "utf8").includes("LOW_TIER_MODELS"));
  assert.ok(readFileSync(at("../play/mobs.ts"), "utf8").includes("tierModelUrl("));
});

test("still props load a lighter, shipped and registered model on Low only", () => {
  assert.ok(readFileSync(at("./models.ts"), "utf8").includes("tierPropUrl("), "loadModel makes the choice");
  const register = readFileSync(REGISTER_CSV, "utf8");
  try {
    for (const [base, low] of Object.entries(LOW_TIER_PROPS)) {
      const [b, l] = [base, low].map((u) => MODELS_DIR + u.split("/").pop());
      assert.ok(readGlb(l!).tris <= readGlb(b!).tris * 0.6);
      assert.ok(!readGlbJson(b!).skins && !readGlbJson(b!).animations, "a still prop");
      assert.ok(register.includes(low.slice(1)));
      setLowTierModels(() => false);
      assert.equal(tierPropUrl(base), base);
      setLowTierModels(() => true);
      assert.equal(tierPropUrl(base), low);
    }
  } finally {
    setLowTierModels(() => false);
  }
});
