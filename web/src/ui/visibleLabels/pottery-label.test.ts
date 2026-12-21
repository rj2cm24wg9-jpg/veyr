import assert from "node:assert/strict";import test from "node:test";import {potteryLabel} from "./pottery-label.ts";
test("pottery",()=>{assert.equal(potteryLabel(0),"No pottery");assert.equal(potteryLabel(1),"1 pot");assert.equal(potteryLabel(3.9),"3 pots");assert.equal(potteryLabel(-1),"No pottery")});
