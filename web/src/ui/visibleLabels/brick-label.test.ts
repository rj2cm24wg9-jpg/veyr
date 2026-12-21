import assert from "node:assert/strict";import test from "node:test";import {brickLabel} from "./brick-label.ts";
test("brick",()=>{assert.equal(brickLabel(0),"No bricks");assert.equal(brickLabel(1),"1 brick");assert.equal(brickLabel(3.9),"3 bricks");assert.equal(brickLabel(-1),"No bricks")});
