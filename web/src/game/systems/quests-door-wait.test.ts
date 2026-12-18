import assert from "node:assert/strict";
import { test } from "node:test";
import { PORTALS } from "../data/zones.ts";
import { doorWaitsOn } from "./quests.ts";

const flagOf = (id: string) => PORTALS.find((p) => p.id === id)!.flag!;

test("the stair down to the Wasteland waits on Finlay", () => {
  assert.deepEqual(doorWaitsOn(flagOf("keep_waste"), {}), { k: "boss", boss: "finlay" });
});

test("the Kingsroad door waits on the Green Gate, and the Gate on Cookie until she falls", () => {
  assert.deepEqual(doorWaitsOn(flagOf("over_kingdom"), {}), { k: "boss", boss: "cookie" });
  assert.deepEqual(doorWaitsOn(flagOf("over_kingdom"), { cookie: true }), { k: "flag", flag: "gate" });
});

test("the bone gate waits on its keeper's flag (the Confessor's fall opens it)", () => {
  assert.deepEqual(doorWaitsOn(flagOf("waste_citadel"), {}), { k: "flag", flag: "citadel_gate" });
});

test("the causeway waits on whoever takes The Causeway", () => {
  assert.deepEqual(doorWaitsOn(flagOf("kingdom_mire"), {}), { k: "quest", quest: "q_causeway" });
});

test("every flagged door names something it waits on", () => {
  for (const p of PORTALS.filter((d) => d.flag)) assert.ok(doorWaitsOn(p.flag!, {}), `${p.id} (${p.flag}) names nothing`);
});
