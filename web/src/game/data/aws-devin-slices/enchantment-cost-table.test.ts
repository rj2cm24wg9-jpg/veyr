import assert from "node:assert/strict";import test from "node:test";import { ENCHANTMENT_COST_TABLE } from "./enchantment-cost-table.ts";
test("enchantment-cost-table",()=>{const r=ENCHANTMENT_COST_TABLE;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("enchant_")&&x.tier>=1&&x.tier<=15&&x.essenceQty>0);assert.equal(x.proposal,true)}});
