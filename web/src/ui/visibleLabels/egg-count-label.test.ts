import assert from "node:assert/strict";import test from "node:test";import {eggCountLabel} from "./egg-count-label.ts";
test("egg-count",()=>{assert.equal(eggCountLabel(0),"No eggs");assert.equal(eggCountLabel(1),"1 egg");assert.equal(eggCountLabel(6.9),"6 eggs")});
