import assert from "node:assert/strict";import test from "node:test";import {levelLabel} from "./level-label.ts";
test("level",()=>{assert.equal(levelLabel(1),"Level 1");assert.equal(levelLabel(12.9),"Level 12");assert.equal(levelLabel(0),"Level 1");assert.equal(levelLabel(-4),"Level 1")});
