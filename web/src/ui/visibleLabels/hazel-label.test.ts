import assert from "node:assert/strict";import test from "node:test";import {hazelLabel} from "./hazel-label.ts";
test("hazel-label",()=>{assert.equal(hazelLabel(0),"No hazels");assert.equal(hazelLabel(1),"1 hazel");assert.equal(hazelLabel(3.9),"3 hazels");assert.equal(hazelLabel(-1),"No hazels")});
