import assert from "node:assert/strict";import test from "node:test";import {leatherLabel} from "./leather-label.ts";
test("leather",()=>{assert.equal(leatherLabel(0),"No leather");assert.equal(leatherLabel(1),"1 hide of leather");assert.equal(leatherLabel(3.9),"3 hides of leather");assert.equal(leatherLabel(-1),"No leather")});
