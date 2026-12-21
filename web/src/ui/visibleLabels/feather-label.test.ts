import assert from "node:assert/strict";import test from "node:test";import {featherLabel} from "./feather-label.ts";
test("feather-label",()=>{assert.equal(featherLabel(0),"No feathers");assert.equal(featherLabel(1),"1 feather");assert.equal(featherLabel(3.9),"3 feathers");assert.equal(featherLabel(-1),"No feathers")});
