import assert from "node:assert/strict";import test from "node:test";import {comboLabel} from "./combo-label.ts";
test("combo",()=>{assert.equal(comboLabel(0),"");assert.equal(comboLabel(1),"");assert.equal(comboLabel(2),"2 hit combo");assert.equal(comboLabel(7.9),"7 hit combo")});
