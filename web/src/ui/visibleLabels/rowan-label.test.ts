import assert from "node:assert/strict";import test from "node:test";import {rowanLabel} from "./rowan-label.ts";
test("rowan-label",()=>{assert.equal(rowanLabel(0),"No rowans");assert.equal(rowanLabel(1),"1 rowan");assert.equal(rowanLabel(3.9),"3 rowans");assert.equal(rowanLabel(-1),"No rowans")});
