import assert from "node:assert/strict";import test from "node:test";import { SEED_CROP_TABLE } from "./seed-crop-table.ts";
test("seed-crop-table",()=>{const r=SEED_CROP_TABLE;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("crop_")&&x.growMinutes>0&&x.yieldQty>0&&x.tier>=1&&x.tier<=15);assert.equal(x.proposal,true)}});
