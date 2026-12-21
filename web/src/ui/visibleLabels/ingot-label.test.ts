import assert from "node:assert/strict";import test from "node:test";import {ingotLabel} from "./ingot-label.ts";
test("ingot",()=>{assert.equal(ingotLabel(0),"No ingots");assert.equal(ingotLabel(1),"1 ingot");assert.equal(ingotLabel(3.9),"3 ingots");assert.equal(ingotLabel(-1),"No ingots")});
