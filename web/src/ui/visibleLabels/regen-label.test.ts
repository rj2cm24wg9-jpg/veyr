import assert from "node:assert/strict";import test from "node:test";import {regenLabel} from "./regen-label.ts";
test("regen",()=>{assert.equal(regenLabel(0),"No regeneration");assert.equal(regenLabel(1.5),"Regenerates 1.5 HP/s");assert.equal(regenLabel(-2),"Losing 2 HP/s")});
