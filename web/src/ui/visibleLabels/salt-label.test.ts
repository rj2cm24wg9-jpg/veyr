import assert from "node:assert/strict";import test from "node:test";import {saltLabel} from "./salt-label.ts";
test("salt",()=>{assert.equal(saltLabel(0),"No salt");assert.equal(saltLabel(1),"1 pinch of salt");assert.equal(saltLabel(6.9),"6 pinches of salt");assert.equal(saltLabel(-1),"No salt")});
