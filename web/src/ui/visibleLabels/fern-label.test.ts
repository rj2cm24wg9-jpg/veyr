import assert from "node:assert/strict";import test from "node:test";import {fernLabel} from "./fern-label.ts";
test("fern-label",()=>{assert.equal(fernLabel(0),"No ferns");assert.equal(fernLabel(1),"1 fern");assert.equal(fernLabel(3.9),"3 ferns");assert.equal(fernLabel(-1),"No ferns")});
