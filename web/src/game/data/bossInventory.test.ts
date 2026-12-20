import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "./bosses.ts";
import { bossInventory } from "./bossInventory.ts";
import { ITEMS } from "./items.ts";
import { WORLD_FLAGS } from "./world.ts";
import { PORTALS } from "./zones.ts";

test("the current boss audit covers every arena and its approach route", () => {
  assert.deepEqual(Object.keys(bossInventory.arenaRoutes).sort(), Object.keys(BOSSES).sort());
  for (const [id, route] of Object.entries(bossInventory.arenaRoutes)) {
    let zone = "over";
    for (const portalId of route.portals) {
      const portal = PORTALS.find((entry) => entry.id === portalId);
      assert.ok(portal, portalId);
      assert.equal(portal.from, zone, portalId);
      assert.notEqual(portal.flag, BOSSES[id].flag, portalId);
      zone = portal.to;
    }
    assert.equal(zone, BOSSES[id].zone, id);
    for (const flag of route.arenaFlags) assert.ok(WORLD_FLAGS.some((rule) => rule.flag === flag), flag);
  }
  assert.deepEqual(bossInventory.arenas.filter(({ quests }) => !quests.length).map(({ boss }) => boss.id).sort(), ["bram", "stevie"]);
  assert.equal(PORTALS.find(({ id }) => id === "over_burger")?.flag, undefined);
});

test("the audit separates gatekeeper mob flags from arena victory flags", () => {
  assert.deepEqual(
    Object.fromEntries(bossInventory.miniBosses.filter(({ flags }) => flags.length).map(({ spawn, flags }) => [spawn, flags])),
    { dh: ["nursery"], knm: ["kennel_gate"], kk1: ["armoury"], wgc: ["citadel_gate"] },
  );
  for (const kind of bossInventory.miniBossKinds) assert.ok(bossInventory.miniBosses.some((mob) => mob.kind === kind), kind);
  for (const { drops, flags } of bossInventory.miniBosses) {
    assert.ok(drops.length > 0);
    for (const [id] of drops) assert.ok(ITEMS[id], id);
    for (const flag of flags) assert.ok(!bossInventory.arenas.some(({ boss }) => boss.flag === flag), flag);
  }
});
