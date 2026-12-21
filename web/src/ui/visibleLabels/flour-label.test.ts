import assert from "node:assert/strict";import test from "node:test";import {flourLabel} from "./flour-label.ts";
test("flour",()=>{assert.equal(flourLabel(0),"No flour");assert.equal(flourLabel(1),"1 sack of flour");assert.equal(flourLabel(5.9),"5 sacks of flour");assert.equal(flourLabel(-1),"No flour")});
