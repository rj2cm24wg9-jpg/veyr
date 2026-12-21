import assert from "node:assert/strict";import test from "node:test";import { WEAPON_TIER_TABLE } from "./weapon-tier-table.ts";
test("weapon",()=>{const r=WEAPON_TIER_TABLE;assert.ok(r.length>=4);for(let i=0;i<r.length;i++){const x=r[i];assert.ok(x.id.startsWith("weapon_"));assert.ok(x.damage>0);assert.ok(x.swingSeconds>0);assert.equal(x.proposal,true);if(i)assert.ok(x.tier>r[i-1].tier)}});
