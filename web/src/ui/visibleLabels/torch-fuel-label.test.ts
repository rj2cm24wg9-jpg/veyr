import assert from "node:assert/strict";import test from "node:test";import {torchFuelLabel} from "./torch-fuel-label.ts";
test("torch",()=>{assert.equal(torchFuelLabel(0),"Torch out");assert.equal(torchFuelLabel(45),"Torch 45s");assert.equal(torchFuelLabel(125),"Torch 2m 5s");assert.equal(torchFuelLabel(120),"Torch 2m 0s");assert.equal(torchFuelLabel(-9),"Torch out")});
