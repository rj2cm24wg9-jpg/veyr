import assert from "node:assert/strict";import test from "node:test";import {firewoodLabel} from "./firewood-label.ts";
test("firewood",()=>{assert.equal(firewoodLabel(0),"No firewood");assert.equal(firewoodLabel(1),"1 log");assert.equal(firewoodLabel(12.5),"12 logs")});
