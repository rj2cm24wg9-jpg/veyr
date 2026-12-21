import assert from "node:assert/strict";import test from "node:test";import {plankLabel} from "./plank-label.ts";
test("plank",()=>{assert.equal(plankLabel(0),"No planks");assert.equal(plankLabel(1),"1 plank");assert.equal(plankLabel(9.9),"9 planks");assert.equal(plankLabel(-1),"No planks")});
