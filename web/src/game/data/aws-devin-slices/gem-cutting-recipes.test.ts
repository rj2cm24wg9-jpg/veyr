import assert from "node:assert/strict";import test from "node:test";import { GEM_CUTTING_RECIPES } from "./gem-cutting-recipes.ts";
test("gem-cutting-recipes",()=>{const r=GEM_CUTTING_RECIPES;assert.ok(r.length>=4);for(const x of r){assert.ok(x.id.startsWith("gemcut_")&&x.inputId.length>0&&x.outputId.length>0&&x.seconds>0);assert.equal(x.proposal,true)}});
