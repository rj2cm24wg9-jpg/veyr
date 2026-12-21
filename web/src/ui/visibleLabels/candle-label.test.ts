import assert from "node:assert/strict";import test from "node:test";import {candleLabel} from "./candle-label.ts";
test("candle",()=>{assert.equal(candleLabel(0),"No candles");assert.equal(candleLabel(1),"1 candle");assert.equal(candleLabel(8.9),"8 candles");assert.equal(candleLabel(-1),"No candles")});
