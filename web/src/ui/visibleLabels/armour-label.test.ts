import assert from "node:assert/strict";import test from "node:test";import {armourLabel} from "./armour-label.ts";
test("armour",()=>{assert.equal(armourLabel(0),"Armour 0 (0% reduction)");assert.equal(armourLabel(25),"Armour 25 (20% reduction)");assert.equal(armourLabel(100),"Armour 100 (50% reduction)");assert.equal(armourLabel(-10),"Armour 0 (0% reduction)")});
