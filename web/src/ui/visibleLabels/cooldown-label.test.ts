import assert from "node:assert/strict";import test from "node:test";import {cooldownLabel} from "./cooldown-label.ts";
test("cooldown",()=>{assert.equal(cooldownLabel(0),"Ready");assert.equal(cooldownLabel(-1),"Ready");assert.equal(cooldownLabel(0.4),"0.4s");assert.equal(cooldownLabel(9.96),"10.0s");assert.equal(cooldownLabel(65),"1m 05s");assert.equal(cooldownLabel(600),"10m 00s")});
