import assert from "node:assert/strict";import test from "node:test";import {dayCountLabel} from "./day-count-label.ts";
test("day",()=>{assert.equal(dayCountLabel(1),"Day 1");assert.equal(dayCountLabel(7.9),"Day 7");assert.equal(dayCountLabel(0),"Day 1");assert.equal(dayCountLabel(-3),"Day 1")});
