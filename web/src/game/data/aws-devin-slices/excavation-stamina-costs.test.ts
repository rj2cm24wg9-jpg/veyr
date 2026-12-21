import assert from "node:assert/strict";import test from "node:test";import { EXCAVATION_STAMINA_COSTS } from "./excavation-stamina-costs.ts";
test("stamina",()=>{const r=EXCAVATION_STAMINA_COSTS;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("dig_"));assert.ok(x.materialId.length>0);assert.ok(x.staminaPerBlock>0);assert.ok(x.swingSeconds>0);assert.equal(x.proposal,true)}});
