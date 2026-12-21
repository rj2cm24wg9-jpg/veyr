import assert from "node:assert/strict";import test from "node:test";import {xpProgressLabel} from "./xp-progress-label.ts";
test("xp",()=>{assert.equal(xpProgressLabel(7,250,1000),"Level 7 — 250 / 1000 XP (25%)");assert.equal(xpProgressLabel(1,0,100),"Level 1 — 0 / 100 XP (0%)");assert.equal(xpProgressLabel(3,500,100),"Level 3 — 100 / 100 XP (100%)")});
