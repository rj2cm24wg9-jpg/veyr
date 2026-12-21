import assert from "node:assert/strict";import test from "node:test";import {acornLabel} from "./acorn-label.ts";
test("acorn-label",()=>{assert.equal(acornLabel(0),"No acorns");assert.equal(acornLabel(1),"1 acorn");assert.equal(acornLabel(3.9),"3 acorns");assert.equal(acornLabel(-1),"No acorns")});
