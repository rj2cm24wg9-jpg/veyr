import assert from "node:assert/strict";import test from "node:test";import {trapLabel} from "./trap-label.ts";
test("trap",()=>{assert.equal(trapLabel(0),"No traps set");assert.equal(trapLabel(1),"1 trap set");assert.equal(trapLabel(3.9),"3 traps set")});
