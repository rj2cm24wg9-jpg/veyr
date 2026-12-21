import assert from "node:assert/strict";import test from "node:test";import {bossPhaseLabel} from "./boss-phase-label.ts";
test("phase",()=>{assert.equal(bossPhaseLabel(1,3),"Phase 1 of 3");assert.equal(bossPhaseLabel(3,3),"Final phase");assert.equal(bossPhaseLabel(9,3),"Final phase");assert.equal(bossPhaseLabel(0,3),"Phase 1 of 3")});
