import assert from "node:assert/strict";import test from "node:test";import {herbLabel} from "./herb-label.ts";
test("herb-label",()=>{assert.equal(herbLabel(0),"No herbs");assert.equal(herbLabel(1),"1 herb");assert.equal(herbLabel(3.9),"3 herbs");assert.equal(herbLabel(-1),"No herbs")});
