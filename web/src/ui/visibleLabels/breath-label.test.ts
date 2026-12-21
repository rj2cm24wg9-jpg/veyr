import assert from "node:assert/strict";import test from "node:test";import {breathLabel} from "./breath-label.ts";
test("breath",()=>{assert.equal(breathLabel(100,100),"Breath full");assert.equal(breathLabel(50,100),"Breath 50%");assert.equal(breathLabel(20,100),"Breath low");assert.equal(breathLabel(0,100),"Drowning");assert.equal(breathLabel(5,0),"Breath full")});
