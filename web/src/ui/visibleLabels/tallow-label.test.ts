import assert from "node:assert/strict";import test from "node:test";import {tallowLabel} from "./tallow-label.ts";
test("tallow-label",()=>{assert.equal(tallowLabel(0),"No tallow");assert.equal(tallowLabel(1),"1 block of tallow");assert.equal(tallowLabel(3.9),"3 blocks of tallow");assert.equal(tallowLabel(-1),"No tallow")});
