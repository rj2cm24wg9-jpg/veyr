import assert from "node:assert/strict";import test from "node:test";import {durabilityLabel} from "./durability-label.ts";
test("durability",()=>{assert.equal(durabilityLabel(75,100),"75%");assert.equal(durabilityLabel(0,100),"Broken");assert.equal(durabilityLabel(150,100),"100%");assert.equal(durabilityLabel(1,3),"33%");assert.equal(durabilityLabel(5,0),"Broken")});
