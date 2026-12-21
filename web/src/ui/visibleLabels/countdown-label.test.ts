import assert from "node:assert/strict";import test from "node:test";import {countdownLabel} from "./countdown-label.ts";
test("countdown",()=>{assert.equal(countdownLabel(0),"0:00");assert.equal(countdownLabel(65),"1:05");assert.equal(countdownLabel(600),"10:00");assert.equal(countdownLabel(-5),"0:00");assert.equal(countdownLabel(59.9),"0:59")});
