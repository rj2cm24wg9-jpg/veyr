import assert from "node:assert/strict";import test from "node:test";import {linenLabel} from "./linen-label.ts";
test("linen",()=>{assert.equal(linenLabel(0),"No linen");assert.equal(linenLabel(1),"1 bolt of linen");assert.equal(linenLabel(3.9),"3 bolts of linen");assert.equal(linenLabel(-1),"No linen")});
