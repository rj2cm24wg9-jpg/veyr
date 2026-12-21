import assert from "node:assert/strict";import test from "node:test";import {shellLabel} from "./shell-label.ts";
test("shell-label",()=>{assert.equal(shellLabel(0),"No shells");assert.equal(shellLabel(1),"1 shell");assert.equal(shellLabel(3.9),"3 shells");assert.equal(shellLabel(-1),"No shells")});
