import assert from "node:assert/strict";import test from "node:test";import {resinLabel} from "./resin-label.ts";
test("resin-label",()=>{assert.equal(resinLabel(0),"No resin");assert.equal(resinLabel(1),"1 lump of resin");assert.equal(resinLabel(3.9),"3 lumps of resin");assert.equal(resinLabel(-1),"No resin")});
