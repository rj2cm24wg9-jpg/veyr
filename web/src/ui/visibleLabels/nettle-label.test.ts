import assert from "node:assert/strict";import test from "node:test";import {nettleLabel} from "./nettle-label.ts";
test("nettle-label",()=>{assert.equal(nettleLabel(0),"No nettles");assert.equal(nettleLabel(1),"1 nettle");assert.equal(nettleLabel(3.9),"3 nettles");assert.equal(nettleLabel(-1),"No nettles")});
