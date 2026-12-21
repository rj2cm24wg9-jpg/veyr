import assert from "node:assert/strict";import test from "node:test";import {quartzLabel} from "./quartz-label.ts";
test("quartz-label",()=>{assert.equal(quartzLabel(0),"No quartz");assert.equal(quartzLabel(1),"1 quartz crystal");assert.equal(quartzLabel(3.9),"3 quartz crystals");assert.equal(quartzLabel(-1),"No quartz")});
