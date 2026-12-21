import assert from "node:assert/strict";import test from "node:test";import {cartLoadLabel} from "./cart-load-label.ts";
test("cart-load",()=>{assert.equal(cartLoadLabel(0,10),"Cart 0/10");assert.equal(cartLoadLabel(4.9,10),"Cart 4/10");assert.equal(cartLoadLabel(99,10),"Cart 10/10")});
