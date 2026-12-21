import assert from "node:assert/strict";import test from "node:test";import {alderLabel} from "./alder-label.ts";
test("alder-label",()=>{assert.equal(alderLabel(0),"No alders");assert.equal(alderLabel(1),"1 alder");assert.equal(alderLabel(3.9),"3 alders");assert.equal(alderLabel(-1),"No alders")});
