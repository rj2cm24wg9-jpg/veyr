import assert from "node:assert/strict";import test from "node:test";import {distanceLabel} from "./distance-label.ts";
test("dist",()=>{assert.equal(distanceLabel(42),"42 m");assert.equal(distanceLabel(0),"0 m");assert.equal(distanceLabel(-3),"0 m");assert.equal(distanceLabel(1200),"1.2 km");assert.equal(distanceLabel(2000),"2.0 km")});
