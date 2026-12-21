import assert from "node:assert/strict";import test from "node:test";import {thistleLabel} from "./thistle-label.ts";
test("thistle-label",()=>{assert.equal(thistleLabel(0),"No thistles");assert.equal(thistleLabel(1),"1 thistle");assert.equal(thistleLabel(3.9),"3 thistles");assert.equal(thistleLabel(-1),"No thistles")});
