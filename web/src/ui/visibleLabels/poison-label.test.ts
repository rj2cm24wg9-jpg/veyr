import assert from "node:assert/strict";import test from "node:test";import {poisonLabel} from "./poison-label.ts";
test("poison",()=>{assert.equal(poisonLabel(0),"");assert.equal(poisonLabel(5),"Poisoned (5s)");assert.equal(poisonLabel(5.9),"Poisoned (5s)");assert.equal(poisonLabel(-2),"")});
