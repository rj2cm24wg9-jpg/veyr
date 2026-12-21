import assert from "node:assert/strict";import test from "node:test";import {pingLabel} from "./ping-label.ts";
test("ping",()=>{assert.equal(pingLabel(42),"42 ms (good)");assert.equal(pingLabel(59.6),"60 ms (fair)");assert.equal(pingLabel(149),"149 ms (fair)");assert.equal(pingLabel(150),"150 ms (poor)");assert.equal(pingLabel(-5),"0 ms (good)")});
