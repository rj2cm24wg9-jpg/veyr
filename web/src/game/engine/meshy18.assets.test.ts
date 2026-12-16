// MESHY-18 asset tests: files exist and parse, gates pass, licence and credits recorded.
// Needs no engine code, so it runs before any wiring is adapted.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY18, MESHY18_HELD, MESHY_CREDIT_LINE } from "./meshy18.ts";
import { readGlb } from "./glbInfo.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const MODELS_DIR = at("../../../public/models/");
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS_MD = at("../../../../CREDITS.md");

// Tri budgets from the MESHY-18 audit limits (hero_prop ≤3,000; rock ≤5,000; tree ≤10,000).
const GATE_TRIS: Record<string, number | undefined> = { hero_prop: 3000, tree: 10000, rock: 5000 };
const MAX_TEXTURE_PX = 2048;
const MAX_BYTES = 2 * 1024 * 1024;
// The gate's `ktx2` rule requires every texture embedded in a .glb to be
// image/ktx2, so shipped GLBs must require KHR_texture_basisu (decoded by the
// KTX2-capable loader in models.ts, flag-off) and EXT_meshopt_compression.
// Nothing else may appear in extensionsRequired.
const ALLOWED_REQUIRED_EXT: string[] = ["KHR_texture_basisu", "EXT_meshopt_compression"];

// GLB files only: the pine impostor is a standalone .ktx2 texture, checked separately below.
const allFiles = MESHY18.flatMap((a) => [a.file, ...(a.lods ?? [])]);

for (const file of allFiles) {
  test(`${file} exists and parses as a static GLB`, () => {
    const path = MODELS_DIR + file;
    assert.ok(existsSync(path), path);
    const g = readGlb(path);
    assert.equal(g.skins, 0);
    assert.equal(g.animations, 0);
  });

  test(`${file}: textures ≤ 2048 px, readable, no unsupported required extensions, under 2 MiB`, () => {
    const g = readGlb(MODELS_DIR + file);
    for (const img of g.images) {
      assert.notEqual(img.w, null, `${file} ${img.fmt}`);
      assert.ok(Math.max(img.w!, img.h!) <= MAX_TEXTURE_PX, file);
    }
    for (const ext of g.extensionsRequired) assert.ok(ALLOWED_REQUIRED_EXT.includes(ext), `${file} requires ${ext}`);
    assert.ok(g.bytes < MAX_BYTES, file);
  });
}

test("pine LODs get cheaper with distance", () => {
  const pine = MESHY18.find((a) => a.key === "over_tree_pine_solitary")!;
  const chain = [pine.file, ...(pine.lods ?? [])].map((f) => readGlb(MODELS_DIR + f).tris);
  assert.equal(chain.length, 3);
  for (let i = 1; i < chain.length; i++) assert.ok(chain[i] <= chain[i - 1]);
});

test("pine impostor is a real KTX2 texture beside LOD0", () => {
  const pine = MESHY18.find((a) => a.key === "over_tree_pine_solitary")!;
  assert.ok(pine.impostor, "pine has no impostor file");
  const path = MODELS_DIR + pine.impostor!;
  assert.ok(existsSync(path), path);
  const b = readFileSync(path);
  assert.equal(b.toString("ascii", 1, 4), "KTX");
  assert.ok(b.length < MAX_BYTES, pine.impostor);
});

for (const a of MESHY18) {
  test(`${a.key}: measured tris match the batch sheet and fit the gate`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    assert.equal(g.tris, a.tris);
    const budget = GATE_TRIS[a.gateClass];
    assert.equal(typeof budget, "number", `no tri budget set for ${a.gateClass}`);
    assert.ok(g.tris <= budget!);
  });
}

test("batch total is 7,448 tris", () => {
  assert.equal(
    MESHY18.reduce((n, a) => n + a.tris, 0),
    7448,
  );
});

test("every MESHY18 entry declares CC-BY-4.0", () => {
  for (const a of MESHY18) assert.equal(a.licence, "CC-BY-4.0");
});

const register = readFileSync(REGISTER_CSV, "utf8").split(/\r?\n/);
const credits = readFileSync(CREDITS_MD, "utf8");

for (const file of allFiles) {
  test(`${file}: register row says CC-BY-4.0 and never CC0`, () => {
    const rows = register.filter((r) => r.includes(file));
    assert.equal(rows.length, 1, `no ASSET_REGISTER.csv row for ${file}`);
    assert.ok(rows[0].includes("CC-BY-4.0"));
    assert.ok(!/CC0/i.test(rows[0]));
  });
}

test("CREDITS.md carries the Meshy credit line and names every shipped model", () => {
  assert.ok(credits.includes(MESHY_CREDIT_LINE));
  for (const a of MESHY18) assert.ok(credits.includes(a.file), a.file);
});

test("held-visual map is exactly the two shield item ids", () => {
  assert.deepEqual(Object.fromEntries(MESHY18_HELD), {
    arm_stump_shield: { key: "shared_shield_round_wood", slot: "handslot.l" },
    arm_home_bronze_shield: { key: "shared_shield_round_wood", slot: "handslot.l" },
  });
});
