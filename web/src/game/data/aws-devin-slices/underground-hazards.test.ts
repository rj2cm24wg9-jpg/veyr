import assert from "node:assert/strict";import test from "node:test";import { UNDERGROUND_HAZARDS } from "./underground-hazards.ts";
test("hazards",()=>{const r=UNDERGROUND_HAZARDS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("hazard_"));assert.ok(x.minDepth>=1&&x.minDepth<=5);assert.ok(x.damagePerSecond>=0);assert.ok(x.telegraphSeconds>0);assert.equal(x.proposal,true)}});
