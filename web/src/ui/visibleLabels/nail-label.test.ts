import assert from "node:assert/strict";import test from "node:test";import {nailLabel} from "./nail-label.ts";
test("nail",()=>{assert.equal(nailLabel(0),"No nails");assert.equal(nailLabel(1),"1 nail");assert.equal(nailLabel(12.9),"12 nails");assert.equal(nailLabel(-1),"No nails")});
