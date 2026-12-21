import assert from "node:assert/strict";import test from "node:test";import {bossHpLabel} from "./boss-hp-label.ts";
test("boss",()=>{assert.equal(bossHpLabel("Cookie",450,900),"Cookie — 450 / 900 (50%)");assert.equal(bossHpLabel("Cookie",0,900),"Cookie — 0 / 900 (0%)");assert.equal(bossHpLabel("Cookie",9999,900),"Cookie — 900 / 900 (100%)")});
