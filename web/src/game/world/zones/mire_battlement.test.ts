import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readGlb } from "../../engine/glbInfo.ts";

const FILE = "shared_building_stone_bridge.glb";
const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const MODEL_PATH = at(`../../../../public/models/${FILE}`);
const REGISTER = at("../../../../../Docs/art/ASSET_REGISTER.csv");
const CREDITS = at("../../../../../CREDITS.md");
const ALLOWED_REQUIRED_EXT = ["KHR_texture_basisu", "EXT_meshopt_compression"];

test(`${FILE} exists and meets the shipped asset limits`, () => {
  assert.ok(existsSync(MODEL_PATH), MODEL_PATH);
  const asset = readGlb(MODEL_PATH);
  assert.ok(asset.tris <= 3000, `${asset.tris} tris`);
  assert.ok(asset.bytes < 1_000_000, `${asset.bytes} bytes`);
  assert.ok(asset.images.length > 0);
  for (const img of asset.images) {
    assert.equal(img.fmt, "ktx2");
    assert.notEqual(img.w, null);
    assert.notEqual(img.h, null);
    assert.ok(Math.max(img.w!, img.h!) <= 1024);
  }
  for (const ext of asset.extensionsRequired) assert.ok(ALLOWED_REQUIRED_EXT.includes(ext), ext);
});

test(`${FILE} is credited in the asset register and CREDITS.md`, () => {
  const rows = readFileSync(REGISTER, "utf8").split(/\r?\n/).filter((row) => row.includes(FILE));
  assert.equal(rows.length, 1);
  assert.ok(rows[0].includes(",CC-BY-4.0,"));
  assert.ok(rows[0].includes(",hero_prop,confirmed,"));
  assert.ok(rows[0].endsWith(",near"));
  assert.ok(readFileSync(CREDITS, "utf8").includes(FILE));
});
