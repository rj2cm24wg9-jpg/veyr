import assert from "node:assert/strict";import test from "node:test";import {lifestealLabel} from "./lifesteal-label.ts";
test("ls",()=>{assert.equal(lifestealLabel(0),"No lifesteal");assert.equal(lifestealLabel(0.123),"Lifesteal 12%");assert.equal(lifestealLabel(1),"Lifesteal 100%")});
