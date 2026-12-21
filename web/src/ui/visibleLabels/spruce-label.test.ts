import assert from "node:assert/strict";import test from "node:test";import {spruceLabel} from "./spruce-label.ts";
test("spruce-label",()=>{assert.equal(spruceLabel(0),"No spruces");assert.equal(spruceLabel(1),"1 spruce");assert.equal(spruceLabel(3.9),"3 spruces");assert.equal(spruceLabel(-1),"No spruces")});
