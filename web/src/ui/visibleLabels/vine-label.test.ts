import assert from "node:assert/strict";import test from "node:test";import {vineLabel} from "./vine-label.ts";
test("vine-label",()=>{assert.equal(vineLabel(0),"No vines");assert.equal(vineLabel(1),"1 vine");assert.equal(vineLabel(3.9),"3 vines");assert.equal(vineLabel(-1),"No vines")});
