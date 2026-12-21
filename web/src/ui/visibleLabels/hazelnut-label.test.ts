import assert from "node:assert/strict";import test from "node:test";import {hazelnutLabel} from "./hazelnut-label.ts";
test("hazelnut-label",()=>{assert.equal(hazelnutLabel(0),"No hazelnuts");assert.equal(hazelnutLabel(1),"1 hazelnut");assert.equal(hazelnutLabel(3.9),"3 hazelnuts");assert.equal(hazelnutLabel(-1),"No hazelnuts")});
