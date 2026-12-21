import assert from "node:assert/strict";import test from "node:test";import {partySizeLabel} from "./party-size-label.ts";
test("party size",()=>{assert.equal(partySizeLabel(1,4),"Party 1/4");assert.equal(partySizeLabel(4,4),"Party full");assert.equal(partySizeLabel(5,4),"Party full")});
