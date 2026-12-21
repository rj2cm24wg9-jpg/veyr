import assert from "node:assert/strict";import test from "node:test";import {cheeseLabel} from "./cheese-label.ts";
test("cheese",()=>{assert.equal(cheeseLabel(0),"No cheese");assert.equal(cheeseLabel(1),"1 wheel of cheese");assert.equal(cheeseLabel(4.9),"4 wheels of cheese");assert.equal(cheeseLabel(-2),"No cheese")});
