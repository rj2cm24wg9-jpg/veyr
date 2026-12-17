import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../../data/items.ts";
import { BOSSES } from "../../data/bosses.ts";
import { LULLABY, ROOTBOUND, SOUL_HARVEST, uniqueKillHeal, uniqueOnHit } from "./uniques.ts";

test("Lullaby: Cookie's Blade leaves a foe dizzy on a fifth of blows, light or heavy", () => {
  assert.deepEqual(uniqueOnHit("wpn_cookie_blade", false, 0), { hold: 0.9, word: "Dizzy" });
  assert.deepEqual(uniqueOnHit("wpn_cookie_blade", true, 0.19), { hold: 0.9, word: "Dizzy" });
  assert.equal(uniqueOnHit("wpn_cookie_blade", false, 0.2), null);
  assert.equal(uniqueOnHit("wpn_cookie_blade", false, 0.99), null);
});

test("Rootbound: Bram's Maul roots on heavy swings only, and for longer than a mace's own stagger", () => {
  assert.deepEqual(uniqueOnHit("wpn_bram_maul", true, 0.39), { hold: 2.2, word: "Rooted" });
  assert.equal(uniqueOnHit("wpn_bram_maul", true, 0.4), null);
  assert.equal(uniqueOnHit("wpn_bram_maul", false, 0), null);
  // every mace heavy already staggers 1.4 s (Game.ts onMobHit); a root has to be worth more
  assert.ok(ROOTBOUND.hold > 1.4);
});

test("Soul Harvest: only the Grave King's Blade heals on a kill, by the number on its card", () => {
  assert.equal(uniqueKillHeal("wpn_grave_blade"), 12);
  assert.equal(uniqueKillHeal("wpn_steel_greatsword"), 0);
  assert.match(ITEMS.wpn_grave_blade.passive ?? "", new RegExp(`restores ${SOUL_HARVEST.heal} health`));
});

test("no other weapon procs", () => {
  for (const id of Object.keys(ITEMS)) {
    if (id === LULLABY.id || id === ROOTBOUND.id) continue;
    assert.equal(uniqueOnHit(id, true, 0), null, id);
    assert.equal(uniqueOnHit(id, false, 0), null, id);
  }
});

test("the three weapons are real boss rewards and their cards still name the rule", () => {
  const drops = new Set(Object.values(BOSSES).flatMap((b) => b.rewards.map(([id]) => id)));
  for (const [id, word] of [[LULLABY.id, "Lullaby"], [ROOTBOUND.id, "Rootbound"], [SOUL_HARVEST.id, "Soul Harvest"]] as const) {
    assert.ok(drops.has(id), `${id} drops from a boss`);
    assert.equal(ITEMS[id].rarity, "unique");
    assert.ok(ITEMS[id].passive?.startsWith(word), `${id} card names ${word}`);
  }
});
