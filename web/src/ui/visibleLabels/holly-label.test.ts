import assert from "node:assert/strict";import test from "node:test";import {hollyLabel} from "./holly-label.ts";
test("holly-label",()=>{assert.equal(hollyLabel(0),"No hollies");assert.equal(hollyLabel(1),"1 holly");assert.equal(hollyLabel(3.9),"3 hollies");assert.equal(hollyLabel(-1),"No hollies")});
