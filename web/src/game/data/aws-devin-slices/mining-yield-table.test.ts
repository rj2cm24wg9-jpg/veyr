import assert from "node:assert/strict";
import test from "node:test";
import { MINING_YIELD_TABLE } from "./mining-yield-table.ts";
test("mining-yield-table proposal shape", () => { const r = MINING_YIELD_TABLE; assert.ok(r.length>=4);for(const x of r){assert.ok(x.materialId.length>0);assert.ok(x.baseYield>0);assert.ok(x.bonusChance>=0&&x.bonusChance<=1);assert.equal(x.proposal,true)} });
