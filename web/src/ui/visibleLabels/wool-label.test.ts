import assert from "node:assert/strict";import test from "node:test";import {woolLabel} from "./wool-label.ts";
test("wool",()=>{assert.equal(woolLabel(0),"No wool");assert.equal(woolLabel(1),"1 bale of wool");assert.equal(woolLabel(6.2),"6 bales of wool")});
