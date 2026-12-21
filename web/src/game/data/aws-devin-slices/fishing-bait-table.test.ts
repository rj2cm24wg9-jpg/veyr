import assert from "node:assert/strict";import test from "node:test";import { FISHING_BAIT_TABLE } from "./fishing-bait-table.ts";
test("fishing-bait-table",()=>{const r=FISHING_BAIT_TABLE;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("bait_")&&x.attractBonus>=0&&x.tier>=1&&x.tier<=15);assert.equal(x.proposal,true)}});
