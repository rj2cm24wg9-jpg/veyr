import assert from "node:assert/strict";import test from "node:test";import {petHealthLabel} from "./pet-health-label.ts";
test("pet health",()=>{assert.equal(petHealthLabel(50,100),"Companion 50%");assert.equal(petHealthLabel(0,100),"Companion down");assert.equal(petHealthLabel(150,100),"Companion 100%")});
