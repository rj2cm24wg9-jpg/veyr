import assert from "node:assert/strict";import test from "node:test";import { ORE_TIER_TABLE } from "./ore-tier-table.ts";
test("ore-tier",()=>{const r=ORE_TIER_TABLE;assert.ok(r.length>=6);for(let i=0;i<r.length;i++){const x=r[i];assert.ok(x.id.startsWith("ore_"));assert.ok(x.tier>=1&&x.tier<=15);assert.ok(x.hardness>0);assert.equal(x.proposal,true);if(i>0)assert.ok(x.tier>r[i-1].tier)}});
