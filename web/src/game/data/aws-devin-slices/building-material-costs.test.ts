import assert from "node:assert/strict";import test from "node:test";import { BUILDING_MATERIAL_COSTS } from "./building-material-costs.ts";
test("building",()=>{const r=BUILDING_MATERIAL_COSTS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("build_"));assert.ok(x.materialId.length>0);assert.ok(Number.isInteger(x.qtyPerPiece)&&x.qtyPerPiece>0);assert.equal(x.proposal,true)}});
