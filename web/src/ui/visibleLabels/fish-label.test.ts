import assert from "node:assert/strict";import test from "node:test";import {fishLabel} from "./fish-label.ts";
test("fish-label",()=>{assert.equal(fishLabel(0),"No fish");assert.equal(fishLabel(1),"1 fish");assert.equal(fishLabel(3.9),"3 fish");assert.equal(fishLabel(-1),"No fish")});
