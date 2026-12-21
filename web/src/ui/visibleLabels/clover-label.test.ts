import assert from "node:assert/strict";import test from "node:test";import {cloverLabel} from "./clover-label.ts";
test("clover-label",()=>{assert.equal(cloverLabel(0),"No clover");assert.equal(cloverLabel(1),"1 clover patch");assert.equal(cloverLabel(3.9),"3 clover patches");assert.equal(cloverLabel(-1),"No clover")});
