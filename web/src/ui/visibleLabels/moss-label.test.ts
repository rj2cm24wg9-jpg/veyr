import assert from "node:assert/strict";import test from "node:test";import {mossLabel} from "./moss-label.ts";
test("moss-label",()=>{assert.equal(mossLabel(0),"No moss");assert.equal(mossLabel(1),"1 clump of moss");assert.equal(mossLabel(3.9),"3 clumps of moss");assert.equal(mossLabel(-1),"No moss")});
