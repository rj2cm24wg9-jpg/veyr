import assert from "node:assert/strict";import test from "node:test";import {thirstLabel} from "./thirst-label.ts";
test("thirst",()=>{assert.equal(thirstLabel(100,100),"Thirst quenched");assert.equal(thirstLabel(50,100),"Thirst 50%");assert.equal(thirstLabel(15,100),"Thirst low");assert.equal(thirstLabel(0,100),"Parched");assert.equal(thirstLabel(5,0),"Thirst quenched")});
