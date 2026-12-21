import assert from "node:assert/strict";import test from "node:test";import {stoneLabel} from "./stone-label.ts";
test("stone",()=>{assert.equal(stoneLabel(0),"No stone");assert.equal(stoneLabel(1),"1 block of stone");assert.equal(stoneLabel(3.9),"3 blocks of stone");assert.equal(stoneLabel(-1),"No stone")});
