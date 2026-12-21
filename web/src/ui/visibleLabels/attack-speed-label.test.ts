import assert from "node:assert/strict";import test from "node:test";import {attackSpeedLabel} from "./attack-speed-label.ts";
test("attack speed",()=>{assert.equal(attackSpeedLabel(1.5),"Attack speed 1.5/s");assert.equal(attackSpeedLabel(0),"Cannot attack");assert.equal(attackSpeedLabel(-2),"Cannot attack")});
