import assert from "node:assert/strict";import test from "node:test";import { ARMOUR_TIER_TABLE } from "./armour-tier-table.ts";
test("armour",()=>{const r=ARMOUR_TIER_TABLE;assert.ok(r.length>=4);for(let i=0;i<r.length;i++){const x=r[i];assert.ok(x.id.startsWith("armour_"));assert.ok(x.defence>0);assert.ok(x.weight>0);assert.equal(x.proposal,true);if(i)assert.ok(x.tier>r[i-1].tier)}});
