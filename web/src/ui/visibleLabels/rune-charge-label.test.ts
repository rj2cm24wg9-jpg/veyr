import assert from "node:assert/strict";import test from "node:test";import {runeChargeLabel} from "./rune-charge-label.ts";
test("rune",()=>{assert.equal(runeChargeLabel(0,5),"Rune spent");assert.equal(runeChargeLabel(3,5),"Rune 3/5 charges");assert.equal(runeChargeLabel(9,5),"Rune 5/5 charges")});
