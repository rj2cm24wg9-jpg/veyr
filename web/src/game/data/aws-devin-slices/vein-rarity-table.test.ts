import assert from "node:assert/strict";import test from "node:test";import { VEIN_RARITY_TABLE } from "./vein-rarity-table.ts";
test("vein",()=>{const r=VEIN_RARITY_TABLE;assert.ok(r.length>=4);let s=0;for(const x of r){assert.ok(x.materialId.length>0);assert.ok(x.weight>0);s+=x.weight;assert.equal(x.proposal,true)}assert.ok(s>0)});
