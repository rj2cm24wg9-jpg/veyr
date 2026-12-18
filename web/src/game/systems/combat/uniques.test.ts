import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../../data/items.ts";
import { BOSSES } from "../../data/bosses.ts";
import { FORGE_BLOW, LULLABY, QUICKNESS, ROOTBOUND, SOUL_HARVEST, SUNDER, UNDERTOW, uniqueKillHeal, uniqueOnHit } from "./uniques.ts";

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
    if (([FORGE_BLOW.id, UNDERTOW.id, SUNDER.id, QUICKNESS.id] as string[]).includes(id)) continue; // PROG-02, tested below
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

test("PROG-02's forged weapons do what their cards say, and nothing on the wrong swing", () => {
  assert.deepEqual(uniqueOnHit(FORGE_BLOW.id, true, 0.99), { hold: FORGE_BLOW.hold, word: "Staggered" }, "every heavy maul blow staggers");
  assert.equal(uniqueOnHit(FORGE_BLOW.id, false, 0), null);
  assert.deepEqual(uniqueOnHit(UNDERTOW.id, false, 0.24), { hold: UNDERTOW.hold, word: "Undertow" });
  assert.equal(uniqueOnHit(UNDERTOW.id, true, 0.25), null, "sometimes, not always");
  assert.deepEqual(uniqueOnHit(SUNDER.id, true, 0.99), { hold: SUNDER.hold, word: "Sundered" });
  assert.equal(uniqueOnHit(SUNDER.id, false, 0), null, "Sunder is a heavy swing's");
  assert.ok(uniqueOnHit(QUICKNESS.id, false, 0.33));
  assert.equal(uniqueOnHit(QUICKNESS.id, false, 0.34), null, "a third of hits");
  assert.equal(uniqueKillHeal(SUNDER.id), 8);
  assert.match(ITEMS[SUNDER.id].passive ?? "", new RegExp(`restores ${SUNDER.heal} health`));
  for (const [id, word] of [[FORGE_BLOW.id, "Forge-blow"], [UNDERTOW.id, "Undertow"], [SUNDER.id, "Sunder"], [QUICKNESS.id, "Quickness"]] as const) {
    assert.match(ITEMS[id].passive ?? "", new RegExp(word), id);
  }
  // a hold is shorter than Bram's root: forged weapons are good, a boss's unique is better
  for (const h of [FORGE_BLOW.hold, UNDERTOW.hold, SUNDER.hold, QUICKNESS.hold]) assert.ok(h < ROOTBOUND.hold);
});
