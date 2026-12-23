import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { Flashes } from "../engine/fx.ts";
import { BlowWatch, ROCK_SWING, minesRock, slashYaw, strikePeak } from "./peerblow.ts";
import { hitWindow } from "../engine/anim/markers.ts";
import { ITEMS } from "../content.ts";

test("a swing strikes once, at the moment the sender's lands", () => {
  const w = new BlowWatch();
  w.hear(5, "light1");
  assert.equal(w.strike(0.1, true), null);
  assert.equal(w.strike(hitWindow("light1", true).at, true), "light1");
  assert.equal(w.strike(0.9, true), null);
  w.hear(5, "light1"); // the same swing in the next packet
  assert.equal(w.strike(0.9, true), null);
  w.hear(6, "light1"); // the same move again is a new counter
  assert.equal(w.strike(0.9, true), "light1");
});

test("a swing that ended before a slow client reached its blow is still shown, once", () => {
  const w = new BlowWatch();
  w.hear(1, "cast");
  assert.equal(w.strike(0.05, false), null);
  w.hear(1, "none");
  assert.equal(w.strike(0.05, false), "cast");
  w.hear(1, "none");
  assert.equal(w.strike(1, false), null);
});

test("a blow cut short by another action, or by leaving view, never lands", () => {
  const w = new BlowWatch();
  w.hear(1, "heavy");
  w.hear(2, "hurt");
  assert.equal(w.strike(1, true), null);
  w.hear(3, "heavy");
  w.forget();
  assert.equal(w.strike(1, true), null);
  for (const a of ["none", "dodge", "charge", "gather", "dead", "talk"] as const) {
    w.hear(10 + a.length, a);
    assert.equal(w.strike(1, true), null, a);
  }
});

test("a flat slash lies in front of the one who swings, whichever way they face", () => {
  for (const yaw of [0, 0.8, Math.PI / 2, 2.5, Math.PI, -Math.PI / 2, -2]) {
    const root = new THREE.Group();
    new Flashes(root).arc(0, 0, 0, slashYaw(yaw), 1, false);
    const mid = new THREE.Vector3(1, 0, 0).applyEuler(root.children[0].rotation);
    assert.ok(mid.x * Math.sin(yaw) + mid.z * Math.cos(yaw) > 0.99, String(yaw));
  }
});

test("only a pick swung at rock is drawn as the overhead swing", () => {
  const pick = Object.values(ITEMS).find((d) => d.moveset?.includes("pick"))!.moveset;
  assert.ok(minesRock("gather", 0.7, pick));
  assert.ok(!minesRock("gather", 0.62, pick), "foraging");
  assert.ok(!minesRock("gather", 1.1, pick), "reviving");
  assert.ok(!minesRock("gather", 0.7, ITEMS.wpn_iron_sword.moveset));
  assert.ok(!minesRock("heavy", 0.7, pick));
  assert.equal(strikePeak("gather", true, true), hitWindow("gather.mine").at);
  assert.equal(strikePeak("gather", true, false), undefined);
  assert.equal(strikePeak("light3", true, false), hitWindow("light3", true).at);
});

test("the game still swings at rock for the length this reads it by", () => {
  const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
  const mined = [...game.matchAll(/startAction\("gather", ([\d.]+),[^\n]*\n\s*miningSwing = true/g)].map((m) => Number(m[1]));
  assert.ok(mined.length > 0);
  for (const s of mined) assert.equal(s, ROCK_SWING);
});
