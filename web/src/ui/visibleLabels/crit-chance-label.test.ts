import assert from "node:assert/strict";import test from "node:test";import {critChanceLabel} from "./crit-chance-label.ts";
test("crit",()=>{assert.equal(critChanceLabel(0),"Crit 0%");assert.equal(critChanceLabel(0.125),"Crit 12%");assert.equal(critChanceLabel(0.5),"Crit 50%");assert.equal(critChanceLabel(1.5),"Crit 100%");assert.equal(critChanceLabel(-0.2),"Crit 0%")});
