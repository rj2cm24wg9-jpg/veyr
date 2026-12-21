import assert from "node:assert/strict";import test from "node:test";import {inventorySlotsLabel} from "./inventory-slots-label.ts";
test("inv",()=>{assert.equal(inventorySlotsLabel(3,10),"Pack 3/10");assert.equal(inventorySlotsLabel(10,10),"Pack full");assert.equal(inventorySlotsLabel(12,10),"Pack full");assert.equal(inventorySlotsLabel(0,0),"Pack full")});
