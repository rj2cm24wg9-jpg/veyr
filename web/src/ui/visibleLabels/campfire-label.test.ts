import assert from "node:assert/strict";import test from "node:test";import {campfireLabel} from "./campfire-label.ts";
test("campfire",()=>{assert.equal(campfireLabel(0),"Campfire out");assert.equal(campfireLabel(65.9),"Campfire 65s left");assert.equal(campfireLabel(-5),"Campfire out")});
