import assert from "node:assert/strict";import test from "node:test";import {pineLabel} from "./pine-label.ts";
test("pine-label",()=>{assert.equal(pineLabel(0),"No pines");assert.equal(pineLabel(1),"1 pine");assert.equal(pineLabel(3.9),"3 pines");assert.equal(pineLabel(-1),"No pines")});
