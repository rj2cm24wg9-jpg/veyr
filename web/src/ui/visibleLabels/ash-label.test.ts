import assert from "node:assert/strict";import test from "node:test";import {ashLabel} from "./ash-label.ts";
test("ash-label",()=>{assert.equal(ashLabel(0),"No ash");assert.equal(ashLabel(1),"1 pile of ash");assert.equal(ashLabel(3.9),"3 piles of ash");assert.equal(ashLabel(-1),"No ash")});
