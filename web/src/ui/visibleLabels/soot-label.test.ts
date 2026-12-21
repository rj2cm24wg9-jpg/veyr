import assert from "node:assert/strict";import test from "node:test";import {sootLabel} from "./soot-label.ts";
test("soot-label",()=>{assert.equal(sootLabel(0),"No soot");assert.equal(sootLabel(1),"1 pile of soot");assert.equal(sootLabel(3.9),"3 piles of soot");assert.equal(sootLabel(-1),"No soot")});
