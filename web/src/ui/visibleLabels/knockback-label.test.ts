import assert from "node:assert/strict";import test from "node:test";import {knockbackLabel} from "./knockback-label.ts";
test("kb",()=>{assert.equal(knockbackLabel(0),"No knockback");assert.equal(knockbackLabel(2.9),"Knockback 2");assert.equal(knockbackLabel(5),"Heavy knockback");assert.equal(knockbackLabel(-1),"No knockback")});
