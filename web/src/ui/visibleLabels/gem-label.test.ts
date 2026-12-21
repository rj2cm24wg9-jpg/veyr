import assert from "node:assert/strict";import test from "node:test";import {gemLabel} from "./gem-label.ts";
test("gem-label",()=>{assert.equal(gemLabel(0),"No gems");assert.equal(gemLabel(1),"1 gem");assert.equal(gemLabel(3.9),"3 gems");assert.equal(gemLabel(-1),"No gems")});
