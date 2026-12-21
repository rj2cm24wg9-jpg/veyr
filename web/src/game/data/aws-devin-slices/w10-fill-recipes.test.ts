import assert from "node:assert/strict";
import test from "node:test";
import { W10_FILL_RECIPES } from "./w10-fill-recipes.ts";
test("w10-fill-recipes proposal shape", () => { const r = W10_FILL_RECIPES; assert.ok(Array.isArray(r)&&r.length>=4);for(const x of r){assert.ok(x.id.startsWith("fill_recipe_"));assert.ok(x.outputId.startsWith("fill_"));assert.ok(x.inputs.length>=1);for(const i of x.inputs){assert.ok(i.itemId.length>0);assert.ok(Number.isInteger(i.qty)&&i.qty>0)}assert.ok(x.station.length>0);assert.equal(x.proposal,true)} });
