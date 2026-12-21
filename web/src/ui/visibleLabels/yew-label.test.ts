import assert from "node:assert/strict";import test from "node:test";import {yewLabel} from "./yew-label.ts";
test("yew-label",()=>{assert.equal(yewLabel(0),"No yews");assert.equal(yewLabel(1),"1 yew");assert.equal(yewLabel(3.9),"3 yews");assert.equal(yewLabel(-1),"No yews")});
