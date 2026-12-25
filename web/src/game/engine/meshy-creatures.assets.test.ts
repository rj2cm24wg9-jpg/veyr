// MESHY-CREATURES Batch A asset tests: files exist and parse, gates pass, rigs kept, licence and credits recorded.
// Needs no engine code, so it runs before any wiring is adapted.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
//
// Adapted from meshy19.assets.test.ts: same gate/texture/size/extension rules,
// same register + credits checks. No LODs in this batch (all mobs are 'near').

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY_CREATURES, MESHY_CREDIT_LINE } from "./meshy-creatures.ts";
import { ANIMAL_BODIES, BANDIT_BODIES, RAIDER_BODY } from "./beasts.ts";
import { readGlb } from "./glbInfo.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const MODELS_DIR = at("../../../public/models/");
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS_MD = at("../../../../CREDITS.md");

// Budgets from ASSET_GATE.md (creature ≤12,000).
const GATE_TRIS: Record<string, number> = { creature: 12000 };
const MAX_TEXTURE_PX = 2048;
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_REQUIRED_EXT: string[] = ["KHR_texture_basisu", "EXT_meshopt_compression"];

const allFiles = MESHY_CREATURES.map((a) => a.file);

for (const file of allFiles) {
  test(`${file} exists, parses, and keeps the skins/clips the sheet says`, () => {
    const path = MODELS_DIR + file;
    assert.ok(existsSync(path), path);
    const g = readGlb(path);
    const a = MESHY_CREATURES.find((x) => x.file === file)!;
    assert.equal(g.skins, a.skins, file);
    assert.equal(g.animations, a.animations, file);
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

// Exact tris for the 6 files (from the batch sheet, verified against the shipped files).
for (const a of MESHY_CREATURES) {
  test(`${a.key}: measured tris match the batch sheet and fit the gate`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    assert.equal(g.tris, a.tris);
    assert.ok(g.tris <= GATE_TRIS[a.gateClass]);
  });
}

test("batch total is 82,585 tris", () => {
  assert.equal(
    MESHY_CREATURES.reduce((n, a) => n + a.tris, 0),
    82585,
  );
});

test("the boar is rigged here; the rest are Meshy rigs, each with its own clips", () => {
  const rigged = MESHY_CREATURES.filter((a) => a.rig === "meshy").map((a) => [a.key, a.skins, a.animations]);
  assert.deepEqual(rigged, [
    ["shared_mob_raider_a", 1, 9],
    ["shared_mob_rat_a", 1, 1],
    ["shared_mob_caiman_a", 1, 7],
    ["shared_mob_amberfang_a", 1, 7],
    ["shared_mob_pathfinder_a", 1, 7],
    ["shared_mob_outlaw_ragged_a", 1, 7],
    ["shared_mob_outlaw_cutthroat_a", 1, 7],
    ["shared_mob_outlaw_packman_a", 1, 7],
  ]);
  assert.deepEqual(MESHY_CREATURES.filter((x) => x.rig !== "meshy").map((a) => [a.key, a.rig, a.skins, a.animations]), [["shared_mob_boar_a", "veyrmarch", 1, 7]]);
});

test("the two procedural replacements, the five variants and the two retired bodies are as the sheet says", () => {
  assert.deepEqual(
    MESHY_CREATURES.map((a) => [a.key, a.mobKind, a.wiring]),
    [
      ["shared_mob_boar_a", "boar", "replaces-procedural"],
      ["shared_mob_raider_a", "skeleton", "variant"],
      ["shared_mob_rat_a", "mouse", "retired"],
      ["shared_mob_caiman_a", "croc", "replaces-procedural"],
      ["shared_mob_amberfang_a", "hound", "retired"],
      ["shared_mob_pathfinder_a", "bandit", "variant"],
      ["shared_mob_outlaw_ragged_a", "bandit", "variant"],
      ["shared_mob_outlaw_cutthroat_a", "bandit", "variant"],
      ["shared_mob_outlaw_packman_a", "bandit", "variant"],
    ],
  );
});

test("a retired body is worn by nothing, and every other one is still worn", () => {
  const mobs = readFileSync(fileURLToPath(new URL("../play/mobs.ts", import.meta.url)), "utf8");
  const listed = [...ANIMAL_BODIES, RAIDER_BODY, ...BANDIT_BODIES];
  for (const a of MESHY_CREATURES) {
    const url = `/models/${a.file}`, worn = mobs.includes(`"${url}"`);
    assert.equal(worn, a.wiring !== "retired", `${a.key} is ${a.wiring}`);
    if (a.wiring === "retired") assert.ok(!listed.includes(url), `${a.key} is still listed in beasts.ts`);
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

test("every MESHY_CREATURES entry declares CC-BY-4.0 on the library-plus-Terms basis", () => {
  for (const a of MESHY_CREATURES) assert.deepEqual([a.licence, a.licenceBasis], ["CC-BY-4.0", "library-plus-terms"]);
});

test("CREDITS.md carries the Meshy credit line and names every shipped file", () => {
  assert.ok(credits.includes(MESHY_CREDIT_LINE));
  for (const f of allFiles) assert.ok(credits.includes(f), f);
});
