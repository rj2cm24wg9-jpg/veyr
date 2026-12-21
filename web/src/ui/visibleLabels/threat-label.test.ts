import assert from "node:assert/strict";import test from "node:test";import {threatLabel} from "./threat-label.ts";
test("threat",()=>{assert.equal(threatLabel(0),"Safe");assert.equal(threatLabel(1),"Low threat");assert.equal(threatLabel(3),"Dangerous");assert.equal(threatLabel(5),"Deadly");assert.equal(threatLabel(9),"Deadly")});
