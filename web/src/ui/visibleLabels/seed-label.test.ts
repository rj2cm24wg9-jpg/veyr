import assert from "node:assert/strict";import test from "node:test";import {seedLabel} from "./seed-label.ts";
test("seed-label",()=>{assert.equal(seedLabel(0),"No seeds");assert.equal(seedLabel(1),"1 seed");assert.equal(seedLabel(3.9),"3 seeds");assert.equal(seedLabel(-1),"No seeds")});
