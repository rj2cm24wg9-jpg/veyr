import assert from "node:assert/strict";import test from "node:test";import {blockLabel} from "./block-label.ts";
test("block",()=>{assert.equal(blockLabel(0),"Cannot block");assert.equal(blockLabel(0.5),"Blocks 50% damage");assert.equal(blockLabel(1),"Blocks all damage");assert.equal(blockLabel(2),"Blocks all damage")});
