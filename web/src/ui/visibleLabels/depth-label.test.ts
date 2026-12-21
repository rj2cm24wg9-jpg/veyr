import assert from "node:assert/strict";import test from "node:test";import {depthLabel} from "./depth-label.ts";
test("depth",()=>{assert.equal(depthLabel(0),"Surface");assert.equal(depthLabel(-12.6),"13m below");assert.equal(depthLabel(8),"8m above");assert.equal(depthLabel(-0.4),"Surface")});
