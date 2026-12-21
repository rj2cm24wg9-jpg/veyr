import assert from "node:assert/strict";import test from "node:test";import {birchLabel} from "./birch-label.ts";
test("birch-label",()=>{assert.equal(birchLabel(0),"No birches");assert.equal(birchLabel(1),"1 birch");assert.equal(birchLabel(3.9),"3 birches");assert.equal(birchLabel(-1),"No birches")});
