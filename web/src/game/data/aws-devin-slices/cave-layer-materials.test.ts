import assert from "node:assert/strict";
import test from "node:test";
import { CAVE_LAYER_MATERIALS } from "./cave-layer-materials.ts";
test("cave-layer-materials proposal shape", () => { const r = CAVE_LAYER_MATERIALS; assert.equal(r.length,5);for(let i=0;i<5;i++){const x=r[i];assert.equal(x.depth,i+1);assert.ok(x.name.length>0);assert.ok(x.hardness>0);assert.equal(x.proposal,true);if(i>0)assert.ok(x.hardness>r[i-1].hardness)} });
