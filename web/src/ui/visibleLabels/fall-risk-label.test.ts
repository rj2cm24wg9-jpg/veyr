import assert from "node:assert/strict";import test from "node:test";import {fallRiskLabel} from "./fall-risk-label.ts";
test("fall",()=>{assert.equal(fallRiskLabel(2),"Safe drop");assert.equal(fallRiskLabel(3),"Risky drop");assert.equal(fallRiskLabel(8),"Dangerous drop");assert.equal(fallRiskLabel(15),"Deadly drop");assert.equal(fallRiskLabel(-1),"Safe drop")});
