import assert from "node:assert/strict";import test from "node:test";import {repairCostLabel} from "./repair-cost-label.ts";
test("repair",()=>{assert.equal(repairCostLabel(0),"No repair needed");assert.equal(repairCostLabel(35),"Repair: 35 gold");assert.equal(repairCostLabel(12.2),"Repair: 13 gold");assert.equal(repairCostLabel(-5),"No repair needed")});
