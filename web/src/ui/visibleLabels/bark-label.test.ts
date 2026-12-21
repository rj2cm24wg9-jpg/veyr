import assert from "node:assert/strict";import test from "node:test";import {barkLabel} from "./bark-label.ts";
test("bark-label",()=>{assert.equal(barkLabel(0),"No bark");assert.equal(barkLabel(1),"1 strip of bark");assert.equal(barkLabel(3.9),"3 strips of bark");assert.equal(barkLabel(-1),"No bark")});
