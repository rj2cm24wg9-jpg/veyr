import assert from "node:assert/strict";import test from "node:test";import {flintLabel} from "./flint-label.ts";
test("flint-label",()=>{assert.equal(flintLabel(0),"No flint");assert.equal(flintLabel(1),"1 piece of flint");assert.equal(flintLabel(3.9),"3 pieces of flint");assert.equal(flintLabel(-1),"No flint")});
