import assert from "node:assert/strict";import test from "node:test";import {brambleLabel} from "./bramble-label.ts";
test("bramble-label",()=>{assert.equal(brambleLabel(0),"No brambles");assert.equal(brambleLabel(1),"1 bramble");assert.equal(brambleLabel(3.9),"3 brambles");assert.equal(brambleLabel(-1),"No brambles")});
