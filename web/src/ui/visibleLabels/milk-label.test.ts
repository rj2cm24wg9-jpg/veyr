import assert from "node:assert/strict";import test from "node:test";import {milkLabel} from "./milk-label.ts";
test("milk",()=>{assert.equal(milkLabel(0),"No milk");assert.equal(milkLabel(1),"1 litre of milk");assert.equal(milkLabel(3.7),"3 litres of milk")});
