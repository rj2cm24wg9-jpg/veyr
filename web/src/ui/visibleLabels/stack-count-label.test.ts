import assert from "node:assert/strict";import test from "node:test";import {stackCountLabel} from "./stack-count-label.ts";
test("stack",()=>{assert.equal(stackCountLabel(1),"");assert.equal(stackCountLabel(12),"x12");assert.equal(stackCountLabel(0),"");assert.equal(stackCountLabel(3.9),"x3")});
