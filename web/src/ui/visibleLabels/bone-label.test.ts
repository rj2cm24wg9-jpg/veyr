import assert from "node:assert/strict";import test from "node:test";import {boneLabel} from "./bone-label.ts";
test("bone-label",()=>{assert.equal(boneLabel(0),"No bones");assert.equal(boneLabel(1),"1 bone");assert.equal(boneLabel(3.9),"3 bones");assert.equal(boneLabel(-1),"No bones")});
