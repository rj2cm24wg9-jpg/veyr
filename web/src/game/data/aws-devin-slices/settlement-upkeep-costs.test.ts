import assert from "node:assert/strict";import test from "node:test";import { SETTLEMENT_UPKEEP_COSTS } from "./settlement-upkeep-costs.ts";
test("upkeep",()=>{const r=SETTLEMENT_UPKEEP_COSTS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("upkeep_"));assert.ok(x.materialId.length>0);assert.ok(Number.isInteger(x.qtyPerDay)&&x.qtyPerDay>0);assert.equal(x.proposal,true)}});
