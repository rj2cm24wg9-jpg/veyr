import assert from "node:assert/strict";import test from "node:test";import {gateLabel} from "./gate-label.ts";
test("gate",()=>{assert.equal(gateLabel(true),"Gate open");assert.equal(gateLabel(false),"Gate closed")});
