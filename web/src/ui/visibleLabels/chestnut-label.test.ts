import assert from "node:assert/strict";import test from "node:test";import {chestnutLabel} from "./chestnut-label.ts";
test("chestnut-label",()=>{assert.equal(chestnutLabel(0),"No chestnuts");assert.equal(chestnutLabel(1),"1 chestnut");assert.equal(chestnutLabel(3.9),"3 chestnuts");assert.equal(chestnutLabel(-1),"No chestnuts")});
