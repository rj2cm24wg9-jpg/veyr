import assert from "node:assert/strict";import test from "node:test";import {formatDamageNumber,timeOfDayLabel} from "./damage-number.ts";
test("dmg",()=>{assert.equal(formatDamageNumber(42.6),"43");assert.equal(formatDamageNumber(42,true),"42!");assert.equal(formatDamageNumber(0),"0");assert.equal(formatDamageNumber(-5),"0")});
test("time",()=>{assert.equal(timeOfDayLabel(6),"Dawn");assert.equal(timeOfDayLabel(12),"Day");assert.equal(timeOfDayLabel(19),"Dusk");assert.equal(timeOfDayLabel(23),"Night");assert.equal(timeOfDayLabel(2),"Night")});
