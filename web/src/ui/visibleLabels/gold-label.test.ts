import assert from "node:assert/strict";import test from "node:test";import {goldLabel} from "./gold-label.ts";
test("gold",()=>{assert.equal(goldLabel(0),"0 gold");assert.equal(goldLabel(999),"999 gold");assert.equal(goldLabel(1234),"1,234 gold");assert.equal(goldLabel(1234567),"1,234,567 gold");assert.equal(goldLabel(-50),"0 gold")});
