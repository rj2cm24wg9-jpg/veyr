// MESHY-21 asset tests: the hero file exists and parses, the gate passes,
// the rig and clips are as the sheet says, licence and credits recorded.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY21, MESHY_CREDIT_LINE } from "./meshy21.ts";
import { readGlb } from "./glbInfo.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const MODELS_DIR = at("../../../public/models/");
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS_MD = at("../../../../CREDITS.md");

// Budgets from ASSET_GATE.md (hero_character ≤16,000).
const GATE_TRIS = 16000;
const MAX_TEXTURE_PX = 2048;
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_REQUIRED_EXT: string[] = ["KHR_texture_basisu", "EXT_meshopt_compression"];

// The 11 Mixamo clips the shipped archer carries; realskin.ts plays its idle, walk and run.
const EXPECTED_CLIPS = [
  "Running", "Walking", "Dead", "Double_Combo_Attack", "Draw_and_Shoot_from_Back",
  "Fall_Dead_from_Abdominal_Injury", "Idle_11", "Idle_6", "Left_Slash",
  "Right_Hand_Sword_Slash", "dying_backwards",
];

for (const a of MESHY21) {
  test(`${a.file} exists, parses, and keeps the skin/clips the sheet says`, () => {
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

  test(`${a.key}: measured tris match the batch sheet and fit the gate`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    assert.equal(g.tris, a.tris);
    assert.ok(g.tris <= GATE_TRIS);
  });

  test(`${a.key} carries exactly the 11 Mixamo clips of its source`, () => {
    const buf = readFileSync(MODELS_DIR + a.file);
    const jsonLen = buf.readUInt32LE(12);
    const j = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
    assert.deepEqual((j.animations ?? []).map((x: { name?: string }) => x.name).sort(), [...EXPECTED_CLIPS].sort());
  });
}

test("the file holds the full body and a Low-tier body no heavier than the 4,043 tris Low drew before", () => {
  const buf = readFileSync(MODELS_DIR + "shared_player_archer_a.glb");
  const j = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
  const tris = Object.fromEntries(j.nodes.filter((n: { mesh?: number }) => n.mesh !== undefined).map((n: { name: string; mesh: number }) =>
    [n.name, j.meshes[n.mesh].primitives.reduce((t: number, p: { indices: number }) => t + j.accessors[p.indices].count / 3, 0)]));
  assert.deepEqual(Object.keys(tris).sort(), ["hero", "hero_lod1"]);
  assert.ok(tris.hero_lod1 <= 4043, `low body ${tris.hero_lod1}`);
  assert.equal(tris.hero + tris.hero_lod1, MESHY21[0].tris);
});

test("the hero is a Meshy rig with its own clips", () => {
  assert.deepEqual(MESHY21.map((a) => [a.key, a.rig, a.skins, a.animations]), [["shared_player_archer_a", "meshy", 1, 11]]);
});

const register = readFileSync(REGISTER_CSV, "utf8").split(/\r?\n/);
const credits = readFileSync(CREDITS_MD, "utf8");

for (const a of MESHY21) {
  test(`${a.file}: register row says CC-BY-4.0, never CC0, and states the library-plus-Terms basis`, () => {
    const rows = register.filter((r) => r.includes(a.file));
    assert.equal(rows.length, 1, `no ASSET_REGISTER.csv row for ${a.file}`);
    assert.ok(rows[0].includes("CC-BY-4.0"));
    assert.ok(!/CC0/i.test(rows[0]));
    assert.ok(rows[0].includes("library-plus-Terms"));
    assert.ok(rows[0].includes("NOT per-file proof"));
  });
}

test("every MESHY21 entry declares CC-BY-4.0 on the library-plus-Terms basis", () => {
  for (const a of MESHY21) assert.deepEqual([a.licence, a.licenceBasis], ["CC-BY-4.0", "library-plus-terms"]);
});

test("CREDITS.md carries the Meshy credit line and names every shipped file", () => {
  assert.ok(credits.includes(MESHY_CREDIT_LINE));
  for (const a of MESHY21) assert.ok(credits.includes(a.file), a.file);
});
