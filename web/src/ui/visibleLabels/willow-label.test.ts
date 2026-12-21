import assert from "node:assert/strict";import test from "node:test";import {willowLabel} from "./willow-label.ts";
test("willow-label",()=>{assert.equal(willowLabel(0),"No willows");assert.equal(willowLabel(1),"1 willow");assert.equal(willowLabel(3.9),"3 willows");assert.equal(willowLabel(-1),"No willows")});
