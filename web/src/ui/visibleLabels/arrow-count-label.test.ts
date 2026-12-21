import assert from "node:assert/strict";import test from "node:test";import {arrowCountLabel} from "./arrow-count-label.ts";
test("arrows",()=>{assert.equal(arrowCountLabel(0),"No arrows");assert.equal(arrowCountLabel(1),"1 arrow");assert.equal(arrowCountLabel(24),"24 arrows");assert.equal(arrowCountLabel(-2),"No arrows")});
