import assert from "node:assert/strict";import test from "node:test";import {speedLabel} from "./speed-label.ts";
test("speed",()=>{assert.equal(speedLabel(0),"0 km/h");assert.equal(speedLabel(5),"18 km/h");assert.equal(speedLabel(2.5),"9 km/h");assert.equal(speedLabel(-3),"0 km/h")});
