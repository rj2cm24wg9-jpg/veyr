import assert from "node:assert/strict";import test from "node:test";import {rootLabel} from "./root-label.ts";
test("root-label",()=>{assert.equal(rootLabel(0),"No roots");assert.equal(rootLabel(1),"1 root");assert.equal(rootLabel(3.9),"3 roots");assert.equal(rootLabel(-1),"No roots")});
