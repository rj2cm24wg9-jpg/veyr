import assert from "node:assert/strict";import test from "node:test";import {pitchLabel} from "./pitch-label.ts";
test("pitch-label",()=>{assert.equal(pitchLabel(0),"No pitch");assert.equal(pitchLabel(1),"1 pot of pitch");assert.equal(pitchLabel(3.9),"3 pots of pitch");assert.equal(pitchLabel(-1),"No pitch")});
