import assert from "node:assert/strict";import test from "node:test";import {elmLabel} from "./elm-label.ts";
test("elm-label",()=>{assert.equal(elmLabel(0),"No elms");assert.equal(elmLabel(1),"1 elm");assert.equal(elmLabel(3.9),"3 elms");assert.equal(elmLabel(-1),"No elms")});
