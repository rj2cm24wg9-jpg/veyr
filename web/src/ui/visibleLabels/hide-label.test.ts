import assert from "node:assert/strict";import test from "node:test";import {hideLabel} from "./hide-label.ts";
test("hide-label",()=>{assert.equal(hideLabel(0),"No hides");assert.equal(hideLabel(1),"1 hide");assert.equal(hideLabel(3.9),"3 hides");assert.equal(hideLabel(-1),"No hides")});
