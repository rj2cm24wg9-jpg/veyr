import assert from "node:assert/strict";
import test from "node:test";
import { EXCAVATION_TOOL_TIERS } from "./excavation-tool-tiers.ts";
test("excavation-tool-tiers proposal shape", () => { const r = EXCAVATION_TOOL_TIERS; assert.ok(r.length>=4);for(let i=0;i<r.length;i++){const x=r[i];assert.ok(x.id.startsWith("tool_"));assert.ok(Number.isInteger(x.tier)&&x.tier>=1&&x.tier<=15);assert.ok(x.digSpeedMultiplier>0);assert.ok(x.durability>0);assert.equal(x.proposal,true);if(i>0){assert.ok(x.tier>r[i-1].tier);assert.ok(x.digSpeedMultiplier>r[i-1].digSpeedMultiplier)}} });
