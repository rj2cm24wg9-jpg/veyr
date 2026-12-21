import assert from "node:assert/strict";import test from "node:test";import {enchantLevelLabel} from "./enchant-level-label.ts";
test("enchant",()=>{assert.equal(enchantLevelLabel(0),"Not enchanted");assert.equal(enchantLevelLabel(3),"Enchanted +3");assert.equal(enchantLevelLabel(2.9),"Enchanted +2")});
