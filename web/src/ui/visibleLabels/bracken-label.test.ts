import assert from "node:assert/strict";import test from "node:test";import {brackenLabel} from "./bracken-label.ts";
test("bracken-label",()=>{assert.equal(brackenLabel(0),"No bracken");assert.equal(brackenLabel(1),"1 bracken frond");assert.equal(brackenLabel(3.9),"3 bracken fronds");assert.equal(brackenLabel(-1),"No bracken")});
