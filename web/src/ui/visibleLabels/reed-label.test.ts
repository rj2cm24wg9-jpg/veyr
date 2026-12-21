import assert from "node:assert/strict";import test from "node:test";import {reedLabel} from "./reed-label.ts";
test("reed-label",()=>{assert.equal(reedLabel(0),"No reeds");assert.equal(reedLabel(1),"1 reed");assert.equal(reedLabel(3.9),"3 reeds");assert.equal(reedLabel(-1),"No reeds")});
