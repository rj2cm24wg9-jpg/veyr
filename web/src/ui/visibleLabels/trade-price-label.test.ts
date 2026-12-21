import assert from "node:assert/strict";import test from "node:test";import {tradePriceLabel} from "./trade-price-label.ts";
test("trade",()=>{assert.equal(tradePriceLabel(0),"Free");assert.equal(tradePriceLabel(1),"1 gold");assert.equal(tradePriceLabel(250),"250 gold");assert.equal(tradePriceLabel(-10),"Free")});
