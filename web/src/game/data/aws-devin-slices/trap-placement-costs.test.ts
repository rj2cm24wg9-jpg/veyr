import assert from "node:assert/strict";import test from "node:test";import { TRAP_PLACEMENT_COSTS } from "./trap-placement-costs.ts";
test("trap",()=>{const r=TRAP_PLACEMENT_COSTS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("trap_"));assert.ok(x.materialId.length>0);assert.ok(Number.isInteger(x.qty)&&x.qty>0);assert.ok(x.damage>=0);assert.equal(x.proposal,true)}});
