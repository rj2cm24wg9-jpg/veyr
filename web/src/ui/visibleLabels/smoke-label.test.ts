import assert from "node:assert/strict";import test from "node:test";import {smokeLabel} from "./smoke-label.ts";
test("smoke",()=>{assert.equal(smokeLabel(true),"Chimney smoking");assert.equal(smokeLabel(false),"Chimney cold")});
