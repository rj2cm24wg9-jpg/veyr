import assert from "node:assert/strict";import test from "node:test";import {hayLabel} from "./hay-label.ts";
test("hay",()=>{assert.equal(hayLabel(0),"No hay");assert.equal(hayLabel(1),"1 bale of hay");assert.equal(hayLabel(9.9),"9 bales of hay")});
