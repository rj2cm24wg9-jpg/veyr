// MESHY-ENV-01 asset tests: files exist and parse, gates pass, licence and credits recorded.
// Runner: node:test; run via `npm test` from web/.
// Adapted from meshy19.assets.test.ts: same budgets, same register/CREDITS checks,
// same LOD-chain rule. All 38 entries are static (skins 0, animations 0, rig none).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHYENV01, MESHY_CREDIT_LINE } from "./meshy-env01.ts";
import { readGlb } from "./glbInfo.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const MODELS_DIR = at("../../../public/models/");
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS_MD = at("../../../../CREDITS.md");

// Budgets from ASSET_GATE.md (hero_prop <=3,000; rock <=5,000; tree <=10,000).
const GATE_TRIS: Record<string, number> = { hero_prop: 3000, rock: 5000, tree: 10000 };
const MAX_TEXTURE_PX = 2048;
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_REQUIRED_EXT: string[] = ["KHR_texture_basisu", "EXT_meshopt_compression"];

const allFiles = MESHYENV01.flatMap((a) => [a.file, ...(a.lods ?? [])]);
const byFile = new Map(MESHYENV01.flatMap((a) => [a.file, ...(a.lods ?? [])].map((f) => [f, a] as const)));

for (const file of allFiles) {
  test(`${file} exists, parses, and is static`, () => {
    const path = MODELS_DIR + file;
    assert.ok(existsSync(path), path);
    const g = readGlb(path);
    const a = byFile.get(file)!;
    assert.equal(g.skins, 0, file);
    assert.equal(g.animations, 0, file);
  });

  test(`${file}: textures <= 2048 px, readable, no unsupported required extensions, under 2 MiB`, () => {
    const g = readGlb(MODELS_DIR + file);
    for (const img of g.images) {
      assert.notEqual(img.w, null, `${file} ${img.fmt}`);
      assert.ok(Math.max(img.w!, img.h!) <= MAX_TEXTURE_PX, file);
    }
    for (const ext of g.extensionsRequired) assert.ok(ALLOWED_REQUIRED_EXT.includes(ext), `${file} requires ${ext}`);
    assert.ok(g.bytes < MAX_BYTES, file);
  });
}

for (const a of MESHYENV01) {
  test(`${a.key}: measured tris match the batch sheet and fit the gate`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    assert.equal(g.tris, a.tris);
    assert.ok(g.tris <= GATE_TRIS[a.gateClass]);
  });
}

test("batch total is 69736 tris", () => {
  assert.equal(
    MESHYENV01.reduce((n, a) => n + a.tris, 0),
    69736,
  );
});

const lodChains = MESHYENV01.filter((a) => a.lods?.length);

for (const a of lodChains) {
  test(`${a.key}: LOD1 < LOD0, LOD2 < LOD1, impostor lowest (strict)`, () => {
    const chain = [a.file, ...a.lods!].map((f) => [f, readGlb(MODELS_DIR + f).tris] as const);
    assert.equal(chain.length, 4);
    for (let i = 1; i < chain.length; i++) {
      assert.ok(chain[i][1] < chain[i - 1][1], `${chain[i][0]} must have fewer tris than ${chain[i - 1][0]}`);
    }
    assert.equal(Math.min(...chain.map(([, t]) => t)), chain[chain.length - 1][1]);
  });
}

for (const a of MESHYENV01) {
  for (const f of a.lods ?? []) {
    test(`${f} fits its base file's gate`, () => {
      assert.ok(readGlb(MODELS_DIR + f).tris <= GATE_TRIS[a.gateClass]);
    });
  }
}

test("the four crystal/rock formations are gate class rock; the guardian is a decimated hero_prop", () => {
  for (const k of ["over_crystal_amethyst_b", "over_crystal_inferno_a", "over_crystal_teal_a", "over_rock_cave_a"]) {
    assert.equal(MESHYENV01.find((a) => a.key === k)!.gateClass, "rock");
  }
  assert.equal(MESHYENV01.find((a) => a.key === "over_rock_guardian_a")!.gateClass, "hero_prop");
  assert.ok(MESHYENV01.find((a) => a.key === "over_rock_guardian_a")!.tris < 3000);
});

test("every MESHY-ENV-01 entry is static, unrigged, CC-BY-4.0 on the library-plus-Terms basis", () => {
  for (const a of MESHYENV01) {
    assert.deepEqual([a.skins, a.animations, a.rig, a.licence, a.licenceBasis], [0, 0, "none", "CC-BY-4.0", "library-plus-terms"]);
  }
});

const register = readFileSync(REGISTER_CSV, "utf8").split(/\r?\n/);
const credits = readFileSync(CREDITS_MD, "utf8");

for (const file of allFiles) {
  test(`${file}: register row says CC-BY-4.0, never CC0, and states the library-plus-Terms basis`, () => {
    const rows = register.filter((r) => r.includes(file));
    assert.equal(rows.length, 1, `no ASSET_REGISTER.csv row for ${file}`);
    assert.ok(rows[0].includes("CC-BY-4.0"));
    assert.ok(!/CC0/i.test(rows[0]));
    assert.ok(rows[0].includes("library-plus-Terms"));
    assert.ok(rows[0].includes("NOT per-file proof"));
  });
}

test("CREDITS.md carries the Meshy credit line and names every shipped file", () => {
  assert.ok(credits.includes(MESHY_CREDIT_LINE));
  for (const f of allFiles) assert.ok(credits.includes(f), f);
});
