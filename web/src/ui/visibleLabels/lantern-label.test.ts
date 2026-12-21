import assert from "node:assert/strict";import test from "node:test";import {lanternLabel} from "./lantern-label.ts";
test("lantern",()=>{assert.equal(lanternLabel(0),"Lantern out");assert.equal(lanternLabel(-3),"Lantern out");assert.equal(lanternLabel(12.1),"Lantern 13s left")});
