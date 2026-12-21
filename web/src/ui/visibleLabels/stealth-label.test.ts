import assert from "node:assert/strict";import test from "node:test";import {stealthLabel} from "./stealth-label.ts";
test("stealth",()=>{assert.equal(stealthLabel(0),"Hidden");assert.equal(stealthLabel(0.4),"Hidden");assert.equal(stealthLabel(0.5),"Suspected");assert.equal(stealthLabel(0.99),"Suspected");assert.equal(stealthLabel(1),"Spotted");assert.equal(stealthLabel(2),"Spotted")});
