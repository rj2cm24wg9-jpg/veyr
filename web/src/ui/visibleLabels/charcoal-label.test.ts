import assert from "node:assert/strict";import test from "node:test";import {charcoalLabel} from "./charcoal-label.ts";
test("charcoal",()=>{assert.equal(charcoalLabel(0),"No charcoal");assert.equal(charcoalLabel(1),"1 lump of charcoal");assert.equal(charcoalLabel(7.9),"7 lumps of charcoal");assert.equal(charcoalLabel(-1),"No charcoal")});
