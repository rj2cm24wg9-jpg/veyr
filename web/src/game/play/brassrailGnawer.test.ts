import assert from "node:assert/strict";
import test from "node:test";
import { MOB_LOOT, MOB_SPAWNS } from "../data/world.ts";
import { BRASSRAIL_DASH, brassrailAttackIndex, isBrassrailGnawer } from "./brassrailGnawer.ts";

test("only the Weight Hall mouse gets the Gnawer rules", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind, , , zone]) => isBrassrailGnawer(kind, key, zone)),
    [["dm3", "mouse", 0, 46, "castle"]]);
  assert.equal(isBrassrailGnawer("mouse", "dm3", "over"), false);
  assert.equal(isBrassrailGnawer("soldier", "dm3", "castle"), false);
  assert.deepEqual(MOB_LOOT.mouse, []);
});

test("the Gnawer switches from nip to dash at half HP, inclusive", () => {
  assert.equal(brassrailAttackIndex(7, 12), 0);
  assert.equal(brassrailAttackIndex(6, 12), 1);
  assert.equal(brassrailAttackIndex(5, 12), 1);
});

test("phase two marks a straight dash that bypasses guard", () => {
  assert.equal(BRASSRAIL_DASH.shape, 2);
  assert.ok(BRASSRAIL_DASH.size > BRASSRAIL_DASH.width);
  assert.ok(BRASSRAIL_DASH.tell > 0.4);
  assert.ok(BRASSRAIL_DASH.lunge > 0);
  assert.notEqual(BRASSRAIL_DASH.color, 0xd9663a);
  assert.equal(BRASSRAIL_DASH.unblockable, true);
});
