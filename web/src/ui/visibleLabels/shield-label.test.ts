import assert from "node:assert/strict";import test from "node:test";import {shieldLabel} from "./shield-label.ts";
test("shield",()=>{assert.equal(shieldLabel(0),"Shield broken");assert.equal(shieldLabel(-3),"Shield broken");assert.equal(shieldLabel(12.6),"Shield 13");assert.equal(shieldLabel(100),"Shield 100")});
