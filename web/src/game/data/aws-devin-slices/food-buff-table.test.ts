import assert from "node:assert/strict";import test from "node:test";import { FOOD_BUFF_TABLE } from "./food-buff-table.ts";
test("food",()=>{const r=FOOD_BUFF_TABLE;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("food_"));assert.ok(x.heal>0);assert.ok(x.buffSeconds>=0);assert.ok(x.tier>=1&&x.tier<=15);assert.equal(x.proposal,true)}});
