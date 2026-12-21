import assert from "node:assert/strict";import test from "node:test";import {sorrelLabel} from "./sorrel-label.ts";
test("sorrel-label",()=>{assert.equal(sorrelLabel(0),"No sorrel");assert.equal(sorrelLabel(1),"1 sorrel leaf");assert.equal(sorrelLabel(3.9),"3 sorrel leaves");assert.equal(sorrelLabel(-1),"No sorrel")});
