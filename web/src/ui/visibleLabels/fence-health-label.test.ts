import assert from "node:assert/strict";import test from "node:test";import {fenceHealthLabel} from "./fence-health-label.ts";
test("fence-health",()=>{assert.equal(fenceHealthLabel(0),"Fence broken");assert.equal(fenceHealthLabel(73.9),"Fence 73%");assert.equal(fenceHealthLabel(-5),"Fence broken")});
