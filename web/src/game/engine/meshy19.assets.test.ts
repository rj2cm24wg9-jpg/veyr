// MESHY-19 asset tests: files exist and parse, gates pass, rigs kept, licence and credits recorded.
// Needs no engine code, so it runs before any wiring is adapted.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
//
// Adaptations from the v4 pack (all deliberate, per the implementation pack):
// - Vitest -> node:test + node:assert/strict; it.each -> for-loops.
// - ALLOWED_REQUIRED_EXT is ["KHR_texture_basisu", "EXT_meshopt_compression"]:
//   the gate's `ktx2` rule requires every texture embedded in a .glb to be
//   image/ktx2, so shipped GLBs must require KHR_texture_basisu (decoded by
//   the KTX2-capable loader in models.ts, flag-off) and EXT_meshopt_compression.
// - Register rows are matched with includes(file), not startsWith(file + ','):
//   the real ASSET_REGISTER.csv rows start with `models/`.
// - Keys renamed from the pack: check:assets needs region_family_name_variant
//   with a real region, and `npc`/`boss` are not regions, so npc_wolf_a ->
//   shared_mob_wolf_a, npc_guardian_mossmound -> shared_npc_guardian_mossmound,
//   boss_orc_warlord_ironclad -> shared_boss_warlord_ironclad. The register
//   class for the guardian is hero_character (the table's gateClass 'hero' is
//   the 16k class label; there is no gate class called 'hero').
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY19, MESHY19_HELD, MESHY19_HELD_FALLBACKS, MESHY_CREDIT_LINE } from "./meshy19.ts";
import { readGlb } from "./glbInfo.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const MODELS_DIR = at("../../../public/models/");
const REGISTER_CSV = at("../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS_MD = at("../../../../CREDITS.md");

// Budgets from ASSET_GATE.md (hero_prop ≤3,000; tree ≤10,000; rock ≤5,000;
// creature ≤12,000; hero_character ≤16,000; boss ≤35,000).
const GATE_TRIS: Record<string, number> = { hero_prop: 3000, tree: 10000, rock: 5000, creature: 12000, hero: 16000, boss: 35000 };
const MAX_TEXTURE_PX = 2048;
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_REQUIRED_EXT: string[] = ["KHR_texture_basisu", "EXT_meshopt_compression"];

const allFiles = MESHY19.flatMap((a) => [a.file, ...(a.lods ?? [])]);
const byFile = new Map(MESHY19.flatMap((a) => [a.file, ...(a.lods ?? [])].map((f) => [f, a] as const)));

for (const file of allFiles) {
  test(`${file} exists, parses, and keeps the skins/clips the sheet says`, () => {
    const path = MODELS_DIR + file;
    assert.ok(existsSync(path), path);
    const g = readGlb(path);
    const a = byFile.get(file)!;
    const lod = file !== a.file;
    // Birch LODs and impostor are static; each base file keeps exactly the sheet's skins/clips.
    assert.equal(g.skins, lod ? 0 : a.skins, file);
    assert.equal(g.animations, lod ? 0 : a.animations, file);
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

// Exact tris for the 8 base files only (LODs: see the strict chain below).
for (const a of MESHY19) {
  test(`${a.key}: measured tris match the batch sheet and fit the gate`, () => {
    const g = readGlb(MODELS_DIR + a.file);
    assert.equal(g.tris, a.tris);
    assert.ok(g.tris <= GATE_TRIS[a.gateClass]);
  });
}

test("batch total is 67,126 tris", () => {
  assert.equal(
    MESHY19.reduce((n, a) => n + a.tris, 0),
    67126,
  );
});

// LOD tris are TBD in the register, so LODs are never compared to a sheet value:
// each must be strictly cheaper than the one before it and fit the base file's gate.
const lodChains = MESHY19.filter((a) => a.lods?.length);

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

for (const a of MESHY19) {
  for (const f of a.lods ?? []) {
    test(`${f} fits its base file's gate`, () => {
      assert.ok(readGlb(MODELS_DIR + f).tris <= GATE_TRIS[a.gateClass]);
    });
  }
}

test("boss and hero are capped at one instance each", () => {
  assert.equal(MESHY19.find((a) => a.key === "shared_boss_warlord_ironclad")!.maxInstances, 1);
  assert.equal(MESHY19.find((a) => a.key === "shared_npc_guardian_mossmound")!.maxInstances, 1);
});

test("wolf and warlord are Meshy rigs with their own clips; everything else is static", () => {
  const rigged = MESHY19.filter((a) => a.rig === "meshy").map((a) => [a.key, a.skins, a.animations]);
  assert.deepEqual(rigged, [["shared_mob_wolf_a", 1, 1], ["shared_boss_warlord_ironclad", 1, 4]]);
  for (const a of MESHY19.filter((x) => x.rig === "none")) assert.deepEqual([a.key, a.skins, a.animations], [a.key, 0, 0]);
});

test("the guardian is a statue/NPC placement, never a playable or held model", () => {
  assert.deepEqual(MESHY19.find((a) => a.key === "shared_npc_guardian_mossmound")!.role, { kind: "prop", area: "npc_statue" });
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

test("every MESHY19 entry declares CC-BY-4.0 on the library-plus-Terms basis", () => {
  for (const a of MESHY19) assert.deepEqual([a.licence, a.licenceBasis], ["CC-BY-4.0", "library-plus-terms"]);
});

test("CREDITS.md carries the Meshy credit line and names every shipped file", () => {
  assert.ok(credits.includes(MESHY_CREDIT_LINE));
  for (const f of allFiles) assert.ok(credits.includes(f), f);
});

test("every held model either maps item ids or is listed as a world-prop fallback", () => {
  for (const a of MESHY19.filter((x) => x.role.kind === "held")) {
    const mapped = [...MESHY19_HELD.values()].some((v) => v.key === a.key);
    assert.equal(mapped !== MESHY19_HELD_FALLBACKS.includes(a.key), true, a.key);
  }
});

test("no hammer/crossbow item ids exist, so both ship as homestead fallback props", () => {
  assert.equal(MESHY19_HELD.size, 0);
  assert.deepEqual([...MESHY19_HELD_FALLBACKS].sort(), ["shared_tool_hammer_builder", "shared_weapon_crossbow_a"]);
});
