import assert from "node:assert/strict";import test from "node:test";import {wellWaterLabel} from "./well-water-label.ts";
test("well-water",()=>{assert.equal(wellWaterLabel(0),"Well dry");assert.equal(wellWaterLabel(1),"1 litre in well");assert.equal(wellWaterLabel(7.9),"7 litres in well")});
