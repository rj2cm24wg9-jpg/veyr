import assert from "node:assert/strict";import test from "node:test";import {mountSpeedLabel} from "./mount-speed-label.ts";
test("mount speed",()=>{assert.equal(mountSpeedLabel(0),"Mount standing");assert.equal(mountSpeedLabel(8.4),"Mount 8 km/h");assert.equal(mountSpeedLabel(-1),"Mount standing")});
