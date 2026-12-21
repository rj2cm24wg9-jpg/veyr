import assert from "node:assert/strict";import test from "node:test";import {berryLabel} from "./berry-label.ts";
test("berry-label",()=>{assert.equal(berryLabel(0),"No berries");assert.equal(berryLabel(1),"1 berry");assert.equal(berryLabel(3.9),"3 berries");assert.equal(berryLabel(-1),"No berries")});
