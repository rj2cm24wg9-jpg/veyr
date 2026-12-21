import assert from "node:assert/strict";import test from "node:test";import { ROPE_LADDER_COSTS } from "./rope-ladder-costs.ts";
test("rope-ladder-costs",()=>{const r=ROPE_LADDER_COSTS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("ladder_")&&Number.isInteger(x.qtyPerMetre)&&x.qtyPerMetre>0&&x.maxDepthMetres>0);assert.equal(x.proposal,true)}});
