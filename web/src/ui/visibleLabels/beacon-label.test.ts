import assert from "node:assert/strict";import test from "node:test";import {beaconLabel} from "./beacon-label.ts";
test("beacon",()=>{assert.equal(beaconLabel(false,120),"Beacon dark");assert.equal(beaconLabel(true,120.9),"Beacon lit, 120m");assert.equal(beaconLabel(true,0),"Beacon lit, 0m")});
