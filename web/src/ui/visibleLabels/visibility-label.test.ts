import assert from "node:assert/strict";import test from "node:test";import {visibilityLabel} from "./visibility-label.ts";
test("visibility",()=>{assert.equal(visibilityLabel(5),"Blind");assert.equal(visibilityLabel(10),"Poor visibility");assert.equal(visibilityLabel(50),"Hazy");assert.equal(visibilityLabel(100),"Clear");assert.equal(visibilityLabel(-1),"Blind")});
