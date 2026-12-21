import assert from "node:assert/strict";import test from "node:test";import {clayLabel} from "./clay-label.ts";
test("clay",()=>{assert.equal(clayLabel(0),"No clay");assert.equal(clayLabel(1),"1 lump of clay");assert.equal(clayLabel(3.9),"3 lumps of clay");assert.equal(clayLabel(-1),"No clay")});
