import assert from "node:assert/strict";import test from "node:test";import {hotbarLabel} from "./hotbar-label.ts";
test("hotbar",()=>{assert.equal(hotbarLabel(1,5),"Slot 1 of 5");assert.equal(hotbarLabel(0,5),"Slot 1 of 5");assert.equal(hotbarLabel(9,5),"Slot 5 of 5")});
