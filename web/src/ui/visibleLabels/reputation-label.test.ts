import assert from "node:assert/strict";import test from "node:test";import {reputationLabel} from "./reputation-label.ts";
test("rep",()=>{assert.equal(reputationLabel(80),"Honoured (80)");assert.equal(reputationLabel(30),"Trusted (30)");assert.equal(reputationLabel(0),"Neutral (0)");assert.equal(reputationLabel(-30),"Distrusted (-30)");assert.equal(reputationLabel(-80),"Reviled (-80)")});
