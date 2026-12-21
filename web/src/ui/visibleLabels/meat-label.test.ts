import assert from "node:assert/strict";import test from "node:test";import {meatLabel} from "./meat-label.ts";
test("meat-label",()=>{assert.equal(meatLabel(0),"No meat");assert.equal(meatLabel(1),"1 cut of meat");assert.equal(meatLabel(3.9),"3 cuts of meat");assert.equal(meatLabel(-1),"No meat")});
