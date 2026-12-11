import assert from "node:assert/strict";
import { test } from "node:test";
import { ENCOUNTERS, ENCOUNTERS_BY_ID } from "../data/encounters.ts";
import { dayRoll, encounterLabel, encounterVisible, isNightHour, tollOutcome, travellerOutcome, unmetEncounters, type EncounterCtx } from "./encounters.ts";

const ctx = (over: Partial<EncounterCtx> = {}): EncounterCtx => ({
  hour: 12,
  day: "2026-12-11",
  crowns: 0,
  count: () => 0,
  done: () => false,
  ...over,
});

test("encounters: six distinct encounters across five zones", () => {
  assert.equal(ENCOUNTERS.length, 6);
  assert.equal(new Set(ENCOUNTERS.map((e) => e.id)).size, 6);
  assert.equal(new Set(ENCOUNTERS.map((e) => e.zone)).size, 5);
  for (const e of ENCOUNTERS) {
    assert.ok(e.lines.length > 0, `${e.id} has lines`);
    assert.ok(e.label.length > 0, `${e.id} has a label`);
    assert.equal(ENCOUNTERS_BY_ID[e.id], e);
    for (const [item, n] of e.reward ?? []) {
      assert.ok(item.length > 0);
      assert.ok(n > 0);
    }
  }
  assert.equal(ENCOUNTERS_BY_ID.e_toll.toll, 25);
  assert.equal(ENCOUNTERS_BY_ID.e_traveller.need, "cons_bandage");
});

test("isNightHour matches the world's night (20:30 to 05:30)", () => {
  assert.equal(isNightHour(21), true);
  assert.equal(isNightHour(3), true);
  assert.equal(isNightHour(12), false);
  assert.equal(isNightHour(6), false);
  assert.equal(isNightHour(20.5), true);
  assert.equal(isNightHour(5.5), false);
});

test("dayRoll is deterministic for the same day and encounter, and varies across days", () => {
  assert.equal(dayRoll("2026-12-11", "e_pedlar"), dayRoll("2026-12-11", "e_pedlar"));
  const rolls = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"].map((d) => dayRoll(d, "e_pedlar") % 3);
  assert.ok(new Set(rolls).size > 1);
  assert.notEqual(dayRoll("2026-12-11", "e_pedlar"), dayRoll("2026-12-11", "e_cart"));
});

test("encounterVisible hides an encounter once it is met", () => {
  const c = ctx({ done: (id) => id === "e_cart" });
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_cart, c), false);
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_messenger, c), true);
});

test("encounterVisible shows the pilgrim only at night", () => {
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_pilgrim, ctx({ hour: 23 })), true);
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_pilgrim, ctx({ hour: 12 })), false);
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_pilgrim, ctx({ hour: 4 })), true);
});

test("encounterVisible shows ordinary encounters day or night", () => {
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_cart, ctx({ hour: 23 })), true);
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_cart, ctx({ hour: 12 })), true);
});

test("encounterVisible shows the pedlar only on his days", () => {
  // 2026-12-11 rolls 1 mod 3 for the pedlar, so he is away; 2026-12-12 rolls 0, so he is here
  assert.equal(dayRoll("2026-12-11", "e_pedlar") % 3, 1);
  assert.equal(dayRoll("2026-12-12", "e_pedlar") % 3, 0);
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_pedlar, ctx({ day: "2026-12-12" })), true);
  assert.equal(encounterVisible(ENCOUNTERS_BY_ID.e_pedlar, ctx({ day: "2026-12-11" })), false);
});

test("encounterLabel returns the prompt when visible and null when not", () => {
  assert.equal(encounterLabel(ENCOUNTERS_BY_ID.e_cart, ctx()), "Search the abandoned cart");
  assert.equal(encounterLabel(ENCOUNTERS_BY_ID.e_cart, ctx({ done: () => true })), null);
  assert.equal(encounterLabel(ENCOUNTERS_BY_ID.e_pilgrim, ctx({ hour: 12 })), null);
});

test("tollOutcome pays at exactly the toll and fights below it", () => {
  assert.equal(tollOutcome(25, 25), "pay");
  assert.equal(tollOutcome(100, 25), "pay");
  assert.equal(tollOutcome(24, 25), "fight");
  assert.equal(tollOutcome(0, 25), "fight");
});

test("travellerOutcome gives with a bandage and asks without one", () => {
  assert.equal(travellerOutcome(true), "give");
  assert.equal(travellerOutcome(false), "ask");
});

test("unmetEncounters lists what is still to meet, in definition order", () => {
  const c = ctx({ done: (id) => id === "e_cart" });
  const rest = unmetEncounters(c);
  assert.ok(!rest.map((e) => e.id).includes("e_cart"));
  assert.equal(rest[0].id, "e_traveller");
});

test("a met encounter is never listed, so no reward can be claimed twice", () => {
  const all = ENCOUNTERS.map((e) => e.id);
  const c = ctx({ done: (id) => all.includes(id) });
  assert.equal(unmetEncounters(c).length, 0);
});
