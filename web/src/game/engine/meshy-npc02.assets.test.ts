// MESHY-NPC-02 asset tests: files exist and parse, gates pass, rigs kept, licence and credits recorded.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MESHY_NPC02, MESHY_NPC02_CREDIT_LINE } from "./meshy-npc02.ts";
import { readGlb } from "./glbInfo.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const MODELS_DIR = at("../../../public/models/");
const SHARED_NPC_FILES = readdirSync(MODELS_DIR).filter((file) => /^shared_npc_.*\.glb$/.test(file)).sort();
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS_MD = at("../../../../CREDITS.md");

// Gate from ASSET_GATE.md: npc ≤ 12,000 tris.
const NPC_GATE_TRIS = 12000;
const MAX_TEXTURE_PX = 2048;
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_REQUIRED_EXT: string[] = ["KHR_texture_basisu", "EXT_meshopt_compression"];

for (const a of MESHY_NPC02) {
  test(`${a.file} exists, parses, and keeps the skins/clips the sheet says`, () => {
    const path = MODELS_DIR + a.file;
    assert.ok(existsSync(path), path);
    const g = readGlb(path);
    assert.equal(g.skins, a.skins, a.file);
    assert.equal(g.animations, a.animations, a.file);
  });

  test(`${a.file}: textures ≤ 2048 px, readable, no unsupported required extensions, under 2 MiB`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    for (const img of g.images) {
      assert.notEqual(img.w, null, `${a.file} ${img.fmt}`);
      assert.ok(Math.max(img.w!, img.h!) <= MAX_TEXTURE_PX, a.file);
    }
    for (const ext of g.extensionsRequired) assert.ok(ALLOWED_REQUIRED_EXT.includes(ext), `${a.file} requires ${ext}`);
    assert.ok(g.bytes < MAX_BYTES, a.file);
  });

  test(`${a.key}: measured tris match the batch sheet and fit the npc gate`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    assert.equal(g.tris, a.tris);
    assert.ok(g.tris <= NPC_GATE_TRIS, `${a.file}: ${g.tris} tris over the ${NPC_GATE_TRIS} npc gate`);
  });
}

test("every shipped shared_npc GLB has no nonzero emissive factor without an emissive texture", async (t) => {
  assert.ok(SHARED_NPC_FILES.length > 0, "no shared_npc GLBs found");
  const overrideDir = process.env.MESHY_NPC02_TEST_MODELS_DIR;
  for (const file of SHARED_NPC_FILES) {
    await t.test(file, () => {
      const overridePath = overrideDir ? join(overrideDir, file) : "";
      const g = readGlb(overridePath && existsSync(overridePath) ? overridePath : MODELS_DIR + file);
      for (const [index, material] of g.materials.entries()) {
        if (material.emissiveTexture !== undefined) continue;
        const factor = material.emissiveFactor;
        assert.ok(
          factor === undefined || (factor.length === 3 && factor.every((value) => value === 0)),
          `${file} material[${index}] has emissiveFactor ${JSON.stringify(factor)} without an emissiveTexture`,
        );
      }
    });
  }
});

test("the five Meshy-rigged models keep their own clips, the craftsman, the peasant, the maiden, the friar and the barmaid rigged in Blender have none of their own, the five static models have none", () => {
  const rigged = MESHY_NPC02.filter((a) => a.skins > 0).map((a) => [a.key, a.skins, a.animations]);
  assert.deepEqual(rigged, [
    ["shared_npc_forger_a", 1, 7],
    ["shared_npc_mouser_a", 1, 3],
    ["shared_npc_miner_a", 1, 5],
    ["shared_npc_lumber_a", 1, 5],
    ["shared_npc_outrider_a", 1, 3],
    ["shared_npc_barmaid_a", 1, 0],
    ["shared_npc_jovial_a", 1, 0],
    ["shared_npc_weary_a", 1, 0],
    ["shared_npc_maiden_a", 1, 0],
    ["shared_npc_friar_a", 1, 0],
  ]);
  for (const a of MESHY_NPC02.filter((x) => x.skins === 0)) assert.deepEqual([a.key, a.skins, a.animations], [a.key, 0, 0]);
});

test("ten walking bodies on named defs, five static placements, no other roles", () => {
  assert.deepEqual(
    MESHY_NPC02.filter((a) => a.role.kind === "walking").map((a) => (a.role as { def: string }).def).sort(),
    ["aldo", "brannoc", "corrin", "hob", "ivo", "miners_wife", "penn", "v1", "v3", "wenna"],
  );
  assert.equal(MESHY_NPC02.filter((a) => a.role.kind === "static").length, 5);
});

const register = readFileSync(REGISTER_CSV, "utf8").split(/\r?\n/);
const credits = readFileSync(CREDITS_MD, "utf8");

for (const a of MESHY_NPC02) {
  test(`${a.file}: register row says CC-BY-4.0, never CC0, and states the library-plus-Terms basis`, () => {
    const rows = register.filter((r) => r.includes(a.file));
    assert.equal(rows.length, 1, `no ASSET_REGISTER.csv row for ${a.file}`);
    assert.ok(rows[0].includes("CC-BY-4.0"));
    assert.ok(!/CC0/i.test(rows[0]));
    assert.ok(rows[0].includes("library-plus-Terms"));
    assert.ok(rows[0].includes("NOT per-file proof"));
  });
}

test("every MESHY-NPC-02 entry declares CC-BY-4.0 on the library-plus-Terms basis", () => {
  for (const a of MESHY_NPC02) assert.deepEqual([a.licence, a.licenceBasis], ["CC-BY-4.0", "library-plus-terms"]);
});

test("CREDITS.md carries the Meshy credit line and names every shipped file", () => {
  assert.ok(credits.includes(MESHY_NPC02_CREDIT_LINE));
  for (const a of MESHY_NPC02) assert.ok(credits.includes(a.file), a.file);
});
