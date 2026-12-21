import assert from "node:assert/strict";import test from "node:test";import {oakLabel} from "./oak-label.ts";
test("oak-label",()=>{assert.equal(oakLabel(0),"No oaks");assert.equal(oakLabel(1),"1 oak");assert.equal(oakLabel(3.9),"3 oaks");assert.equal(oakLabel(-1),"No oaks")});
