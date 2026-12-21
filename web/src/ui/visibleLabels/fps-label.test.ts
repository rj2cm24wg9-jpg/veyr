import assert from "node:assert/strict";import test from "node:test";import {fpsLabel} from "./fps-label.ts";
test("fps",()=>{assert.equal(fpsLabel(60.4),"60 FPS");assert.equal(fpsLabel(29.9),"29 FPS");assert.equal(fpsLabel(-1),"0 FPS")});
