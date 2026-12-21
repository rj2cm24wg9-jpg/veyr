import assert from "node:assert/strict";
import test from "node:test";
import { PROTECTED_ANCHOR_TYPES } from "./terrain-anchor-types.ts";
test("terrain-anchor-types proposal shape", () => { const r = PROTECTED_ANCHOR_TYPES; assert.ok(r.length>=4);assert.ok(r.some(x=>x.blocksExcavation===true));for(const x of r){assert.ok(x.id.startsWith("anchor_"));assert.ok(x.radius>0);assert.equal(typeof x.blocksExcavation,"boolean");assert.equal(x.proposal,true)} });
