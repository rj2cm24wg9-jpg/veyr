import assert from "node:assert/strict";import test from "node:test";import {cropGrowthLabel} from "./crop-growth-label.ts";
test("crop-growth",()=>{assert.equal(cropGrowthLabel(0),"Crop 0% grown");assert.equal(cropGrowthLabel(55.9),"Crop 55% grown");assert.equal(cropGrowthLabel(140),"Crop ready")});
