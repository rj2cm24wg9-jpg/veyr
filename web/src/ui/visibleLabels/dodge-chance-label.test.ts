import assert from "node:assert/strict";import test from "node:test";import {dodgeChanceLabel} from "./dodge-chance-label.ts";
test("dodge",()=>{assert.equal(dodgeChanceLabel(0),"Dodge 0%");assert.equal(dodgeChanceLabel(0.259),"Dodge 25%");assert.equal(dodgeChanceLabel(1.4),"Dodge 100%");assert.equal(dodgeChanceLabel(-0.2),"Dodge 0%")});
