import assert from "node:assert/strict";import test from "node:test";import {waxLabel} from "./wax-label.ts";
test("wax-label",()=>{assert.equal(waxLabel(0),"No wax");assert.equal(waxLabel(1),"1 block of wax");assert.equal(waxLabel(3.9),"3 blocks of wax");assert.equal(waxLabel(-1),"No wax")});
