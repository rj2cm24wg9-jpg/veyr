/**
 * E01 – Equipment ID integrity tests.
 *
 * Validates referential integrity across every exported data structure in
 * items.ts: ITEMS, BASE_ITEMS, PLAY_ITEMS, RECIPES, BASE_RECIPES,
 * DESCRIPTIONS, MODIFIERS, SET_BONUS.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ITEMS,
  BASE_ITEMS,
  PLAY_ITEMS,
  RECIPES,
  BASE_RECIPES,
  DESCRIPTIONS,
  MODIFIERS,
  SET_BONUS,
  RARITY_COLOR,
} from "./items.ts";

// ---------------------------------------------------------------------------
// 1. ITEMS / BASE_ITEMS / PLAY_ITEMS key-id consistency & uniqueness
// ---------------------------------------------------------------------------

describe("ITEMS key-id consistency", () => {
  it("every key equals its def.id", () => {
    for (const [key, def] of Object.entries(ITEMS)) {
      assert.equal(key, def.id, `ITEMS key "${key}" !== def.id "${def.id}"`);
    }
  });
});

describe("BASE_ITEMS uniqueness", () => {
  it("ids are unique across the BASE_ITEMS array", () => {
    const seen = new Set<string>();
    for (const def of BASE_ITEMS) {
      assert.ok(!seen.has(def.id), `duplicate BASE_ITEMS id "${def.id}"`);
      seen.add(def.id);
    }
  });
});

describe("PLAY_ITEMS key-id consistency", () => {
  it("every key equals its def.id", () => {
    for (const [key, def] of Object.entries(PLAY_ITEMS)) {
      assert.equal(key, def.id, `PLAY_ITEMS key "${key}" !== def.id "${def.id}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. RECIPES & BASE_RECIPES referential integrity and uniqueness
// ---------------------------------------------------------------------------

describe("RECIPES integrity", () => {
  it("every recipe out exists in PLAY_ITEMS", () => {
    for (const r of RECIPES) {
      assert.ok(r.out in PLAY_ITEMS, `RECIPES "${r.id}" out "${r.out}" not in PLAY_ITEMS`);
    }
  });

  it("every recipe input id exists in PLAY_ITEMS with positive count", () => {
    for (const r of RECIPES) {
      for (const inp of r.inputs) {
        assert.ok(inp.id in PLAY_ITEMS, `RECIPES "${r.id}" input "${inp.id}" not in PLAY_ITEMS`);
        assert.ok(inp.n > 0, `RECIPES "${r.id}" input "${inp.id}" has non-positive count ${inp.n}`);
      }
    }
  });
});

describe("BASE_RECIPES integrity", () => {
  it("every recipe out exists in PLAY_ITEMS", () => {
    for (const r of BASE_RECIPES) {
      assert.ok(r.out in PLAY_ITEMS, `BASE_RECIPES "${r.id}" out "${r.out}" not in PLAY_ITEMS`);
    }
  });

  it("every recipe input id exists in PLAY_ITEMS with positive count", () => {
    for (const r of BASE_RECIPES) {
      for (const inp of r.inputs) {
        assert.ok(inp.id in PLAY_ITEMS, `BASE_RECIPES "${r.id}" input "${inp.id}" not in PLAY_ITEMS`);
        assert.ok(inp.n > 0, `BASE_RECIPES "${r.id}" input "${inp.id}" has non-positive count ${inp.n}`);
      }
    }
  });
});

describe("recipe id uniqueness across RECIPES and BASE_RECIPES", () => {
  it("no duplicate ids", () => {
    const seen = new Set<string>();
    for (const r of RECIPES) {
      assert.ok(!seen.has(r.id), `duplicate recipe id "${r.id}" in RECIPES`);
      seen.add(r.id);
    }
    for (const r of BASE_RECIPES) {
      assert.ok(!seen.has(r.id), `duplicate recipe id "${r.id}" across RECIPES/BASE_RECIPES`);
      seen.add(r.id);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. DESCRIPTIONS keys exist in PLAY_ITEMS
// ---------------------------------------------------------------------------

describe("DESCRIPTIONS integrity", () => {
  it("every key exists in PLAY_ITEMS", () => {
    for (const key of Object.keys(DESCRIPTIONS)) {
      assert.ok(key in PLAY_ITEMS, `DESCRIPTIONS key "${key}" not in PLAY_ITEMS`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. MODIFIERS key-id consistency & cost item ids
// ---------------------------------------------------------------------------

describe("MODIFIERS integrity", () => {
  it("every key equals its def.id", () => {
    for (const [key, def] of Object.entries(MODIFIERS)) {
      assert.equal(key, def.id, `MODIFIERS key "${key}" !== def.id "${def.id}"`);
    }
  });

  it("every cost item id exists in PLAY_ITEMS", () => {
    for (const [key, def] of Object.entries(MODIFIERS)) {
      for (const [itemId] of def.cost) {
        assert.ok(itemId in PLAY_ITEMS, `MODIFIERS "${key}" cost item "${itemId}" not in PLAY_ITEMS`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 5. Item set fields reference SET_BONUS
// ---------------------------------------------------------------------------

describe("item set references", () => {
  it("every item with a set field references a key in SET_BONUS", () => {
    for (const [id, def] of Object.entries(PLAY_ITEMS)) {
      if (def.set) {
        assert.ok(def.set in SET_BONUS, `item "${id}" set "${def.set}" not in SET_BONUS`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 6. No silent shadowing, no duplicate display names
// ---------------------------------------------------------------------------

describe("ITEMS and BASE_ITEMS do not shadow each other", () => {
  it("no BASE_ITEMS id also exists in ITEMS (PLAY_ITEMS would silently overwrite it)", () => {
    for (const def of BASE_ITEMS) {
      assert.ok(!(def.id in ITEMS), `BASE_ITEMS id "${def.id}" also in ITEMS`);
    }
  });

  it("PLAY_ITEMS holds every ITEMS and BASE_ITEMS entry", () => {
    assert.equal(
      Object.keys(PLAY_ITEMS).length,
      Object.keys(ITEMS).length + BASE_ITEMS.length,
    );
  });

  it("display names are unique across PLAY_ITEMS", () => {
    const seen = new Map<string, string>();
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.ok(!seen.has(def.name), `name "${def.name}" used by both "${seen.get(def.name)}" and "${def.id}"`);
      seen.set(def.name, def.id);
    }
  });
});

// ---------------------------------------------------------------------------
// 7. Every item reads properly in the bag
// ---------------------------------------------------------------------------

describe("DESCRIPTIONS coverage", () => {
  it("every PLAY_ITEMS entry has a non-empty description", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.ok(DESCRIPTIONS[def.id]?.trim(), `item "${def.id}" has no description`);
    }
  });

  it("a description that states a heal or defence number states the real one", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      const desc = DESCRIPTIONS[def.id] ?? "";
      const heal = desc.match(/Restores (\d+) health/);
      if (heal) assert.equal(Number(heal[1]), def.heal, `"${def.id}" description heal ${heal[1]} !== ${def.heal}`);
      const defence = desc.match(/\+(\d+) defence/);
      if (defence) assert.equal(Number(defence[1]), def.defence, `"${def.id}" description defence ${defence[1]} !== ${def.defence}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 8. Item field sanity by kind
// ---------------------------------------------------------------------------

describe("item field sanity", () => {
  it("stack, tier, value and rarity are in range for every item", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.ok(def.name.trim(), `item "${def.id}" has an empty name`);
      assert.ok(Number.isInteger(def.stack) && def.stack >= 1, `"${def.id}" stack ${def.stack}`);
      assert.ok(def.tier >= 0 && def.tier <= 7, `"${def.id}" tier ${def.tier} outside 0-7`);
      assert.ok(def.value >= 0, `"${def.id}" value ${def.value}`);
      assert.ok(def.rarity in RARITY_COLOR, `"${def.id}" rarity "${def.rarity}" has no colour`);
      if (def.soulbound) assert.equal(def.value, 0, `soulbound "${def.id}" must not have a shop value`);
    }
  });

  it("weapons can actually be swung", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "weapon") continue;
      assert.equal(def.slot, "main", `weapon "${def.id}" slot "${def.slot}"`);
      assert.ok(def.family, `weapon "${def.id}" has no family`);
      assert.ok(def.moveset, `weapon "${def.id}" has no moveset`);
      assert.ok(def.damage > 0 && def.range > 0, `weapon "${def.id}" damage/range not positive`);
      assert.ok(def.stamLight > 0 && def.stamHeavy >= def.stamLight, `weapon "${def.id}" stamina costs`);
    }
  });

  it("armour equips somewhere, consumables heal, materials do not equip", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind === "armour" || def.kind === "trinket") assert.notEqual(def.slot, "none", `"${def.id}" cannot be equipped`);
      if (def.kind === "consumable") assert.ok(def.heal > 0, `consumable "${def.id}" heals ${def.heal}`);
      if (def.kind === "mat") assert.equal(def.slot, "none", `material "${def.id}" has slot "${def.slot}"`);
      if (def.element === "fire") assert.equal(def.kind, "weapon", `fire element on non-weapon "${def.id}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// 9. Recipe shape and graph
// ---------------------------------------------------------------------------

describe("recipe shape", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("inputs are non-empty, distinct and never the output itself", () => {
    for (const r of all) {
      assert.ok(r.inputs.length > 0, `recipe "${r.id}" has no inputs`);
      const ids = r.inputs.map((i) => i.id);
      assert.equal(new Set(ids).size, ids.length, `recipe "${r.id}" lists an input twice`);
      assert.ok(!ids.includes(r.out), `recipe "${r.id}" consumes its own output`);
    }
  });

  it("output count and unlock level are sane, and the output fits in one stack", () => {
    for (const r of all) {
      const n = r.n ?? 1;
      assert.ok(Number.isInteger(n) && n >= 1, `recipe "${r.id}" out count ${r.n}`);
      assert.ok(n <= PLAY_ITEMS[r.out].stack, `recipe "${r.id}" makes ${n} of "${r.out}", stack is ${PLAY_ITEMS[r.out].stack}`);
      if (r.level !== undefined) {
        assert.ok(Number.isInteger(r.level) && r.level >= 1, `recipe "${r.id}" level ${r.level}`);
      }
    }
  });

  it("recipe name matches the output item name (charcoal is the one deliberate exception)", () => {
    for (const r of all) {
      if (r.id === "recipe_home_charcoal") continue;
      assert.equal(r.name, PLAY_ITEMS[r.out].name, `recipe "${r.id}" name "${r.name}" !== output name "${PLAY_ITEMS[r.out].name}"`);
    }
  });

  it("the recipe graph is acyclic: no output can be crafted, however indirectly, from itself", () => {
    const producers = new Map<string, typeof all>();
    for (const r of all) producers.set(r.out, [...(producers.get(r.out) ?? []), r]);
    const reaches = (from: string, target: string, seen: Set<string>): boolean => {
      if (from === target) return true;
      if (seen.has(from)) return false;
      seen.add(from);
      return (producers.get(from) ?? []).some((r) => r.inputs.some((i) => reaches(i.id, target, seen)));
    };
    for (const r of all) {
      for (const inp of r.inputs) {
        assert.ok(!reaches(inp.id, r.out, new Set()), `recipe "${r.id}" is part of a crafting cycle via "${inp.id}"`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 10. Set bonuses and modifier costs
// ---------------------------------------------------------------------------

describe("SET_BONUS and MODIFIERS detail", () => {
  it("each set bonus's piece count matches the pieces that exist", () => {
    for (const [key, bonus] of Object.entries(SET_BONUS)) {
      const pieces = Object.values(PLAY_ITEMS).filter((d) => d.set === key);
      assert.equal(pieces.length, bonus.pieces, `set "${key}" claims ${bonus.pieces} pieces, ${pieces.length} exist`);
      assert.ok(bonus.name.trim() && bonus.text.trim(), `set "${key}" has empty name/text`);
    }
  });

  it("modifier costs are positive and every modifier says what it does", () => {
    for (const mod of Object.values(MODIFIERS)) {
      assert.ok(mod.name.trim() && mod.text.trim(), `modifier "${mod.id}" has empty name/text`);
      assert.ok(mod.cost.length > 0, `modifier "${mod.id}" is free`);
      for (const [itemId, n] of mod.cost) {
        assert.ok(Number.isInteger(n) && n > 0, `modifier "${mod.id}" cost ${itemId} x${n}`);
      }
    }
  });

  it("moddedName prefixes, suffixes and passes through unknown modifiers", async () => {
    const { moddedName } = await import("./items.ts");
    assert.equal(moddedName("Iron Sword", "keen"), "Keen Iron Sword");
    assert.equal(moddedName("Leather Boots", "fleet"), "Leather Boots of the Fleet");
    assert.equal(moddedName("Iron Sword", null), "Iron Sword");
    assert.equal(moddedName("Iron Sword", "no_such_mod"), "Iron Sword");
  });
});

// ---------------------------------------------------------------------------
// 11. Every recipe can actually be crafted somewhere
// ---------------------------------------------------------------------------

describe("recipes have a station to craft at", () => {
  it("every town recipe station kind is placed in the world (hand needs no placement)", async () => {
    const { STATIONS, STATION_NAMES } = await import("./zones.ts");
    const placed = new Set(STATIONS.map((s) => s.kind));
    for (const kind of Object.keys(STATION_NAMES)) {
      if (kind === "hand") continue;
      assert.ok(placed.has(kind as never), `station kind "${kind}" is named but never placed`);
    }
    for (const r of RECIPES) {
      if (r.station === "hand") continue;
      assert.ok(placed.has(r.station), `recipe "${r.id}" needs a "${r.station}" station, none is placed`);
    }
  });

  it("every placed station kind offers at least one recipe", async () => {
    const { STATIONS } = await import("./zones.ts");
    for (const s of STATIONS) {
      assert.ok(
        RECIPES.some((r) => r.station === s.kind),
        `station "${s.id}" (${s.kind}) is placed but no recipe uses it`,
      );
    }
  });

  it("every homestead station is worth building: a tier-1 recipe from the day it stands", async () => {
    const { BASE_STATIONS } = await import("./base-stations.ts");
    for (const station of Object.keys(BASE_STATIONS)) {
      assert.ok(
        BASE_RECIPES.some((r) => r.station === station && r.stationTier === 1),
        `homestead station "${station}" has no tier-1 recipe`,
      );
    }
    for (const r of BASE_RECIPES) {
      assert.ok(r.station in BASE_STATIONS, `recipe "${r.id}" station "${r.station}" is not a homestead station`);
      assert.ok(r.stationTier === 1 || r.stationTier === 2, `recipe "${r.id}" stationTier ${r.stationTier}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 12. Kind-exclusive stats, stacking and shield identity
// ---------------------------------------------------------------------------

describe("kind-exclusive stats", () => {
  it("only weapons deal damage, only armour defends, only consumables heal", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "weapon") assert.equal(def.damage, 0, `"${def.id}" (${def.kind}) has damage ${def.damage}`);
      if (def.kind !== "armour") assert.equal(def.defence, 0, `"${def.id}" (${def.kind}) has defence ${def.defence}`);
      if (def.kind !== "consumable") assert.equal(def.heal, 0, `"${def.id}" (${def.kind}) heals ${def.heal}`);
      if (def.kind !== "weapon") {
        assert.equal(def.stamLight + def.stamHeavy + def.range, 0, `"${def.id}" (${def.kind}) has weapon stamina/range`);
      }
    }
  });

  it("equipment never stacks; materials and consumables always do", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind === "weapon" || def.kind === "armour" || def.kind === "trinket" || def.kind === "key") {
        assert.equal(def.stack, 1, `"${def.id}" (${def.kind}) stacks to ${def.stack}, so a mod/equip state would be shared`);
      }
      if (def.kind === "mat" || def.kind === "consumable") {
        assert.ok(def.stack > 1, `"${def.id}" (${def.kind}) does not stack`);
      }
    }
  });

  it("every off-hand item is a shield in family and moveset, and no other item claims to be", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.slot === "off") {
        assert.equal(def.family, "shield", `off-hand "${def.id}" family "${def.family}" !== "shield" (held-model lookup keys on family)`);
        assert.equal(def.moveset, "shield", `off-hand "${def.id}" moveset "${def.moveset}" !== "shield"`);
        assert.ok(def.defence > 0, `shield "${def.id}" defends for ${def.defence}`);
      } else {
        assert.notEqual(def.family, "shield", `"${def.id}" is family shield but sits in slot "${def.slot}"`);
      }
    }
  });

  it("a passive is only carried by equippable kinds and reads as a finished sentence", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (!def.passive) continue;
      assert.ok(def.kind === "weapon" || def.kind === "trinket" || def.kind === "consumable", `"${def.id}" (${def.kind}) carries a passive`);
      assert.ok(def.passive.trim().endsWith("."), `"${def.id}" passive does not end with a full stop`);
    }
  });
});

describe("modifier text states the real numbers", () => {
  it("every percentage or flat number in the text matches the modifier fields", () => {
    for (const mod of Object.values(MODIFIERS)) {
      const pct = (v: number) => Math.round(Math.abs(v) * 100);
      if (mod.dmg !== undefined) assert.ok(mod.text.includes(`${pct(mod.dmg)}% damage`), `modifier "${mod.id}" text "${mod.text}" vs dmg ${mod.dmg}`);
      if (mod.stam !== undefined) assert.ok(mod.text.includes(`${pct(mod.stam)}%`), `modifier "${mod.id}" text "${mod.text}" vs stam ${mod.stam}`);
      if (mod.def !== undefined) assert.ok(mod.text.includes(`+${mod.def} defence`), `modifier "${mod.id}" text "${mod.text}" vs def ${mod.def}`);
      if (mod.regen !== undefined) assert.ok(mod.text.includes(`${pct(mod.regen)}% faster`), `modifier "${mod.id}" text "${mod.text}" vs regen ${mod.regen}`);
      assert.ok(
        mod.dmg !== undefined || mod.stam !== undefined || mod.def !== undefined || mod.regen !== undefined,
        `modifier "${mod.id}" changes no stat`,
      );
      // A weapon modifier must not also claim armour stats and vice versa:
      // Game.ts reads dmg/stam off the main hand, def/regen off equipped armour.
      if (mod.on === "weapon") assert.ok(mod.def === undefined && mod.regen === undefined, `weapon modifier "${mod.id}" carries armour stats`);
      if (mod.on === "armour") assert.ok(mod.dmg === undefined && mod.stam === undefined, `armour modifier "${mod.id}" carries weapon stats`);
    }
  });
});

// ---------------------------------------------------------------------------
// 13. Id prefixes, set completeness and rarity colours
// ---------------------------------------------------------------------------

describe("id prefix conventions", () => {
  it("every item id prefix agrees with its kind (icons and seed data key on prefixes)", () => {
    const kindByPrefix: Record<string, string[]> = {
      wpn: ["weapon"], arm: ["armour"], cons: ["consumable"], key: ["key"],
      coin: ["coin"], mat: ["mat"], herb: ["mat"], gem: ["mat"], trk: ["armour", "trinket"],
    };
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.match(def.id, /^[a-z]+(_[a-z0-9]+)+$/, `item id "${def.id}" is not lower-case snake_case`);
      const prefix = def.id.split("_")[0];
      assert.ok(kindByPrefix[prefix]?.includes(def.kind), `item "${def.id}" prefix "${prefix}" but kind "${def.kind}"`);
      if (prefix === "trk") assert.equal(def.slot, "trinket", `trinket-prefixed "${def.id}" sits in slot "${def.slot}"`);
      if (prefix === "herb" || prefix === "gem") assert.equal(def.kind, "mat", `"${def.id}" must stay a material`);
    }
  });

  it("every recipe id is recipe_-prefixed snake_case", () => {
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      assert.match(r.id, /^recipe(_[a-z0-9]+)+$/, `recipe id "${r.id}" breaks the convention`);
    }
  });
});

describe("armour set completeness", () => {
  it("each set is exactly one piece per body slot, all armour of one tier", () => {
    for (const key of Object.keys(SET_BONUS)) {
      const pieces = Object.values(PLAY_ITEMS).filter((d) => d.set === key);
      assert.deepEqual(
        pieces.map((d) => d.slot).sort(),
        ["chest", "feet", "hands", "head", "legs"],
        `set "${key}" slots are ${pieces.map((d) => d.slot).join(",")}`,
      );
      assert.ok(pieces.every((d) => d.kind === "armour"), `set "${key}" contains a non-armour piece`);
      assert.equal(new Set(pieces.map((d) => d.tier)).size, 1, `set "${key}" mixes tiers`);
      assert.ok(pieces.every((d) => d.defence > 0), `set "${key}" has a defenceless piece`);
    }
  });
});

describe("RARITY_COLOR", () => {
  it("every rarity has a distinct valid hex colour", () => {
    const colours = Object.values(RARITY_COLOR);
    assert.equal(new Set(colours).size, colours.length, "two rarities share a colour");
    for (const [rarity, colour] of Object.entries(RARITY_COLOR)) {
      assert.match(colour, /^#[0-9a-f]{6}$/, `rarity "${rarity}" colour "${colour}" is not a hex colour`);
    }
    // And no item uses a rarity the colour table does not know (also §8,
    // restated here so the table cannot shrink silently).
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.ok(def.rarity in RARITY_COLOR, `"${def.id}" rarity "${def.rarity}" missing from RARITY_COLOR`);
    }
  });
});

// ---------------------------------------------------------------------------
// 14. Craftability coverage: what no recipe makes, and duplicate outputs
// ---------------------------------------------------------------------------

describe("craftability coverage", () => {
  const outputs = new Set([...RECIPES, ...BASE_RECIPES].map((r) => r.out));

  it("every consumable can be crafted somewhere (town or homestead)", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "consumable") continue;
      assert.ok(outputs.has(def.id), `consumable "${def.id}" has no recipe, so it can only ever be found or bought`);
    }
  });

  it("the only uncraftable weapons and armour are starting gear, uniques and the legendary set", () => {
    // Anything else losing its recipe would silently become loot-only.
    const starting = new Set(["wpn_fists", "arm_cloth"]);
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "weapon" && def.kind !== "armour") continue;
      if (outputs.has(def.id) || starting.has(def.id)) continue;
      assert.ok(
        def.rarity === "unique" || def.rarity === "legendary",
        `"${def.id}" (${def.rarity} ${def.kind}) has no recipe and is not starting/unique/legendary gear`,
      );
    }
    for (const id of starting) {
      assert.ok(id in PLAY_ITEMS && !outputs.has(id), `starting item "${id}" vanished or gained a recipe`);
    }
  });

  it("keys and crowns are never crafted, consumed as inputs, or spent on modifiers", () => {
    const spent = new Set<string>();
    for (const r of [...RECIPES, ...BASE_RECIPES]) for (const inp of r.inputs) spent.add(inp.id);
    for (const mod of Object.values(MODIFIERS)) for (const [id] of mod.cost) spent.add(id);
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "key" && def.kind !== "coin") continue;
      assert.ok(!outputs.has(def.id), `"${def.id}" (${def.kind}) must not be a recipe output`);
      assert.ok(!spent.has(def.id), `"${def.id}" (${def.kind}) must not be spent as a crafting/modifier cost`);
    }
  });

  it("a duplicated output is exactly one town recipe plus its homestead twin, never dearer in town", () => {
    const byOut = new Map<string, { town: (typeof RECIPES)[number][]; base: (typeof BASE_RECIPES)[number][] }>();
    for (const r of RECIPES) (byOut.get(r.out) ?? byOut.set(r.out, { town: [], base: [] }).get(r.out)!).town.push(r);
    for (const r of BASE_RECIPES) (byOut.get(r.out) ?? byOut.set(r.out, { town: [], base: [] }).get(r.out)!).base.push(r);
    for (const [out, { town, base }] of byOut) {
      assert.ok(town.length <= 1, `"${out}" has ${town.length} town recipes`);
      assert.ok(base.length <= 1, `"${out}" has ${base.length} homestead recipes`);
      if (town.length === 0 || base.length === 0) continue;
      const [t, b] = [town[0], base[0]];
      assert.equal(b.name, t.name, `homestead twin of "${t.id}" is named "${b.name}"`);
      assert.equal(b.level ?? 0, t.level ?? 0, `homestead twin of "${t.id}" unlocks at a different level`);
      assert.equal(b.n ?? 1, t.n ?? 1, `homestead twin of "${t.id}" yields a different count`);
      // The homestead route may cost more (steel burns an extra coal at home)
      // but must never undercut the town recipe it twins.
      const townCost = new Map(t.inputs.map((i) => [i.id, i.n]));
      for (const inp of b.inputs) {
        assert.ok(inp.n >= (townCost.get(inp.id) ?? 0), `"${b.id}" uses less "${inp.id}" than town recipe "${t.id}"`);
        townCost.delete(inp.id);
      }
      assert.equal(townCost.size, 0, `"${b.id}" drops town inputs ${[...townCost.keys()].join(", ")}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 15. Weapon family -> moveset mapping
// ---------------------------------------------------------------------------

describe("weapon family and moveset", () => {
  // Two deliberate aliases: daggers swing the knife chain, staves the spear
  // chain. Everything else swings its own name.
  const canonical: Record<string, string> = {
    fists: "fists", dagger: "knife", pick: "pick", sword: "sword", axe: "axe",
    mace: "mace", spear: "spear", greatsword: "greatsword", staff: "spear", bow: "bow",
  };
  // Boss uniques with a moveset of their own; a new one must be added here
  // deliberately, not slip in as a typo'd moveset string.
  const uniqueMovesets: Record<string, string> = {
    wpn_cookie_blade: "cookie_blade",
    wpn_cookie_pick: "cookie_pick",
    wpn_smacko: "smacko",
    wpn_finlay_longsword: "finlay",
  };

  it("every weapon is main-hand, has a known family, and swings its canonical moveset", () => {
    const seenFamilies = new Set<string>();
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "weapon") continue;
      assert.equal(def.slot, "main", `weapon "${def.id}" sits in slot "${def.slot}"`);
      assert.ok(def.family in canonical, `weapon "${def.id}" family "${def.family}" has no canonical moveset`);
      seenFamilies.add(def.family);
      const expected = uniqueMovesets[def.id] ?? canonical[def.family];
      assert.equal(def.moveset, expected, `weapon "${def.id}" (${def.family}) moveset "${def.moveset}" !== "${expected}"`);
      if (def.id in uniqueMovesets) {
        assert.equal(def.rarity, "unique", `"${def.id}" has a unique moveset but rarity "${def.rarity}"`);
      }
    }
    assert.deepEqual([...seenFamilies].sort(), Object.keys(canonical).sort(), "a canonical family has no weapons left");
  });

  it("mining keys on moveset containing \"pick\": every pick qualifies, nothing else does", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.equal(
        def.moveset.includes("pick"),
        def.family === "pick",
        `"${def.id}" family "${def.family}" moveset "${def.moveset}" breaks the mining pick check`,
      );
    }
    // A pick for every seam tier the ladder reaches (2..7), so no seam is
    // gated behind a pick that does not exist.
    const pickTiers = new Set(
      Object.values(PLAY_ITEMS).filter((d) => d.family === "pick").map((d) => d.tier),
    );
    for (const tier of [2, 3, 4, 5, 6, 7]) {
      assert.ok(pickTiers.has(tier), `no tier-${tier} pick exists`);
    }
  });

  it("non-weapons carry no family or moveset, shields excepted", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind === "weapon" || def.slot === "off") continue;
      assert.equal(def.family, "", `"${def.id}" (${def.kind}) claims family "${def.family}"`);
      assert.equal(def.moveset, "", `"${def.id}" (${def.kind}) claims moveset "${def.moveset}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// 16. Recipe graph: obtainability chain, acyclicity, level monotonicity
// ---------------------------------------------------------------------------

describe("recipe obtainability chain", () => {
  const all = [...RECIPES, ...BASE_RECIPES];
  const outputs = new Set(all.map((r) => r.out));

  // Inputs no recipe makes must be gathered raw materials (mined, chopped,
  // dropped, bought). This exact set is the contract: a new recipe input
  // that nothing crafts and nothing gathers would soft-lock its recipe, so
  // adding one here must be a deliberate act with a source in world/mining/
  // bosses/shops data. All 30 verified referenced outside items.ts 20 Dec.
  const rawInputs = new Set([
    "gem_amethyst", "gem_ruby", "gem_sapphire",
    "herb_marigold", "herb_rotcap", "herb_widowsveil",
    "mat_black_iron", "mat_boar_haunch", "mat_boe_fang", "mat_bone",
    "mat_bram_heartwood", "mat_copper", "mat_fibre", "mat_flint",
    "mat_gold", "mat_grave_dust", "mat_grave_iron", "mat_hound_hide",
    "mat_iron", "mat_ironwood", "mat_king_marrow", "mat_leather",
    "mat_meat", "mat_oak", "mat_silver", "mat_stone", "mat_tallow",
    "mat_tin", "mat_wheat", "mat_wood",
  ]);

  it("every recipe input is craftable or a named gathered raw material", () => {
    const seenRaw = new Set<string>();
    for (const recipe of all) {
      assert.ok(recipe.inputs.length > 0, `"${recipe.id}" crafts from nothing`);
      const ids = recipe.inputs.map((i) => i.id);
      assert.equal(new Set(ids).size, ids.length, `"${recipe.id}" lists an input twice`);
      for (const input of recipe.inputs) {
        assert.ok(Number.isInteger(input.n) && input.n >= 1, `"${recipe.id}" input "${input.id}" count ${input.n}`);
        assert.notEqual(input.id, recipe.out, `"${recipe.id}" consumes its own output`);
        if (outputs.has(input.id)) continue;
        seenRaw.add(input.id);
        assert.ok(rawInputs.has(input.id), `"${recipe.id}" needs "${input.id}", which no recipe makes and no gather source is recorded for`);
        const def = PLAY_ITEMS[input.id];
        assert.equal(def.kind, "mat", `raw input "${input.id}" is kind "${def.kind}", not a material`);
        assert.equal(def.soulbound, false, `raw input "${input.id}" is soulbound, so it cannot be farmed for crafting`);
      }
      if (recipe.n !== undefined) {
        assert.ok(Number.isInteger(recipe.n) && recipe.n >= 1, `"${recipe.id}" yields ${recipe.n}`);
      }
    }
    assert.deepEqual([...seenRaw].sort(), [...rawInputs].sort(), "raw-input set drifted: a listed material is no longer used, or a new one slipped in");
  });

  it("the crafting graph is acyclic, so every chain bottoms out at raw materials", () => {
    const byOut = new Map<string, typeof all>();
    for (const recipe of all) {
      if (!byOut.has(recipe.out)) byOut.set(recipe.out, []);
      byOut.get(recipe.out)!.push(recipe);
    }
    const state = new Map<string, number>(); // 1 = on stack, 2 = done
    const visit = (id: string, path: string[]): void => {
      assert.notEqual(state.get(id), 1, `crafting cycle: ${[...path, id].join(" -> ")}`);
      if (state.get(id) === 2) return;
      state.set(id, 1);
      for (const recipe of byOut.get(id) ?? []) {
        for (const input of recipe.inputs) {
          if (byOut.has(input.id)) visit(input.id, [...path, id]);
        }
      }
      state.set(id, 2);
    };
    for (const id of byOut.keys()) visit(id, []);
  });

  it("no recipe unlocks before a craftable input it needs", () => {
    const minLevel = new Map<string, number>();
    for (const recipe of all) {
      const level = recipe.level ?? 1;
      if (!minLevel.has(recipe.out) || level < minLevel.get(recipe.out)!) {
        minLevel.set(recipe.out, level);
      }
    }
    for (const recipe of all) {
      for (const input of recipe.inputs) {
        const inputLevel = minLevel.get(input.id);
        if (inputLevel === undefined) continue; // raw material, gathered
        assert.ok(
          inputLevel <= (recipe.level ?? 1),
          `"${recipe.id}" unlocks at ${recipe.level ?? 1} but "${input.id}" cannot be crafted until ${inputLevel}`,
        );
      }
    }
  });

  it("every modifier cost item is craftable or a gathered raw material", () => {
    for (const mod of Object.values(MODIFIERS)) {
      assert.ok(mod.cost.length > 0, `modifier "${mod.id}" is free`);
      for (const [id, n] of mod.cost) {
        assert.ok(Number.isInteger(n) && n >= 1, `modifier "${mod.id}" cost "${id}" count ${n}`);
        assert.ok(
          outputs.has(id) || rawInputs.has(id),
          `modifier "${mod.id}" costs "${id}", which is neither craftable nor a recorded raw material`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 17. Consumable heal, price and description agreement
// ---------------------------------------------------------------------------

describe("consumable heal and price", () => {
  const consumables = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable");

  it("every consumable heals, costs crowns, and stacks 10 or 20", () => {
    assert.ok(consumables.length > 0);
    for (const def of consumables) {
      assert.ok(def.heal > 0, `"${def.id}" is a consumable that heals ${def.heal}`);
      assert.ok(def.value > 0, `"${def.id}" is free at a shop (value ${def.value})`);
      assert.ok(def.stack === 10 || def.stack === 20, `"${def.id}" stacks ${def.stack}, not 10 or 20`);
      assert.equal(def.soulbound, false, `"${def.id}" is soulbound, so it cannot be traded or dropped`);
    }
  });

  it("the description states the exact heal the item restores", () => {
    for (const def of consumables) {
      const match = DESCRIPTIONS[def.id]?.match(/Restores (\d+) health/);
      assert.ok(match, `"${def.id}" description does not state its heal: "${DESCRIPTIONS[def.id]}"`);
      assert.equal(Number(match[1]), def.heal, `"${def.id}" description says ${match[1]} health, def heals ${def.heal}`);
    }
  });

  it("heal per crown stays in band, rot tonic excepted for its cure", () => {
    // Priced for clearing rot, not for the 25 health; the only consumable
    // under 1 heal per crown. A new one must justify itself here.
    const curePriced = new Set(["cons_rot_tonic"]);
    for (const def of consumables) {
      const perCrown = def.heal / def.value;
      if (curePriced.has(def.id)) {
        assert.ok(def.passive, `"${def.id}" is cure-priced but carries no passive explaining it`);
        continue;
      }
      assert.ok(perCrown >= 1 && perCrown <= 6, `"${def.id}" heals ${def.heal} for ${def.value} crowns (${perCrown.toFixed(2)}/crown)`);
    }
  });

  it("best heal rises with rarity, and no consumable is legendary or unique", () => {
    const best = new Map<string, number>();
    for (const def of consumables) {
      assert.ok(def.rarity !== "legendary" && def.rarity !== "unique", `"${def.id}" is a ${def.rarity} consumable`);
      best.set(def.rarity, Math.max(best.get(def.rarity) ?? 0, def.heal));
    }
    const ladder = ["common", "uncommon", "rare", "epic"].filter((r) => best.has(r));
    for (let i = 1; i < ladder.length; i++) {
      assert.ok(
        best.get(ladder[i])! > best.get(ladder[i - 1])!,
        `best ${ladder[i]} heal ${best.get(ladder[i])} does not beat best ${ladder[i - 1]} heal ${best.get(ladder[i - 1])}`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 18. Soulbound, value, rarity, element and the trinket slot
// ---------------------------------------------------------------------------

describe("soulbound and shop value", () => {
  it("value 0 means soulbound, fists the one starting exception", () => {
    // Selling pays 30% of value and the sell list hides anything under a
    // crown, so a tradeable item priced 0 would be silently unsellable and
    // a soulbound item priced above 0 would advertise a price it never pays.
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.id === "wpn_fists") {
        assert.equal(def.value, 0, "fists gained a shop value");
        assert.equal(def.soulbound, false, "fists became soulbound");
        continue;
      }
      assert.equal(
        def.value === 0,
        def.soulbound,
        `"${def.id}" value ${def.value} but soulbound ${def.soulbound}`,
      );
    }
  });

  it("legendary and unique gear and keys are soulbound; unique materials are boss drops", () => {
    const bossDrops = new Set(["mat_boe_fang", "mat_bram_heartwood", "mat_king_marrow"]);
    const seenDrops = new Set<string>();
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.rarity !== "legendary" && def.rarity !== "unique") continue;
      if (def.kind === "mat") {
        // The three boss materials stay tradeable and priced: they are
        // spent on recipes, so soulbinding them would break crafting.
        seenDrops.add(def.id);
        assert.ok(bossDrops.has(def.id), `unique material "${def.id}" is not a named boss drop`);
        assert.equal(def.soulbound, false, `boss drop "${def.id}" is soulbound`);
        assert.ok(def.value > 0, `boss drop "${def.id}" has no shop value`);
        assert.equal(def.stack, 5, `boss drop "${def.id}" stacks ${def.stack}, not 5`);
        continue;
      }
      assert.equal(def.soulbound, true, `${def.rarity} ${def.kind} "${def.id}" can change hands`);
    }
    assert.deepEqual([...seenDrops].sort(), [...bossDrops].sort(), "boss-drop set drifted");
  });

  it("no common or uncommon item is soulbound", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.rarity === "common" || def.rarity === "uncommon") {
        assert.equal(def.soulbound, false, `${def.rarity} "${def.id}" is soulbound`);
      }
    }
  });
});

describe("fire element and passives", () => {
  it("fire is exactly the weapons whose passive says they burn", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      const burns = /burn/i.test(def.passive ?? "");
      assert.equal(
        def.element === "fire",
        burns,
        `"${def.id}" element "${def.element}" but passive "${def.passive ?? ""}"`,
      );
      if (def.element !== "fire") continue;
      assert.equal(def.kind, "weapon", `fire "${def.id}" is a ${def.kind}`);
      assert.match(def.passive!, /cloth and wax/, `fire "${def.id}" passive omits its burn bonus`);
      assert.ok(def.tier >= 5, `fire "${def.id}" is only tier ${def.tier}`);
      assert.ok(
        def.rarity === "rare" || def.rarity === "epic",
        `fire "${def.id}" rarity "${def.rarity}"`,
      );
    }
  });
});

describe("trinket slot and the coin", () => {
  it("the trinket slot holds defending jewellery or the one passive bell", () => {
    const jewellery = Object.values(PLAY_ITEMS)
      .filter((d) => d.slot === "trinket" && d.kind === "armour")
      .sort((a, b) => a.tier - b.tier);
    assert.ok(jewellery.length > 0, "no trinket jewellery exists");
    for (let i = 0; i < jewellery.length; i++) {
      assert.ok(jewellery[i].defence > 0, `jewellery "${jewellery[i].id}" defends ${jewellery[i].defence}`);
      if (i > 0) {
        assert.ok(
          jewellery[i].defence > jewellery[i - 1].defence,
          `"${jewellery[i].id}" (tier ${jewellery[i].tier}) does not out-defend "${jewellery[i - 1].id}"`,
        );
      }
    }
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "trinket") continue;
      // Kind trinket is the passive-only form: no defence, soulbound, and
      // it must say what it does, since nothing else explains it in the bag.
      assert.equal(def.slot, "trinket", `trinket "${def.id}" equips in "${def.slot}"`);
      assert.equal(def.defence, 0, `trinket "${def.id}" also defends; that is jewellery (kind armour)`);
      assert.equal(def.soulbound, true, `passive trinket "${def.id}" can change hands`);
      assert.ok(def.passive, `passive trinket "${def.id}" carries no passive`);
    }
  });

  it("crowns are the only coin: one stack, worth one, carrying no stats", () => {
    const coins = Object.values(PLAY_ITEMS).filter((d) => d.kind === "coin");
    assert.equal(coins.length, 1, `${coins.length} coin kinds exist`);
    const crown = coins[0];
    assert.equal(crown.id, "coin_crown");
    assert.equal(crown.value, 1, "a crown is not worth one crown");
    assert.equal(crown.stack, 99999, `crowns stack ${crown.stack}`);
    assert.equal(crown.soulbound, false, "crowns are soulbound");
    assert.equal(crown.slot, "none", "crowns equip somewhere");
    assert.equal(crown.damage + crown.defence + crown.heal + crown.tier, 0, "crowns carry stats");
  });
});

// ---------------------------------------------------------------------------
// 19. Weapon reach, stamina and damage progression by family
// ---------------------------------------------------------------------------

describe("weapon reach and stamina by family", () => {
  const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");

  it("every family's reach stays in its band, bows apart from melee", () => {
    // Reach is what a family is for: daggers and picks work close, spears
    // and greatswords strike past a sword, bows are the only ranged arm.
    // A typo'd range (19 for 1.9) would silently make a melee weapon a bow.
    const bands: Record<string, [number, number]> = {
      fists: [1, 1.4], dagger: [1.4, 1.7], pick: [1.5, 1.8], sword: [1.8, 2.5],
      axe: [1.7, 2.6], mace: [1.7, 2.2], spear: [2.6, 3.4], greatsword: [2.3, 2.6],
      staff: [2, 2], bow: [9, 14],
    };
    for (const def of weapons) {
      const band = bands[def.family];
      assert.ok(band, `weapon "${def.id}" family "${def.family}" has no reach band`);
      assert.ok(
        def.range >= band[0] && def.range <= band[1],
        `"${def.id}" (${def.family}) reach ${def.range} outside ${band[0]}-${band[1]}`,
      );
    }
    const melee = weapons.filter((d) => d.family !== "bow");
    const bows = weapons.filter((d) => d.family === "bow");
    assert.ok(bows.length > 0, "no bows exist");
    assert.ok(
      Math.min(...bows.map((d) => d.range)) > 2 * Math.max(...melee.map((d) => d.range)),
      "the shortest bow does not clearly outrange the longest melee weapon",
    );
  });

  it("a heavy swing costs roughly double a light one", () => {
    for (const def of weapons) {
      const ratio = def.stamHeavy / def.stamLight;
      assert.ok(
        ratio >= 1.75 && ratio <= 2.4,
        `"${def.id}" stamina ${def.stamLight}/${def.stamHeavy} (x${ratio.toFixed(2)})`,
      );
    }
  });

  it("light-swing stamina stays in family band, soulbound rewards may undercut", () => {
    const caps: Record<string, number> = {
      fists: 6, dagger: 7, pick: 8, staff: 8, bow: 9, sword: 12,
      mace: 12, axe: 15, spear: 14, greatsword: 15,
    };
    for (const def of weapons) {
      const cap = caps[def.family];
      assert.ok(cap !== undefined, `weapon "${def.id}" family "${def.family}" has no stamina cap`);
      assert.ok(
        def.stamLight <= cap,
        `"${def.id}" (${def.family}) light swing costs ${def.stamLight}, over the family cap ${cap}`,
      );
      // Picks and staves swing at one fixed cost at every tier: mining and
      // Ember pacing key on it, so a dearer top tier would slow the loop.
      if (def.family === "pick" || def.family === "staff") {
        assert.equal(def.stamLight, 8, `"${def.id}" light swing costs ${def.stamLight}, not 8`);
        assert.equal(def.stamHeavy, 16, `"${def.id}" heavy swing costs ${def.stamHeavy}, not 16`);
      }
    }
  });

  it("the best tradeable damage in a family rises with tier", () => {
    // Soulbound rewards sit above the ladder on purpose (heartwood axe,
    // Stevie's flipper); the buyable/craftable ladder itself must climb,
    // or a higher tier would be a downgrade nobody should craft.
    const families = new Map<string, Map<number, number>>();
    for (const def of weapons) {
      if (def.soulbound) continue;
      if (!families.has(def.family)) families.set(def.family, new Map());
      const byTier = families.get(def.family)!;
      byTier.set(def.tier, Math.max(byTier.get(def.tier) ?? 0, def.damage));
    }
    for (const [family, byTier] of families) {
      const tiers = [...byTier.keys()].sort((a, b) => a - b);
      for (let i = 1; i < tiers.length; i++) {
        assert.ok(
          byTier.get(tiers[i])! > byTier.get(tiers[i - 1])!,
          `${family} best tier-${tiers[i]} damage ${byTier.get(tiers[i])} does not beat tier ${tiers[i - 1]} (${byTier.get(tiers[i - 1])})`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 20. Armour defence ladder by slot
// ---------------------------------------------------------------------------

describe("armour defence ladder by slot", () => {
  const armour = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
  const isHome = (id: string) => id.includes("_home_");

  it("every armour piece defends, except the starting cloth", () => {
    for (const def of armour) {
      if (def.id === "arm_cloth") {
        assert.equal(def.defence, 0, "starting cloth defends");
        assert.equal(def.tier, 0, "starting cloth is not tier 0");
        continue;
      }
      assert.ok(def.defence > 0, `armour "${def.id}" defends ${def.defence}`);
    }
  });

  it("the best town defence in a slot never falls as tier rises", () => {
    // Homestead pieces are priced for the base loop, not the town ladder
    // (rivet legs and hound boots out-defend later town tiers), so the
    // ladder is pinned on non-homestead pieces; soulbound set pieces are
    // rewards above it. Hands plateau once (hunter t2 = iron t4), the
    // other slots climb strictly.
    const slots = new Map<string, Map<number, number>>();
    for (const def of armour) {
      if (isHome(def.id) || def.soulbound) continue;
      if (!slots.has(def.slot)) slots.set(def.slot, new Map());
      const byTier = slots.get(def.slot)!;
      byTier.set(def.tier, Math.max(byTier.get(def.tier) ?? 0, def.defence));
    }
    for (const [slot, byTier] of slots) {
      const tiers = [...byTier.keys()].sort((a, b) => a - b);
      for (let i = 1; i < tiers.length; i++) {
        const prev = byTier.get(tiers[i - 1])!;
        const cur = byTier.get(tiers[i])!;
        if (slot === "hands") {
          assert.ok(cur >= prev, `hands best tier-${tiers[i]} defence ${cur} falls below tier ${tiers[i - 1]} (${prev})`);
        } else {
          assert.ok(cur > prev, `${slot} best tier-${tiers[i]} defence ${cur} does not beat tier ${tiers[i - 1]} (${prev})`);
        }
      }
    }
  });

  it("only the hound boots out-defend every higher-tier town piece in their slot", () => {
    // A homestead piece beating the whole rest of the ladder would make
    // later tiers pointless; the boots are the one deliberate exception
    // (def 11 at t5, above even the t7 gi feet at 10), so any second
    // case is a balance change that should be made on purpose.
    const exceptions: string[] = [];
    for (const def of armour) {
      if (!isHome(def.id)) continue;
      const higher = armour.filter((x) => x.slot === def.slot && !isHome(x.id) && x.tier > def.tier);
      if (higher.length > 0 && def.defence > Math.max(...higher.map((x) => x.defence))) {
        exceptions.push(def.id);
      }
    }
    assert.deepEqual(exceptions, ["arm_home_hound_boots"]);
  });

  it("within a set, chest out-defends legs out-defends head out-defends hands", () => {
    for (const set of Object.keys(SET_BONUS)) {
      const piece = (slot: string) => armour.find((d) => d.set === set && d.slot === slot);
      const chest = piece("chest")!, legs = piece("legs")!, head = piece("head")!, hands = piece("hands")!;
      assert.ok(chest && legs && head && hands, `set "${set}" is missing a body piece`);
      assert.ok(
        chest.defence > legs.defence && legs.defence > head.defence && head.defence > hands.defence,
        `set "${set}" slot order ${chest.defence}/${legs.defence}/${head.defence}/${hands.defence}`,
      );
    }
    // The legendary set defends more in total than the rare one.
    const total = (set: string) => armour.filter((d) => d.set === set).reduce((s, d) => s + d.defence, 0);
    assert.ok(total("bk") > total("hound"), `bk total ${total("bk")} does not beat hound ${total("hound")}`);
  });
});

// ---------------------------------------------------------------------------
// 21. Material stacks/values and recipe economics
// ---------------------------------------------------------------------------

describe("material stacks and values", () => {
  const mats = Object.values(PLAY_ITEMS).filter((d) => d.kind === "mat");

  it("stack size follows the family: bulk 99, gems 50, boss drops 5", () => {
    for (const def of mats) {
      if (def.id.startsWith("gem_")) {
        assert.equal(def.stack, 50, `gem "${def.id}" stacks ${def.stack}`);
      } else if (def.rarity === "unique") {
        // Named boss drops are kept scarce so a stack means something.
        assert.equal(def.stack, 5, `unique mat "${def.id}" stacks ${def.stack}`);
      } else if (def.id === "mat_ruined_banner") {
        assert.equal(def.stack, 10, `ruined banner stacks ${def.stack}`);
      } else {
        assert.equal(def.stack, 99, `mat "${def.id}" stacks ${def.stack}`);
      }
      assert.ok(
        def.id.startsWith("mat_") || def.id.startsWith("herb_") || def.id.startsWith("gem_"),
        `mat "${def.id}" has no mat/herb/gem prefix`,
      );
    }
  });

  it("gems rise in tier and value together; refined bars beat their ore", () => {
    const gems = mats.filter((d) => d.id.startsWith("gem_")).sort((a, b) => a.tier - b.tier);
    assert.ok(gems.length >= 3, "fewer than three gems exist");
    for (let i = 1; i < gems.length; i++) {
      assert.ok(gems[i].tier > gems[i - 1].tier, `gem "${gems[i].id}" tier does not rise`);
      assert.ok(gems[i].value > gems[i - 1].value, `gem "${gems[i].id}" value does not rise with tier`);
    }
    // Smelting must add value, or the furnace loop pays to lose crowns.
    const pairs: [string, string][] = [
      ["mat_bronze_bar", "mat_copper"],
      ["mat_silver_bar", "mat_silver"],
      ["mat_gold_bar", "mat_gold"],
      ["mat_steel", "mat_iron"],
    ];
    for (const [bar, ore] of pairs) {
      assert.ok(
        PLAY_ITEMS[bar].value > PLAY_ITEMS[ore].value,
        `"${bar}" (${PLAY_ITEMS[bar].value}) is worth no more than "${ore}" (${PLAY_ITEMS[ore].value})`,
      );
    }
  });

  it("no common material sits above tier 5, and unique mats are the dearest of their tier", () => {
    for (const def of mats) {
      if (def.rarity === "common") {
        assert.ok(def.tier <= 5, `common mat "${def.id}" is tier ${def.tier}`);
      }
      if (def.rarity === "unique") {
        const tierMates = mats.filter((d) => d.tier === def.tier && d.id !== def.id);
        assert.ok(
          tierMates.every((d) => def.value > d.value),
          `unique mat "${def.id}" (${def.value}) is not the dearest tier-${def.tier} mat`,
        );
      }
    }
  });
});

describe("recipe economics", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("crafting never consumes a soulbound item, and only three named axes come out soulbound", () => {
    const soulboundOut: string[] = [];
    for (const r of all) {
      for (const inp of r.inputs) {
        assert.equal(PLAY_ITEMS[inp.id].soulbound, false, `recipe "${r.id}" consumes soulbound "${inp.id}"`);
      }
      if (PLAY_ITEMS[r.out].soulbound) soulboundOut.push(r.out);
      // Coins, keys and passive trinkets are found or earned, never made.
      assert.ok(
        ["weapon", "armour", "consumable", "mat"].includes(PLAY_ITEMS[r.out].kind),
        `recipe "${r.id}" crafts a ${PLAY_ITEMS[r.out].kind}`,
      );
    }
    assert.deepEqual(soulboundOut.sort(), ["wpn_crownbreaker_axe", "wpn_fangbreaker", "wpn_heartwood_axe"]);
  });

  it("output value stays within a sane band of input value (anti-typo)", () => {
    // Values are vendor prices, so crafting can profit (ash staff x8) or
    // run at a loss for homestead gear (bronze hands x0.33); outside
    // 0.25x-8x is an extra-zero typo, not a balance choice. Soulbound
    // outputs are worth 0 by design and are pinned in the test above.
    for (const r of all) {
      const inputValue = r.inputs.reduce((s, i) => s + PLAY_ITEMS[i.id].value * i.n, 0);
      assert.ok(inputValue > 0, `recipe "${r.id}" inputs are worth nothing`);
      const out = PLAY_ITEMS[r.out];
      if (out.soulbound) continue;
      const ratio = (out.value * (r.n ?? 1)) / inputValue;
      assert.ok(
        ratio >= 0.25 && ratio <= 8,
        `recipe "${r.id}" value ratio x${ratio.toFixed(2)} (out ${out.value * (r.n ?? 1)}, in ${inputValue})`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 22. Description defence numbers and set-bonus shape
// ---------------------------------------------------------------------------

describe("description defence numbers", () => {
  it("every '+N defence' in a description equals the def, and only armour claims it", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      const m = DESCRIPTIONS[def.id].match(/\+(\d+) defence/);
      if (!m) continue;
      assert.equal(def.kind, "armour", `"${def.id}" (${def.kind}) claims defence in its description`);
      assert.equal(Number(m[1]), def.defence, `"${def.id}" description says +${m[1]} defence, def is ${def.defence}`);
    }
  });

  it("armour without a defence number is exactly the shields, cloth and grave-iron set", () => {
    // Flavour-only descriptions are deliberate for these; any other armour
    // losing its number hides a stat the player needs to compare pieces.
    const silent = Object.values(PLAY_ITEMS)
      .filter((d) => d.kind === "armour" && !/\+\d+ defence/.test(DESCRIPTIONS[d.id]))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(silent, [
      "arm_cloth", "arm_gi_chest", "arm_gi_feet", "arm_gi_hands", "arm_gi_head",
      "arm_gi_legs", "arm_gi_shield", "arm_iron_shield", "arm_steel_kite", "arm_stump_shield",
    ]);
  });

  it("templated descriptions name the right slot", () => {
    for (const def of Object.values(PLAY_ITEMS)) {
      const m = DESCRIPTIONS[def.id].match(/^(\w+) armour, \+\d+ defence\.$/);
      if (m) assert.equal(m[1].toLowerCase(), def.slot, `"${def.id}" description slot "${m[1]}" !== "${def.slot}"`);
    }
  });
});

describe("set bonuses", () => {
  it("pieces needed equals the pieces that exist, one tier and rarity per set", () => {
    for (const [set, bonus] of Object.entries(SET_BONUS)) {
      const pieces = Object.values(PLAY_ITEMS).filter((d) => d.set === set);
      assert.equal(bonus.pieces, pieces.length, `set "${set}" needs ${bonus.pieces} but ${pieces.length} exist`);
      assert.equal(new Set(pieces.map((d) => d.tier)).size, 1, `set "${set}" spans tiers`);
      assert.equal(new Set(pieces.map((d) => d.rarity)).size, 1, `set "${set}" spans rarities`);
      assert.ok(bonus.name.length > 0 && bonus.text.length > 0, `set "${set}" has blank name/text`);
    }
    // No item claims a set with no bonus entry (it would never trigger).
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.set) assert.ok(SET_BONUS[def.set], `"${def.id}" set "${def.set}" has no SET_BONUS entry`);
    }
  });

  it("bonus text percents are the implemented ones (Game.ts setWorn multipliers)", () => {
    // Pinned against Game.ts: hound regen x1.25, bk damage x1.15 and
    // block stamina x0.5. Changing either side without the other lies
    // to the player in the tooltip.
    assert.match(SET_BONUS.hound.text, /25% faster/);
    assert.match(SET_BONUS.bk.text, /15% more/);
    assert.match(SET_BONUS.bk.text, /half the stamina/);
  });
});

// ---------------------------------------------------------------------------
// 23. Staff ember ladder and modifier enchanter costs
// ---------------------------------------------------------------------------

describe("staff ember ladder", () => {
  it("ember heat rises with staff tier, top staff twice as hot", () => {
    const staves = Object.values(PLAY_ITEMS)
      .filter((d) => d.family === "staff")
      .sort((a, b) => a.tier - b.tier);
    assert.ok(staves.length >= 4, "fewer than four staves exist");
    const heat = staves.map((d) => {
      const passive = d.passive ?? "";
      if (/twice as hot/.test(passive)) return 100;
      const m = passive.match(/(\d+)% hotter/);
      assert.ok(m, `staff "${d.id}" passive "${passive}" states no ember heat`);
      return Number(m[1]);
    });
    for (let i = 1; i < heat.length; i++) {
      assert.ok(heat[i] > heat[i - 1], `staff "${staves[i].id}" heat ${heat[i]} does not beat ${heat[i - 1]}`);
      assert.ok(staves[i].damage > staves[i - 1].damage, `staff "${staves[i].id}" damage does not rise with tier`);
    }
  });
});

describe("modifier enchanter costs", () => {
  it("costs are tradeable materials worth a sane band, never soulbound or gear", () => {
    for (const mod of Object.values(MODIFIERS)) {
      assert.ok(mod.cost.length > 0, `modifier "${mod.id}" is free to apply`);
      let total = 0;
      for (const [id, n] of mod.cost) {
        const def = PLAY_ITEMS[id];
        assert.ok(def, `modifier "${mod.id}" costs unknown item "${id}"`);
        assert.equal(def.kind, "mat", `modifier "${mod.id}" costs ${def.kind} "${id}"`);
        assert.equal(def.soulbound, false, `modifier "${mod.id}" costs soulbound "${id}"`);
        assert.ok(Number.isInteger(n) && n > 0, `modifier "${mod.id}" cost count ${n} for "${id}"`);
        total += def.value * n;
      }
      // Observed 21-56 crowns of mats; outside 10-100 is a typo, and a
      // free/near-free modifier would make the enchanter choice meaningless.
      assert.ok(total >= 10 && total <= 100, `modifier "${mod.id}" cost value ${total} outside 10-100`);
    }
  });
});

// ---------------------------------------------------------------------------
// 24. Weapon tier ceilings and recipe shape
// ---------------------------------------------------------------------------

describe("weapon tier ceilings", () => {
  it("best tradeable damage and value rise strictly with tier (1-7)", () => {
    // A higher tier whose best weapon is weaker or cheaper than the tier
    // below makes the whole tier's crafting/loot pointless.
    let prevDmg = 0, prevVal = 0;
    for (let tier = 1; tier <= 7; tier++) {
      const w = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon" && d.tier === tier && !d.soulbound);
      assert.ok(w.length > 0, `no tradeable tier-${tier} weapon exists`);
      const dmg = Math.max(...w.map((d) => d.damage));
      const val = Math.max(...w.map((d) => d.value));
      assert.ok(dmg > prevDmg, `tier ${tier} best damage ${dmg} does not beat ${prevDmg}`);
      assert.ok(val > prevVal, `tier ${tier} best value ${val} does not beat ${prevVal}`);
      prevDmg = dmg; prevVal = val;
    }
  });
});

describe("recipe shape", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("1-4 distinct inputs, counts 1-7, inputs are mats/consumables/weapons only", () => {
    for (const r of all) {
      assert.ok(r.inputs.length >= 1 && r.inputs.length <= 4, `recipe "${r.id}" has ${r.inputs.length} inputs`);
      assert.equal(new Set(r.inputs.map((i) => i.id)).size, r.inputs.length, `recipe "${r.id}" lists an input twice`);
      for (const inp of r.inputs) {
        assert.ok(Number.isInteger(inp.n) && inp.n >= 1 && inp.n <= 7, `recipe "${r.id}" input "${inp.id}" count ${inp.n}`);
        assert.ok(
          ["mat", "consumable", "weapon"].includes(PLAY_ITEMS[inp.id].kind),
          `recipe "${r.id}" consumes a ${PLAY_ITEMS[inp.id].kind} "${inp.id}"`,
        );
      }
    }
  });

  it("batch outputs (n>1) are only mats/consumables, 2-4 at a time", () => {
    for (const r of all) {
      if (r.n === undefined) continue;
      assert.ok(r.n >= 2 && r.n <= 4, `recipe "${r.id}" batch size ${r.n}`);
      assert.ok(
        ["mat", "consumable"].includes(PLAY_ITEMS[r.out].kind),
        `recipe "${r.id}" batches ${r.n} x ${PLAY_ITEMS[r.out].kind} "${r.out}"`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 25. Armour value ceilings and the consumable unlock ladder
// ---------------------------------------------------------------------------

describe("armour value ceilings", () => {
  it("best tradeable value per slot climbs with tier, named plateaus aside", () => {
    // The dearest piece in a slot is that slot's price anchor: if a higher
    // tier's best piece were cheaper than the tier below, crafting or
    // buying up a tier would read as a downgrade in the shop. Two known
    // plateaus are pinned by name so a new one cannot slip in quietly:
    // hands dip at tier 3 (hunter gloves outprice the copper pair) and
    // shields hold flat across tiers 2-3.
    const plateau = new Set(["hands:3", "off:3"]);
    for (const slot of ["head", "chest", "hands", "legs", "feet", "off", "trinket"] as const) {
      let prevTier = -1;
      let prevVal = 0;
      for (let tier = 0; tier <= 7; tier++) {
        const pieces = Object.values(PLAY_ITEMS).filter(
          (d) => d.kind === "armour" && d.slot === slot && d.tier === tier && !d.soulbound,
        );
        if (pieces.length === 0) continue;
        const val = Math.max(...pieces.map((d) => d.value));
        if (prevTier >= 0 && !plateau.has(`${slot}:${tier}`)) {
          assert.ok(
            val > prevVal,
            `${slot} tier ${tier} best value ${val} does not beat tier ${prevTier} (${prevVal})`,
          );
        }
        if (plateau.has(`${slot}:${tier}`)) {
          assert.ok(val <= prevVal, `${slot}:${tier} is pinned as a plateau but value rose to ${val}`);
        }
        prevTier = tier;
        prevVal = val;
      }
      assert.ok(prevTier >= 5, `slot "${slot}" has no high-tier armour`);
    }
  });

  it("chest is the dearest slot at every tier that has a full set", () => {
    for (let tier = 1; tier <= 7; tier++) {
      const best = (slot: string) =>
        Math.max(
          0,
          ...Object.values(PLAY_ITEMS)
            .filter((d) => d.kind === "armour" && d.slot === slot && d.tier === tier && !d.soulbound)
            .map((d) => d.value),
        );
      if (best("chest") === 0) continue;
      for (const slot of ["head", "hands", "legs", "feet"]) {
        if (best(slot) === 0) continue;
        assert.ok(
          best("chest") > best(slot),
          `tier ${tier} chest ceiling ${best("chest")} does not beat ${slot} (${best(slot)})`,
        );
      }
    }
  });
});

describe("consumable unlock ladder", () => {
  const consumableRecipes = [...RECIPES, ...BASE_RECIPES].filter(
    (r) => PLAY_ITEMS[r.out].kind === "consumable",
  );

  it("level-1 food and drink heal at most 65; later unlocks heal at least 65", () => {
    // The unlock level is the progression gate for healing: nothing a new
    // character can cook should out-heal the first gated recipes, and a
    // gated recipe that healed less would never be worth learning. The
    // rot tonic is the named exception — it is priced and gated as a
    // cure, not as food (its passive says so).
    for (const r of consumableRecipes) {
      const out = PLAY_ITEMS[r.out];
      const level = r.level ?? 1;
      if (level === 1) {
        assert.ok(out.heal <= 65, `level-1 recipe "${r.id}" heals ${out.heal}`);
      } else if (out.id !== "cons_rot_tonic") {
        assert.ok(out.heal >= 65, `level-${level} recipe "${r.id}" heals only ${out.heal}`);
      }
    }
  });

  it("the best heal you can cook rises as unlock levels open up", () => {
    const bestByLevel = (cap: number) =>
      Math.max(
        ...consumableRecipes
          .filter((r) => (r.level ?? 1) <= cap)
          .map((r) => PLAY_ITEMS[r.out].heal),
      );
    const ladder = [1, 4, 8, 10, 14].map(bestByLevel);
    for (let i = 1; i < ladder.length; i++) {
      assert.ok(ladder[i] > ladder[i - 1], `best cookable heal stalls at ${ladder[i]}`);
    }
    // Nothing gated beyond the last rung: a recipe nobody reaches in the
    // current campaign is dead data.
    for (const r of consumableRecipes) {
      assert.ok((r.level ?? 1) <= 14, `recipe "${r.id}" unlocks at level ${r.level}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 26. Keys and unique passives
// ---------------------------------------------------------------------------

describe("keys", () => {
  it("keys are unique, soulbound, worthless to shops and carry no stats", () => {
    // A key is a story token: if it could be sold, stacked, equipped or
    // dropped into a recipe, a player could strand a quest. Exactly the
    // three named keys exist; a fourth needs a deliberate data change.
    const keys = Object.values(PLAY_ITEMS).filter((d) => d.kind === "key");
    assert.deepEqual(
      keys.map((d) => d.id).sort(),
      ["key_cookie_core", "key_crown_shard", "key_red_collar"],
    );
    for (const key of keys) {
      assert.equal(key.rarity, "unique", `key "${key.id}" rarity "${key.rarity}"`);
      assert.equal(key.soulbound, true, `key "${key.id}" can change hands`);
      assert.equal(key.value, 0, `key "${key.id}" has shop value ${key.value}`);
      assert.equal(key.stack, 1, `key "${key.id}" stacks ${key.stack}`);
      assert.equal(key.slot, "none", `key "${key.id}" equips in "${key.slot}"`);
      assert.equal(
        key.damage + key.defence + key.heal,
        0,
        `key "${key.id}" carries combat stats`,
      );
      assert.ok(key.tier >= 4, `key "${key.id}" is only tier ${key.tier}`);
      // The description is the only clue the bag gives about where a key
      // belongs, so it must say more than the name does.
      const desc = DESCRIPTIONS[key.id] ?? "";
      assert.ok(desc.length > key.name.length, `key "${key.id}" description adds nothing`);
      assert.ok(!desc.includes(key.name), `key "${key.id}" description just repeats its name`);
    }
  });
});

describe("unique passives", () => {
  it("every unique-rarity passive is one of a kind and soulbound", () => {
    // Family passives (Reach, Stun, Loose) repeat across a weapon family
    // by design. A unique's passive is its identity: two uniques sharing
    // the text would mean one of them lost its special rule, and a
    // tradeable unique could be sold out of the story.
    const uniques = Object.values(PLAY_ITEMS).filter(
      (d) => d.rarity === "unique" && d.passive,
    );
    assert.ok(uniques.length >= 5, "fewer than five passive uniques exist");
    const seen = new Map<string, string>();
    for (const def of uniques) {
      assert.equal(def.soulbound, true, `unique "${def.id}" can change hands`);
      assert.ok(!seen.has(def.passive!), `unique "${def.id}" shares its passive with "${seen.get(def.passive!)}"`);
      seen.set(def.passive!, def.id);
    }
  });

  it("repeated passives only repeat within one weapon family", () => {
    const byText = new Map<string, string[]>();
    for (const def of Object.values(PLAY_ITEMS)) {
      if (!def.passive) continue;
      byText.set(def.passive, [...(byText.get(def.passive) ?? []), def.id]);
    }
    for (const [text, ids] of byText) {
      if (ids.length === 1) continue;
      const families = new Set(ids.map((id) => PLAY_ITEMS[id].family));
      assert.equal(
        families.size,
        1,
        `passive "${text}" spans families ${[...families].join(", ")} (${ids.join(", ")})`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 27. Recipe stations and unlock gates
// ---------------------------------------------------------------------------

describe("recipe stations", () => {
  it("town recipes use town stations, homestead recipes use base stations", () => {
    // The two recipe lists are two crafting worlds: a homestead recipe
    // pointing at a town station (or vice versa) would be uncraftable
    // where the player stands. Only homestead recipes carry a station
    // tier, and it is only ever 1 or 2 — the two station upgrade levels.
    for (const r of RECIPES) {
      assert.ok(!r.station.startsWith("base_"), `town recipe "${r.id}" at "${r.station}"`);
      assert.ok(!("stationTier" in r), `town recipe "${r.id}" has a station tier`);
    }
    for (const r of BASE_RECIPES) {
      assert.ok(r.station.startsWith("base_"), `homestead recipe "${r.id}" at "${r.station}"`);
      assert.ok(
        r.stationTier === 1 || r.stationTier === 2,
        `homestead recipe "${r.id}" station tier ${r.stationTier}`,
      );
      // A tier-2 station is a built upgrade, so its recipes also sit
      // behind a character-level gate; none unlocks before level 5.
      if (r.stationTier === 2) {
        assert.ok((r.level ?? 1) >= 5, `tier-2 recipe "${r.id}" unlocks at level ${r.level}`);
      }
    }
  });

  it("stations only make what they are for", () => {
    // Food and drink come from kitchens, alchemy and campfires; gear
    // never does. A sword at the cook station would be a data slip the
    // crafting UI would faithfully offer.
    const kitchen = new Set(["alchemist", "cook", "hand", "base_alchemy", "base_campfire", "base_furnace"]);
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      const kind = PLAY_ITEMS[r.out].kind;
      if (kind === "consumable") {
        assert.ok(kitchen.has(r.station), `consumable recipe "${r.id}" at "${r.station}"`);
      }
      if (kind === "weapon" || kind === "armour") {
        // Sole exception: the tier-1 stone knife is knapped by hand.
        if (r.station === "hand") {
          assert.ok(PLAY_ITEMS[r.out].tier <= 1, `hand recipe "${r.id}" makes tier ${PLAY_ITEMS[r.out].tier}`);
        } else {
          assert.ok(!kitchen.has(r.station), `gear recipe "${r.id}" at "${r.station}"`);
        }
        assert.notEqual(r.station, "base_sawmill", `gear recipe "${r.id}" at the sawmill`);
      }
    }
  });

  it("recipe name matches the item it makes, bar the charcoal", () => {
    // The crafting list shows the recipe name; the bag shows the item
    // name. They must agree or players hunt for an item they already
    // own. Sole exception: the homestead burns wood into "Charcoal",
    // which stacks as the shared Coal material.
    const mismatches = [...RECIPES, ...BASE_RECIPES].filter(
      (r) => r.name !== PLAY_ITEMS[r.out].name,
    );
    assert.deepEqual(mismatches.map((r) => r.id), ["recipe_home_charcoal"]);
  });

  it("high-tier gear recipes sit behind a level gate", () => {
    // Tier is power; the unlock level is when the campaign lets you
    // forge it. Nothing tier 5+ is craftable by a new character, and
    // tier 7 waits for the endgame levels.
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      const out = PLAY_ITEMS[r.out];
      if (out.kind !== "weapon" && out.kind !== "armour") continue;
      const level = r.level ?? 1;
      if (out.tier >= 7) {
        assert.ok(level >= 14, `tier-7 recipe "${r.id}" unlocks at level ${level}`);
      } else if (out.tier >= 5) {
        assert.ok(level >= 5, `tier-${out.tier} recipe "${r.id}" unlocks at level ${level}`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 28. Weapon price per damage, and trinket jewellery
// ---------------------------------------------------------------------------

describe("weapon price per damage", () => {
  const tradeable = Object.values(PLAY_ITEMS).filter(
    (d) => d.kind === "weapon" && !d.soulbound && d.damage > 0,
  );
  const perDamage = (d: (typeof tradeable)[number]) => d.value / d.damage;

  it("even the cheapest town weapon per damage gets dearer every tier", () => {
    // Shop value is what a weapon sells for; per point of damage it is
    // the exchange rate between tiers. The floor rising every tier
    // means no high-tier weapon is priced like a low-tier one — a
    // mis-typed value (a missing zero) breaks the ladder loudly.
    // Homestead weapons are excluded: they are priced as home-made
    // goods and undercut the town floor at tiers 3-6 by design.
    let floor = 0;
    for (let tier = 1; tier <= 7; tier++) {
      const town = tradeable.filter((d) => d.tier === tier && !d.id.includes("_home_"));
      assert.ok(town.length > 0, `no town weapons at tier ${tier}`);
      const cheapest = Math.min(...town.map(perDamage));
      assert.ok(
        cheapest > floor,
        `tier ${tier} cheapest town weapon is ${cheapest.toFixed(2)} crowns/damage, not above ${floor.toFixed(2)}`,
      );
      floor = cheapest;
    }
  });

  it("where a staff exists at a tier, it is the dearest weapon per damage", () => {
    // Staffs hit soft for their tier; their price buys the ember heat
    // pinned in section 23, not the damage number. If a staff ever
    // prices below its tier-mates, either its value or its heat has
    // been cut without the other. Tier 4 has no staff — a named gap,
    // not an oversight this test should paper over.
    for (let tier = 2; tier <= 7; tier++) {
      const atTier = tradeable.filter((d) => d.tier === tier);
      const staffs = atTier.filter((d) => d.family === "staff");
      if (tier === 4) {
        assert.equal(staffs.length, 0, "a tier-4 staff appeared; extend this test");
        continue;
      }
      assert.ok(staffs.length > 0, `no staff at tier ${tier}`);
      const dearest = atTier.reduce((m, d) => (perDamage(d) > perDamage(m) ? d : m));
      assert.equal(dearest.family, "staff", `tier ${tier} dearest per damage is "${dearest.id}"`);
    }
  });
});

describe("trinket jewellery", () => {
  it("jewellery climbs tier, rarity, defence and price per defence together", () => {
    // Exactly three crafted jewellery pieces fill the trinket slot
    // (the fourth trinket, the hound bell, is a kind-trinket passive
    // item pinned in section 18). Each step up must be a step up on
    // every axis, or the dearer piece is a trap purchase.
    const jewellery = Object.values(PLAY_ITEMS)
      .filter((d) => d.slot === "trinket" && d.kind === "armour")
      .sort((a, b) => a.tier - b.tier);
    assert.deepEqual(
      jewellery.map((d) => d.id),
      ["trk_home_amethyst_ring", "trk_home_sapphire_amulet", "trk_home_ruby_amulet"],
    );
    const rarityRank = ["common", "uncommon", "rare", "epic", "legendary", "unique"];
    for (let i = 1; i < jewellery.length; i++) {
      const prev = jewellery[i - 1];
      const cur = jewellery[i];
      assert.ok(cur.tier > prev.tier, `"${cur.id}" tier does not climb`);
      assert.ok(
        rarityRank.indexOf(cur.rarity) > rarityRank.indexOf(prev.rarity),
        `"${cur.id}" rarity does not climb`,
      );
      assert.ok(cur.defence > prev.defence, `"${cur.id}" defence does not climb`);
      assert.ok(
        cur.value / cur.defence > prev.value / prev.defence,
        `"${cur.id}" price per defence does not climb`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 29. Recipe input tiers, and armour price per defence
// ---------------------------------------------------------------------------

describe("recipe input tiers", () => {
  it("no gear or material recipe consumes a higher-tier input than it makes", () => {
    // A recipe that eats a tier-6 material to make tier-3 gear would
    // strand the player: the input only drops where the output is
    // already obsolete. Two named exceptions, both one tier over:
    // the horn recurve's hound hide and the homestead brick's coal.
    // Consumables are exempt — they are all tier 0 by design while
    // their ingredients climb to tier 6 (pinned in section 17/25).
    const exceptions = new Set(["recipe_horn_recurve", "recipe_home_brick"]);
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      const out = PLAY_ITEMS[r.out];
      if (out.kind === "consumable") continue;
      for (const input of r.inputs) {
        const def = PLAY_ITEMS[input.id];
        if (exceptions.has(r.id)) {
          assert.ok(def.tier <= out.tier + 1, `"${r.id}" input "${input.id}" more than one tier over`);
        } else {
          assert.ok(
            def.tier <= out.tier,
            `"${r.id}" consumes tier-${def.tier} "${input.id}" to make tier-${out.tier} "${r.out}"`,
          );
        }
      }
    }
  });
});

describe("armour price per defence", () => {
  it("the cheapest town piece per defence gets dearer every tier, per slot", () => {
    // Armour counterpart of the weapon ladder in section 28: within
    // each body slot, even the best-value town piece at a tier costs
    // more per point of defence than the best at the tier below, so
    // no high-tier piece is priced like a low-tier one. Homestead
    // pieces are excluded (home-made pricing, as in section 28) and
    // soulbound pieces have no price to compare.
    const town = Object.values(PLAY_ITEMS).filter(
      (d) => d.kind === "armour" && !d.soulbound && d.defence > 0 && !d.id.includes("_home_"),
    );
    const slots = [...new Set(town.map((d) => d.slot))];
    assert.ok(slots.length >= 6, `only ${slots.length} armour slots priced`);
    for (const slot of slots) {
      const tiers = [...new Set(town.filter((d) => d.slot === slot).map((d) => d.tier))].sort(
        (a, b) => a - b,
      );
      let floor = 0;
      for (const tier of tiers) {
        const cheapest = Math.min(
          ...town.filter((d) => d.slot === slot && d.tier === tier).map((d) => d.value / d.defence),
        );
        assert.ok(
          cheapest > floor,
          `${slot} tier ${tier} cheapest is ${cheapest.toFixed(2)} crowns/defence, not above ${floor.toFixed(2)}`,
        );
        floor = cheapest;
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 30. Modifier text vs numbers, and recipe level gates
// ---------------------------------------------------------------------------

describe("modifier text vs numbers", () => {
  it("every percent in a modifier's text is its real number", () => {
    // The text is what the player reads at the forge; the fractions
    // are what combat applies. A drift between them (text edited,
    // number not, or vice versa) mis-sells the reforge. Stamina
    // wording must also match the sign: positive stam costs more,
    // negative costs less.
    for (const m of Object.values(MODIFIERS)) {
      if (m.dmg !== undefined) {
        assert.ok(m.dmg > 0, `"${m.id}" damage modifier is not a bonus`);
        assert.ok(
          m.text.includes(`+${Math.round(m.dmg * 100)}% damage`),
          `"${m.id}" text "${m.text}" does not state +${Math.round(m.dmg * 100)}% damage`,
        );
      }
      if (m.stam !== undefined) {
        const pct = Math.round(Math.abs(m.stam) * 100);
        const phrase = m.stam > 0 ? `${pct}% more stamina` : `${pct}% less stamina`;
        assert.ok(m.text.includes(phrase), `"${m.id}" text "${m.text}" does not state "${phrase}"`);
      }
      if (m.def !== undefined) {
        assert.ok(m.def > 0, `"${m.id}" defence modifier is not a bonus`);
        assert.ok(
          m.text.includes(`+${m.def} defence`),
          `"${m.id}" text "${m.text}" does not state +${m.def} defence`,
        );
      }
      if (m.regen !== undefined) {
        assert.ok(m.regen > 0, `"${m.id}" regen modifier is not a bonus`);
        assert.ok(
          m.text.includes(`${Math.round(m.regen * 100)}% faster`),
          `"${m.id}" text "${m.text}" does not state ${Math.round(m.regen * 100)}% faster`,
        );
      }
      assert.ok(
        m.dmg !== undefined || m.stam !== undefined || m.def !== undefined || m.regen !== undefined,
        `"${m.id}" modifies nothing`,
      );
    }
  });

  it("modifiers apply to weapons or armour only, suffixes named as suffixes", () => {
    for (const m of Object.values(MODIFIERS)) {
      assert.ok(m.on === "weapon" || m.on === "armour", `"${m.id}" applies to "${m.on}"`);
      if (m.suffix) {
        assert.ok(m.name.startsWith("of "), `suffix modifier "${m.id}" named "${m.name}"`);
      } else {
        assert.ok(!m.name.startsWith("of "), `prefix modifier "${m.id}" named "${m.name}"`);
      }
      // Defence/regen belong on armour, damage on weapons: a damage
      // modifier rolled onto armour (or defence onto a weapon) would
      // be a dead reforge.
      if (m.dmg !== undefined) assert.equal(m.on, "weapon", `"${m.id}" damage on ${m.on}`);
      if (m.def !== undefined || m.regen !== undefined) {
        assert.equal(m.on, "armour", `"${m.id}" defence/regen on ${m.on}`);
      }
    }
  });
});

describe("recipe level gates", () => {
  it("every tier-5+ recipe is level-gated, and the gate floor climbs", () => {
    // Low-tier recipes may be open from the start, but from tier 5
    // every recipe carries a level gate, and the lowest gate rises
    // with output tier — endgame gear cannot be crafted by a fresh
    // character who was handed the materials.
    const all = [...RECIPES, ...BASE_RECIPES];
    let floor = 0;
    for (let tier = 5; tier <= 7; tier++) {
      const atTier = all.filter((r) => PLAY_ITEMS[r.out].tier === tier);
      assert.ok(atTier.length > 0, `no recipes making tier-${tier} items`);
      for (const r of atTier) {
        assert.ok(r.level !== undefined, `"${r.id}" makes tier-${tier} "${r.out}" with no level gate`);
      }
      const lowest = Math.min(...atTier.map((r) => r.level ?? 0));
      assert.ok(lowest > floor, `tier-${tier} lowest gate ${lowest} not above ${floor}`);
      floor = lowest;
    }
    for (const r of all) {
      if (r.level !== undefined) {
        assert.ok(r.level >= 2 && r.level <= 15, `"${r.id}" gate level ${r.level} outside 2-15`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 31. Rarity ladder by tier, and set-piece value ladder
// ---------------------------------------------------------------------------

describe("rarity ladder by tier", () => {
  it("non-unique gear rarity floor and ceiling rise with tier", () => {
    // Rarity is the player's shorthand for progression: early gear is
    // all common, and by the top tiers nothing common or uncommon
    // remains. Unique boss weapons sit outside the ladder (pinned in
    // section 18), so they are excluded here. A new piece whose
    // rarity breaks its tier's band would mis-signal its power.
    const rank: Record<string, number> = {
      common: 0,
      uncommon: 1,
      rare: 2,
      epic: 3,
      legendary: 4,
    };
    // [floor, ceiling] rarity rank per tier, as designed.
    const bands: [number, number][] = [
      [0, 0], // t0 starting gear
      [0, 0], // t1
      [0, 0], // t2
      [0, 1], // t3 first uncommons
      [0, 2], // t4 first rare
      [1, 2], // t5 no more common
      [2, 4], // t6 rare to legendary (Black Knight set)
      [3, 3], // t7 all epic
    ];
    for (let tier = 0; tier <= 7; tier++) {
      const gear = Object.values(PLAY_ITEMS).filter(
        (d) =>
          (d.kind === "weapon" || d.kind === "armour") &&
          d.tier === tier &&
          d.rarity !== "unique",
      );
      assert.ok(gear.length > 0, `no non-unique gear at tier ${tier}`);
      const [floor, ceiling] = bands[tier];
      for (const d of gear) {
        const r = rank[d.rarity];
        assert.ok(r !== undefined, `"${d.id}" has unknown rarity "${d.rarity}"`);
        assert.ok(
          r >= floor && r <= ceiling,
          `"${d.id}" tier ${tier} rarity "${d.rarity}" outside band ${floor}-${ceiling}`,
        );
      }
      // Both ends of each band are actually used, so the band cannot
      // silently narrow to a single rarity.
      assert.equal(Math.min(...gear.map((d) => rank[d.rarity])), floor, `tier ${tier} floor unused`);
      assert.equal(Math.max(...gear.map((d) => rank[d.rarity])), ceiling, `tier ${tier} ceiling unused`);
    }
    // Unique gear is boss-tier only: nothing unique below tier 4.
    for (const d of Object.values(PLAY_ITEMS)) {
      if ((d.kind === "weapon" || d.kind === "armour") && d.rarity === "unique") {
        assert.ok(d.tier >= 4, `unique "${d.id}" at tier ${d.tier}`);
      }
    }
  });

  it("every tier 0-7 offers a weapon, armour and a material", () => {
    // No dead tier: whatever level band the player is in, each tier
    // contributes gear to chase and a material to gather.
    for (let tier = 0; tier <= 7; tier++) {
      for (const kind of ["weapon", "armour", "mat"]) {
        assert.ok(
          Object.values(PLAY_ITEMS).some((d) => d.kind === kind && d.tier === tier),
          `no ${kind} at tier ${tier}`,
        );
      }
    }
  });
});

describe("set-piece value ladder", () => {
  it("hound set values follow slot order and total 1100 crowns", () => {
    // The tradeable set is priced as a set: chest dearest, then legs,
    // head, and hands/feet tied cheapest — the same order as its
    // defence (section 20). The 1100 total is the designed set price;
    // repricing one piece without the others breaks it visibly here.
    const hound = Object.values(PLAY_ITEMS).filter((d) => d.set === "hound");
    assert.equal(hound.length, 5);
    const bySlot = Object.fromEntries(hound.map((d) => [d.slot, d]));
    assert.ok(bySlot.chest.value > bySlot.legs.value, "hound chest not dearest");
    assert.ok(bySlot.legs.value > bySlot.head.value, "hound legs not above head");
    assert.ok(bySlot.head.value > bySlot.hands.value, "hound head not above hands");
    assert.equal(bySlot.hands.value, bySlot.feet.value, "hound hands/feet values differ");
    assert.equal(
      hound.reduce((sum, d) => sum + d.value, 0),
      1100,
      "hound set total value is not 1100",
    );
    // The soulbound Black Knight set has no price at all (section 18)
    // but its defence follows the same slot order, feet above hands.
    const bk = Object.values(PLAY_ITEMS).filter((d) => d.set === "bk");
    assert.equal(bk.length, 5);
    const bkSlot = Object.fromEntries(bk.map((d) => [d.slot, d]));
    assert.ok(bkSlot.chest.defence > bkSlot.legs.defence, "bk chest defence not highest");
    assert.ok(bkSlot.legs.defence > bkSlot.head.defence, "bk legs defence not above head");
    assert.ok(bkSlot.head.defence > bkSlot.feet.defence, "bk head defence not above feet");
    assert.ok(bkSlot.feet.defence > bkSlot.hands.defence, "bk feet defence not above hands");
    assert.ok(
      bk.reduce((sum, d) => sum + d.defence, 0) > hound.reduce((sum, d) => sum + d.defence, 0),
      "bk set total defence does not beat hound",
    );
  });
});

// ---------------------------------------------------------------------------
// 32. Recipe complexity: single-input and four-input recipes
// ---------------------------------------------------------------------------

describe("recipe complexity", () => {
  it("single-input recipes only cook or refine, never make gear", () => {
    // One ingredient in, one thing out is cooking or refining
    // (bandage from fibre, planks/charcoal from wood). Gear always
    // combines at least two distinct materials, so no weapon or
    // armour piece can be mass-made from a single farmed resource.
    const all = [...RECIPES, ...BASE_RECIPES];
    const single = all.filter((r) => r.inputs.length === 1);
    assert.ok(single.length > 0, "no single-input recipes");
    for (const r of single) {
      const out = PLAY_ITEMS[r.out];
      assert.ok(
        out.kind === "consumable" || out.kind === "mat",
        `"${r.id}" single-input recipe makes ${out.kind} "${r.out}"`,
      );
    }
    for (const r of all) {
      const out = PLAY_ITEMS[r.out];
      if (out.kind === "weapon" || out.kind === "armour") {
        assert.ok(r.inputs.length >= 2, `"${r.id}" makes gear from one input`);
      }
      // Top-tier crafting is never trivial: tier-6+ outputs need at
      // least two distinct inputs and three items in total.
      if (out.tier >= 6) {
        assert.ok(r.inputs.length >= 2, `"${r.id}" tier-${out.tier} from one input`);
        const total = r.inputs.reduce((sum, i) => sum + i.n, 0);
        assert.ok(total >= 3, `"${r.id}" tier-${out.tier} from only ${total} items`);
      }
    }
  });

  it("four-input recipes are exactly the two top staves and the hearth feast", () => {
    // Section 24 capped recipes at four distinct inputs. Only three
    // recipes use all four: the tier-6/7 staves (the most complex
    // gear in the game) and the homestead hearth feast. A new
    // four-input recipe is a deliberate complexity step, not drift.
    const four = [...RECIPES, ...BASE_RECIPES]
      .filter((r) => r.inputs.length === 4)
      .map((r) => r.id)
      .sort();
    assert.deepEqual(four, [
      "recipe_amethyst_staff",
      "recipe_grave_staff",
      "recipe_home_hearth_feast",
    ]);
  });
});

// ---------------------------------------------------------------------------
// 33. Weapon-family and armour-slot coverage by tier
// ---------------------------------------------------------------------------

describe("weapon family coverage by tier", () => {
  it("no weapon family is a one-tier novelty, and late tiers stay broad", () => {
    // A family the player invests in must keep offering upgrades:
    // every family except the starting fists spans at least two tiers
    // (spear is the narrowest, tiers 4-5), and the greatsword is the
    // last family to debut, at tier 5. From tier 3 on, each tier
    // offers at least five families, peaking at eight at tier 5, so
    // no late tier forces a family switch.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const families = [...new Set(weapons.map((d) => d.family))];
    assert.equal(families.length, 10, "weapon family count changed");
    for (const family of families) {
      const tiers = [...new Set(weapons.filter((d) => d.family === family).map((d) => d.tier))];
      if (family === "fists") {
        assert.deepEqual(tiers, [0], "fists should exist only at tier 0");
      } else {
        assert.ok(tiers.length >= 2, `family "${family}" spans only tier(s) ${tiers}`);
      }
    }
    const debut = (family: string) =>
      Math.min(...weapons.filter((d) => d.family === family).map((d) => d.tier));
    assert.equal(debut("greatsword"), 5, "greatsword debut tier changed");
    for (const family of families) {
      assert.ok(debut(family) <= 5, `family "${family}" debuts after tier 5`);
    }
    const breadth = (tier: number) =>
      new Set(weapons.filter((d) => d.tier === tier).map((d) => d.family)).size;
    for (let tier = 3; tier <= 7; tier++) {
      assert.ok(breadth(tier) >= 5, `tier ${tier} offers only ${breadth(tier)} weapon families`);
    }
    assert.equal(breadth(5), 8, "tier 5 should be the broadest weapon tier");
    assert.equal(
      Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map(breadth)),
      breadth(5),
      "a tier out-broadens tier 5",
    );
  });

  it("every body slot has an upgrade at every tier from 3 on", () => {
    // The five body slots form the armour ladder (section 20): from
    // tier 3 to 7 each tier must offer all five, or a player would
    // carry a stale piece through a whole tier. Tier 1 is also a
    // full set (the first crafted armour); tier 2 is the designed
    // gap, offering only hands plus an off-hand shield. Trinket-slot
    // jewellery stays sparse: exactly tiers 3, 5 and 6.
    const armour = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
    const body = ["head", "chest", "hands", "legs", "feet"];
    const slotsAt = (tier: number) =>
      new Set(armour.filter((d) => d.tier === tier).map((d) => d.slot));
    for (const tier of [1, 3, 4, 5, 6, 7]) {
      for (const slot of body) {
        assert.ok(slotsAt(tier).has(slot as never), `no tier-${tier} ${slot} armour`);
      }
    }
    assert.deepEqual(
      [...slotsAt(2)].sort(),
      ["hands", "off"],
      "tier-2 armour slots changed from the designed hands+shield gap",
    );
    const trinketTiers = [
      ...new Set(armour.filter((d) => d.slot === "trinket").map((d) => d.tier)),
    ].sort((a, b) => a - b);
    assert.deepEqual(trinketTiers, [3, 5, 6], "trinket-slot jewellery tiers changed");
  });
});

// ---------------------------------------------------------------------------
// 34. Material rarity/value bands and the modifier roster
// ---------------------------------------------------------------------------

describe("material rarity and value bands", () => {
  it("mat rarity bands rise in value and no mat is epic or legendary", () => {
    // Materials use only four rarities, and rarity must mean price:
    // the cheapest and dearest mat of each band both rise strictly
    // common < uncommon < rare < unique, so a rarity bump can never
    // make a material cheaper than the band below it. Common mats
    // stop at tier 5 and rare mats start at tier 5, keeping the
    // early game free of rare drops and the endgame free of commons.
    const mats = Object.values(PLAY_ITEMS).filter((d) => d.kind === "mat");
    const bands = ["common", "uncommon", "rare", "unique"] as const;
    assert.deepEqual(
      [...new Set(mats.map((d) => d.rarity))].sort(),
      [...bands].sort(),
      "material rarities changed",
    );
    let prevMin = 0;
    let prevMax = 0;
    for (const rarity of bands) {
      const band = mats.filter((d) => d.rarity === rarity);
      assert.ok(band.length > 0, `no ${rarity} materials`);
      const min = Math.min(...band.map((d) => d.value));
      const max = Math.max(...band.map((d) => d.value));
      assert.ok(min > prevMin, `${rarity} cheapest mat ${min} not above ${prevMin}`);
      assert.ok(max > prevMax, `${rarity} dearest mat ${max} not above ${prevMax}`);
      prevMin = min;
      prevMax = max;
    }
    for (const d of mats) {
      if (d.rarity === "common") {
        assert.ok(d.tier <= 5, `common mat "${d.id}" at tier ${d.tier}`);
        assert.ok(d.value <= 12, `common mat "${d.id}" worth ${d.value}`);
      }
      if (d.rarity === "rare") {
        assert.ok(d.tier >= 5, `rare mat "${d.id}" at tier ${d.tier}`);
        assert.ok(d.value >= 40, `rare mat "${d.id}" worth only ${d.value}`);
      }
      if (d.rarity === "unique") {
        assert.ok(d.value >= 120, `unique mat "${d.id}" worth only ${d.value}`);
      }
    }
  });
});

describe("modifier roster", () => {
  it("exactly five modifiers: three weapon, two armour, one suffix", () => {
    // The enchanter's roster is deliberately small (section 30 pins
    // each modifier's text to its numbers). Weapon modifiers are
    // prefixes trading damage against stamina; armour gets one
    // prefix and the game's only suffix. A new modifier, or one
    // moving between weapon and armour, is a design change that
    // should land here first.
    const mods = Object.values(MODIFIERS);
    assert.equal(mods.length, 5, "modifier count changed");
    assert.deepEqual(
      mods.filter((m) => m.on === "weapon").map((m) => m.id).sort(),
      ["balanced", "heavy", "keen"],
      "weapon modifiers changed",
    );
    assert.deepEqual(
      mods.filter((m) => m.on === "armour").map((m) => m.id).sort(),
      ["fleet", "sturdy"],
      "armour modifiers changed",
    );
    const suffixes = mods.filter((m) => m.suffix);
    assert.deepEqual(
      suffixes.map((m) => m.id),
      ["fleet"],
      "suffix modifiers changed",
    );
    // Every modifier does something, and only to its own gear kind:
    // weapon mods never grant defence/regen, armour mods never
    // grant damage or change swing stamina.
    for (const m of mods) {
      const effects = [m.dmg, m.stam, m.def, m.regen].filter((v) => v !== undefined);
      assert.ok(effects.length > 0, `modifier "${m.id}" has no effect`);
      if (m.on === "weapon") {
        assert.equal(m.def, undefined, `weapon modifier "${m.id}" grants defence`);
        assert.equal(m.regen, undefined, `weapon modifier "${m.id}" grants regen`);
      } else {
        assert.equal(m.dmg, undefined, `armour modifier "${m.id}" grants damage`);
        assert.equal(m.stam, undefined, `armour modifier "${m.id}" changes swing stamina`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 35. Station output kinds, batch crafting and consumable stacks
// ---------------------------------------------------------------------------

describe("station output kinds", () => {
  it("each station only makes what its trade implies", () => {
    // A recipe filed at the wrong station is invisible where the player
    // looks for it and baffling where it appears. The map is the current
    // roster; a station learning a new trade is a deliberate data change.
    const allowed: Record<string, string[]> = {
      blacksmith: ["weapon", "mat"],
      armourer: ["armour"],
      alchemist: ["consumable"],
      hand: ["weapon", "consumable"],
      bench: ["armour", "weapon"],
      forge: ["weapon"],
      enchanter: ["weapon", "mat"],
      cook: ["consumable"],
      base_workbench: ["armour", "weapon"],
      base_forge: ["weapon"],
      base_anvil: ["weapon", "armour"],
      base_alchemy: ["consumable"],
      base_rack: ["armour"],
      base_furnace: ["mat", "consumable"],
      base_sawmill: ["mat"],
      base_jeweller: ["armour", "weapon"],
      base_campfire: ["consumable"],
    };
    const seen = new Set<string>();
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      seen.add(r.station);
      assert.ok(allowed[r.station], `recipe "${r.id}" uses unknown station "${r.station}"`);
      assert.ok(
        allowed[r.station].includes(PLAY_ITEMS[r.out].kind),
        `recipe "${r.id}" makes a ${PLAY_ITEMS[r.out].kind} at the ${r.station}`,
      );
    }
    assert.deepEqual([...seen].sort(), Object.keys(allowed).sort(), "station roster drifted");
  });

  it("batch recipes only live at cook and homestead stations", () => {
    // Batching is a homestead/kitchen convenience: town gear stations
    // forge one piece at a time, so a batch there would bypass the
    // per-piece material and level gates.
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      if ((r.n ?? 1) <= 1) continue;
      assert.ok(
        r.station === "cook" || r.station.startsWith("base_"),
        `batch recipe "${r.id}" (x${r.n}) sits at town station "${r.station}"`,
      );
    }
  });
});

describe("consumable stacks", () => {
  it("draughts stack 10, food stacks 20, and the stack tells you which", () => {
    // Stack size is the bag's shorthand: bottled healing (bandage,
    // draughts, tonics, elixirs) stacks 10, cooked food stacks 20. A
    // consumable in the wrong stack would also break batch economics.
    const bottled = [
      "cons_bandage", "cons_draught", "cons_greater_draught", "cons_rot_tonic",
      "cons_last_rites", "cons_home_amethyst_tonic", "cons_home_ruby_elixir",
    ];
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind !== "consumable") continue;
      assert.equal(
        def.stack,
        bottled.includes(def.id) ? 10 : 20,
        `consumable "${def.id}" stacks ${def.stack}`,
      );
    }
    // The strong bottled heals out-heal every food except the hearth
    // feast; bandage and rot tonic are the named low-heal exceptions.
    for (const id of bottled) {
      if (id === "cons_bandage" || id === "cons_rot_tonic") continue;
      assert.ok(PLAY_ITEMS[id].heal >= 60, `bottled "${id}" heals only ${PLAY_ITEMS[id].heal}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 36. Slot-by-kind enum coverage, names and descriptions
// ---------------------------------------------------------------------------

describe("slot by kind", () => {
  it("every kind equips only where it belongs, and every slot is used", () => {
    // The equip UI trusts slot to decide where a piece goes; a weapon in
    // a body slot or a mat that equips would corrupt loadouts and saves.
    const allowed: Record<string, string[]> = {
      coin: ["none"],
      mat: ["none"],
      weapon: ["main"],
      armour: ["off", "head", "chest", "hands", "legs", "feet", "trinket"],
      trinket: ["trinket"],
      consumable: ["none"],
      key: ["none"],
    };
    const usedSlots = new Set<string>();
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.ok(allowed[def.kind], `item "${def.id}" has unknown kind "${def.kind}"`);
      assert.ok(
        allowed[def.kind].includes(def.slot),
        `"${def.id}" (${def.kind}) equips in "${def.slot}"`,
      );
      usedSlots.add(def.slot);
    }
    assert.deepEqual(
      [...usedSlots].sort(),
      ["chest", "feet", "hands", "head", "legs", "main", "none", "off", "trinket"],
      "an equip slot is unused or a new one appeared",
    );
  });
});

describe("names and descriptions", () => {
  it("display names are unique, even ignoring case", () => {
    // Two items sharing a name make shop, bag and quest text ambiguous
    // about which one is meant.
    const names = Object.values(PLAY_ITEMS).map((d) => d.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, "duplicate display name");
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.equal(def.name, def.name.trim(), `"${def.id}" name has stray whitespace`);
      assert.ok(def.name.length >= 3, `"${def.id}" name "${def.name}" is too short to read`);
    }
  });

  it("descriptions are finished sentences; duplicates are only armour templates", () => {
    const byText = new Map<string, string[]>();
    for (const def of Object.values(PLAY_ITEMS)) {
      const desc = DESCRIPTIONS[def.id] ?? "";
      assert.ok(desc.length >= 10, `"${def.id}" description "${desc}" is a stub`);
      assert.ok(desc.length <= 120, `"${def.id}" description runs ${desc.length} chars`);
      assert.ok(desc.endsWith("."), `"${def.id}" description does not end with a full stop`);
      assert.equal(desc, desc.trim(), `"${def.id}" description has stray whitespace`);
      byText.set(desc, [...(byText.get(desc) ?? []), def.id]);
    }
    for (const [text, ids] of byText) {
      if (ids.length === 1) continue;
      // The only repeated text allowed is the templated armour line
      // ("Hands armour, +3 defence.") shared by pieces in the same slot
      // with the same defence, where the template is literally true of
      // each of them.
      const m = text.match(/^(Head|Chest|Hands|Legs|Feet) armour, \+(\d+) defence\.$/);
      assert.ok(m, `description "${text}" is repeated by ${ids.join(", ")}`);
      for (const id of ids) {
        assert.equal(PLAY_ITEMS[id].slot, m[1].toLowerCase(), `"${id}" description names the wrong slot`);
        assert.equal(PLAY_ITEMS[id].defence, Number(m[2]), `"${id}" description states the wrong defence`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 37. Set pieces against their same-tier peers
// ---------------------------------------------------------------------------

describe("set pieces vs peers", () => {
  const all = Object.values(PLAY_ITEMS);
  const rarityRank: Record<string, number> = {
    common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, unique: 5,
  };
  const peersOf = (def: (typeof all)[number]) =>
    all.filter((x) => !x.set && x.kind === "armour" && x.slot === def.slot && x.tier === def.tier);

  it("the only sets worn are the ones with a bonus, in body slots", () => {
    assert.deepEqual(
      [...new Set(all.filter((d) => d.set).map((d) => d.set))].sort(),
      Object.keys(SET_BONUS).sort(),
      "a set tag exists with no bonus, or a bonus with no pieces",
    );
    for (const def of all.filter((d) => d.set)) {
      assert.ok(
        ["head", "chest", "hands", "legs", "feet"].includes(def.slot),
        `set piece "${def.id}" sits in "${def.slot}", outside the five body slots`,
      );
      assert.ok(peersOf(def).length > 0, `set piece "${def.id}" has no same-tier peer to price against`);
      for (const peer of peersOf(def)) {
        assert.ok(
          rarityRank[def.rarity] > rarityRank[peer.rarity],
          `set piece "${def.id}" (${def.rarity}) is no rarer than peer "${peer.id}" (${peer.rarity})`,
        );
      }
    }
  });

  it("houndhide pays a premium for the bonus, not for defence", () => {
    // Every hound piece costs more than any same-slot, same-tier peer
    // while defending no better than the best of them: the crowns buy
    // Pack Runner, and a stat edit that made houndhide both dearest and
    // toughest would obsolete the steel set it sits beside.
    for (const def of all.filter((d) => d.set === "hound")) {
      const peers = peersOf(def);
      assert.ok(
        def.value > Math.max(...peers.map((p) => p.value)),
        `"${def.id}" at ${def.value} is not dearer than every peer`,
      );
      assert.ok(
        def.defence <= Math.max(...peers.map((p) => p.defence)),
        `"${def.id}" defends ${def.defence}, better than every peer, on top of its premium`,
      );
    }
  });

  it("the Black Knight set out-defends the gilded set it shares tier 6 with", () => {
    // Soulbound and legendary, so its only price is the fight: each
    // piece must at least match the homestead gilded piece in its slot,
    // and the set as a whole must beat it, or the reward reads as a
    // downgrade from gear the player can already craft.
    let bkTotal = 0;
    let goldTotal = 0;
    for (const def of all.filter((d) => d.set === "bk")) {
      const gold = PLAY_ITEMS[`arm_home_gold_${def.slot}`];
      assert.ok(gold, `no gilded peer for "${def.id}"`);
      assert.ok(
        def.defence >= gold.defence,
        `"${def.id}" defends ${def.defence}, less than gilded "${gold.id}" at ${gold.defence}`,
      );
      bkTotal += def.defence;
      goldTotal += gold.defence;
    }
    assert.ok(bkTotal > goldTotal, `Black Knight total ${bkTotal} does not beat gilded ${goldTotal}`);
    assert.ok(PLAY_ITEMS.arm_bk_chest.defence > PLAY_ITEMS.arm_home_gold_chest.defence);
    assert.ok(PLAY_ITEMS.arm_bk_legs.defence > PLAY_ITEMS.arm_home_gold_legs.defence);
  });
});

// ---------------------------------------------------------------------------
// 38. Homestead gear: the discount is the point
// ---------------------------------------------------------------------------

describe("homestead gear value", () => {
  const all = Object.values(PLAY_ITEMS);
  const isHome = (id: string) => id.includes("_home_");
  const gear = all.filter((d) => d.kind === "weapon" || d.kind === "armour");

  it("homestead gear is mid-game, tradeable and never top rarity", () => {
    // Stations are built once the homestead stands and outgrown by the
    // tier-7 town ladder; soulbound or legendary home gear would break
    // both the selling economy and the endgame chase.
    const home = gear.filter((d) => isHome(d.id));
    assert.ok(home.length > 0, "no homestead gear at all");
    for (const def of home) {
      assert.ok(def.tier >= 2 && def.tier <= 6, `"${def.id}" is tier ${def.tier}`);
      assert.equal(def.soulbound, false, `"${def.id}" is soulbound homestead gear`);
      assert.ok(
        !["legendary", "unique"].includes(def.rarity),
        `"${def.id}" is ${def.rarity} homestead gear`,
      );
    }
  });

  it("at every shared tier the dearest homestead piece undercuts the dearest town piece", () => {
    for (let tier = 2; tier <= 6; tier++) {
      const home = gear.filter((d) => isHome(d.id) && d.tier === tier && !d.soulbound);
      const town = gear.filter((d) => !isHome(d.id) && d.tier === tier && !d.soulbound);
      assert.ok(home.length > 0 && town.length > 0, `tier ${tier} lacks a home or town side`);
      assert.ok(
        Math.max(...home.map((d) => d.value)) < Math.max(...town.map((d) => d.value)),
        `tier ${tier}: dearest homestead piece is not cheaper than the dearest town piece`,
      );
      assert.ok(
        Math.min(...home.map((d) => d.value)) <= Math.min(...town.map((d) => d.value)),
        `tier ${tier}: cheapest homestead piece costs more than the cheapest town piece`,
      );
    }
  });

  it("same slot and tier, homestead armour is cheaper than every town peer", () => {
    // The silver set matching steel defence for less is the reward for
    // building the stations; a value typo above the town price would
    // silently remove the reason to craft it.
    let compared = 0;
    for (const def of gear.filter((d) => isHome(d.id) && d.kind === "armour")) {
      const peers = gear.filter(
        (x) => !isHome(x.id) && x.kind === "armour" && x.slot === def.slot && x.tier === def.tier && !x.soulbound,
      );
      if (peers.length === 0) continue;
      compared++;
      for (const peer of peers) {
        assert.ok(
          def.value < peer.value,
          `"${def.id}" at ${def.value} is not cheaper than town peer "${peer.id}" at ${peer.value}`,
        );
      }
      // Cheaper, not weaker: only the tier-2 buckler defends less than
      // its town peer, as the first shield a new homestead can raise.
      if (def.id !== "arm_home_buckler") {
        assert.ok(
          def.defence >= Math.min(...peers.map((p) => p.defence)),
          `"${def.id}" defends ${def.defence}, below every town peer`,
        );
      }
    }
    assert.ok(compared >= 10, `only ${compared} homestead armour pieces had a town peer`);
  });

  it("same family and tier, homestead weapons are cheaper and hit at least as hard", () => {
    let compared = 0;
    for (const def of gear.filter((d) => isHome(d.id) && d.kind === "weapon")) {
      const peers = gear.filter(
        (x) => !isHome(x.id) && x.kind === "weapon" && x.family === def.family && x.tier === def.tier && !x.soulbound,
      );
      if (peers.length === 0) continue;
      compared++;
      for (const peer of peers) {
        assert.ok(
          def.value < peer.value,
          `"${def.id}" at ${def.value} is not cheaper than town peer "${peer.id}" at ${peer.value}`,
        );
      }
      assert.ok(
        def.damage >= Math.min(...peers.map((p) => p.damage)),
        `"${def.id}" deals ${def.damage}, below every town peer`,
      );
    }
    assert.ok(compared >= 5, `only ${compared} homestead weapons had a town peer`);
  });
});

// ---------------------------------------------------------------------------
// 39. Recipe economics by crafting world
// ---------------------------------------------------------------------------

describe("recipe economics by world", () => {
  type AnyRecipe = { out: string; n?: number; inputs: { id: string; n: number }[] };
  const outValue = (r: AnyRecipe) => PLAY_ITEMS[r.out].value * (r.n ?? 1);
  const inValue = (r: AnyRecipe) =>
    r.inputs.reduce((sum, i) => sum + PLAY_ITEMS[i.id].value * i.n, 0);

  it("every town recipe with a sellable output is worth more than its inputs", () => {
    // Town crafting is a trade: the smith's margin is baked into item
    // values, so a town recipe at or below input value would mean the
    // finished piece sells for less than its own materials. The only
    // exceptions are the three soulbound axes, which have no price.
    const exceptions: string[] = [];
    for (const r of RECIPES) {
      if (outValue(r) > inValue(r)) continue;
      exceptions.push(r.id);
      assert.equal(PLAY_ITEMS[r.out].soulbound, true, `"${r.id}" crafts at a loss in town`);
      assert.equal(outValue(r), 0, `"${r.id}" output has a price but crafts at a loss`);
    }
    assert.deepEqual(exceptions.sort(), [
      "recipe_crownbreaker_axe",
      "recipe_fangbreaker",
      "recipe_heartwood_axe",
    ]);
  });

  it("homestead gear mostly crafts at a sell-price loss, capping any money loop", () => {
    // The mirror image at home: gear values sit below material cost for
    // most pieces, so gathering, crafting and selling cannot print
    // crowns. No homestead gear recipe may clear even 1.5x its inputs.
    const gear = BASE_RECIPES.filter((r) =>
      ["weapon", "armour"].includes(PLAY_ITEMS[r.out].kind),
    );
    assert.ok(gear.length >= 30, `only ${gear.length} homestead gear recipes`);
    const atLoss = gear.filter((r) => outValue(r) < inValue(r));
    assert.ok(
      atLoss.length > gear.length / 2,
      `only ${atLoss.length}/${gear.length} homestead gear recipes craft at a loss`,
    );
    for (const r of gear) {
      assert.ok(
        outValue(r) <= inValue(r) * 1.5,
        `"${r.id}" returns ${outValue(r)} from ${inValue(r)} of inputs`,
      );
    }
  });

  it("batch recipes never lose value, and brick exactly breaks even", () => {
    // Batching is the homestead/kitchen convenience for staples; a batch
    // worth less than its inputs would punish the player for using the
    // station built for bulk work.
    const batch = [...RECIPES, ...BASE_RECIPES].filter((r) => (r.n ?? 1) > 1);
    assert.ok(batch.length >= 5, `only ${batch.length} batch recipes`);
    for (const r of batch) {
      assert.ok(
        outValue(r) >= inValue(r),
        `batch "${r.id}" yields ${outValue(r)} from ${inValue(r)} of inputs`,
      );
    }
    const brick = BASE_RECIPES.find((r) => r.id === "recipe_home_brick");
    assert.ok(brick, "brick batch recipe missing");
    assert.equal(outValue(brick), inValue(brick), "brick no longer breaks exactly even");
  });
});

// ---------------------------------------------------------------------------
// 40. Passive roster by weapon family
// ---------------------------------------------------------------------------

describe("passive roster by family", () => {
  const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
  const byFamily = (family: string) => weapons.filter((d) => d.family === family);

  it("spear, mace and greatsword share one family passive, uniques excepted", () => {
    // Reach/Stun/Heavy are the family's identity in the bag: every
    // tradeable piece that carries a passive carries the same text, so
    // upgrading within the family never silently changes the rule.
    const shared: Record<string, string> = {
      spear: "Reach: strikes from further away.",
      mace: "Stun: heavy swings stagger longer.",
      greatsword: "Heavy: slow, but each heavy swing breaks guards.",
    };
    for (const [family, text] of Object.entries(shared)) {
      const carriers = byFamily(family).filter((d) => d.passive && d.rarity !== "unique");
      assert.ok(carriers.length >= 2, `family "${family}" has under two passive carriers`);
      for (const d of carriers) {
        assert.equal(d.passive, text, `"${d.id}" breaks the ${family} family passive`);
      }
    }
    // The passive-less members are named, not a silent gap: a homestead
    // tong spear and Stevie's flipper.
    const silent = ["spear", "mace", "greatsword"]
      .flatMap((f) => byFamily(f))
      .filter((d) => !d.passive)
      .map((d) => d.id)
      .sort();
    assert.deepEqual(silent, ["wpn_home_tongspear", "wpn_stevie_flipper"]);
  });

  it("every bow and staff carries a passive; no dagger or fists ever does", () => {
    // Bows and staves are defined by their passive (Loose/Ember) from
    // their tier-2 debut; daggers and fists stay plain at every tier,
    // including the tier-7 graveiron dagger.
    for (const family of ["bow", "staff"]) {
      for (const d of byFamily(family)) {
        assert.ok(d.passive, `${family} "${d.id}" carries no passive`);
      }
    }
    for (const family of ["dagger", "fists"]) {
      for (const d of byFamily(family)) {
        assert.equal(d.passive, undefined, `${family} "${d.id}" gained a passive`);
      }
    }
    // Bow passives graduate: Loose up to tier 4, then named upgrades.
    for (const d of byFamily("bow")) {
      if (d.tier <= 4) assert.match(d.passive!, /^Loose:/, `bow "${d.id}" lost Loose early`);
      else assert.doesNotMatch(d.passive!, /^Loose:/, `bow "${d.id}" kept Loose past tier 4`);
    }
  });

  it("sword and axe passives are earned, not family-wide", () => {
    // Swords only carry a passive when fire or unique; the one axe
    // passive is the iron axe's Cleave, and the soulbound axes carry
    // none — pinning both stops a copy-paste passive spreading.
    for (const d of byFamily("sword").filter((w) => w.passive)) {
      assert.ok(
        d.element === "fire" || d.rarity === "unique",
        `sword "${d.id}" has a passive but is neither fire nor unique`,
      );
    }
    const axePassives = byFamily("axe").filter((d) => d.passive).map((d) => d.id);
    assert.deepEqual(axePassives, ["wpn_iron_axe"]);
    const silentSoulbound = weapons
      .filter((d) => d.soulbound && !d.passive)
      .map((d) => d.id)
      .sort();
    assert.deepEqual(silentSoulbound, [
      "wpn_crownbreaker_axe",
      "wpn_heartwood_axe",
      "wpn_stevie_flipper",
    ]);
  });

  it("pick passives only promise mining the pick can actually do", () => {
    // A pick's passive names the ore it breaks; that ore's tier must be
    // reachable by the pick itself (a pick mines nodes up to its tier).
    const picks = byFamily("pick").filter((d) => d.passive);
    assert.deepEqual(
      picks.map((d) => d.id).sort(),
      ["wpn_cookie_pick", "wpn_fangbreaker", "wpn_soulbreaker_pick"],
    );
    for (const d of picks) {
      assert.equal(d.soulbound, true, `passive pick "${d.id}" is tradeable`);
      assert.ok(d.tier >= 4, `passive pick "${d.id}" arrives before tier 4`);
    }
    // Tradeable picks stay passive-free: their tier number is the promise.
    for (const d of byFamily("pick").filter((w) => !w.soulbound)) {
      assert.equal(d.passive, undefined, `tradeable pick "${d.id}" gained a passive`);
    }
  });
});

// ---------------------------------------------------------------------------
// 41. Consumable healing by crafting station
// ---------------------------------------------------------------------------

describe("consumable healing by station", () => {
  const all = [...RECIPES, ...BASE_RECIPES];
  const cons = all.filter((r) => PLAY_ITEMS[r.out].kind === "consumable");
  const healOf = (r: (typeof cons)[number]) => PLAY_ITEMS[r.out].heal;

  it("each station's best heal sits in its own band", () => {
    // Where you make a consumable caps how strong it is: hands and
    // campfire keep you alive early, the cook feeds you, and only
    // alchemy (town or homestead) bottles the big heals. A recipe
    // moved to the wrong station would break that ladder silently.
    const bands: Record<string, [number, number]> = {
      hand: [28, 28],
      base_campfire: [18, 75],
      cook: [30, 90],
      base_furnace: [55, 110],
      base_alchemy: [32, 150],
      alchemist: [25, 160],
    };
    for (const [station, [lo, hi]] of Object.entries(bands)) {
      const rs = cons.filter((r) => r.station === station);
      assert.ok(rs.length > 0, `station "${station}" makes no consumables`);
      assert.equal(Math.min(...rs.map(healOf)), lo, `"${station}" weakest heal moved`);
      assert.equal(Math.max(...rs.map(healOf)), hi, `"${station}" best heal moved`);
    }
    assert.deepEqual(
      [...new Set(cons.map((r) => r.station))].sort(),
      Object.keys(bands).sort(),
      "a new consumable station appeared without a heal band",
    );
  });

  it("big heals are level-gated wherever they are made", () => {
    // Heal 90+ never unlocks before level 4, and the two 150+ heals
    // sit at levels 10 and 14 — the station cannot be used to skip
    // the consumable unlock ladder.
    for (const r of cons) {
      if (healOf(r) >= 90) {
        assert.ok((r.level ?? 1) >= 4, `"${r.id}" heals ${healOf(r)} at level ${r.level ?? 1}`);
      }
      if (healOf(r) >= 150) {
        assert.ok((r.level ?? 1) >= 10, `"${r.id}" heals ${healOf(r)} at level ${r.level ?? 1}`);
      }
    }
    const lvl1Best = Math.max(...cons.filter((r) => (r.level ?? 1) === 1).map(healOf));
    assert.equal(lvl1Best, 65, "best level-1 heal moved");
  });

  it("only roast and stew are made in both worlds, at the same level", () => {
    // The town cook and the homestead campfire share exactly two
    // dishes; both unlock at the same level in either world, so
    // building a campfire never unlocks food early.
    const byOut = new Map<string, typeof cons>();
    for (const r of cons) byOut.set(r.out, [...(byOut.get(r.out) ?? []), r]);
    const shared = [...byOut.entries()].filter(([, rs]) => rs.length > 1);
    assert.deepEqual(shared.map(([out]) => out).sort(), ["cons_roast", "cons_stew"]);
    for (const [out, rs] of shared) {
      assert.deepEqual(
        rs.map((r) => r.station).sort(),
        ["base_campfire", "cook"],
        `"${out}" is made somewhere unexpected`,
      );
      assert.equal(
        new Set(rs.map((r) => r.level ?? 1)).size,
        1,
        `"${out}" unlocks at different levels by world`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 42. Material words in ids agree with tier
// ---------------------------------------------------------------------------

describe("material id tokens vs tier", () => {
  const items = Object.values(PLAY_ITEMS);
  const withToken = (token: string) =>
    items.filter((d) => d.id.split("_").includes(token));

  it("metal tokens pin their tier exactly", () => {
    // The id is how other data (drops, shops, seeds) refers to a
    // piece, and the material word in it is a tier promise: copper
    // and bronze are tier 3, steel tier 5, blackiron tier 6,
    // graveiron tier 7. A mis-tiered piece would read wrong in
    // every table that lists it by id.
    const pinned: Record<string, number> = {
      copper: 3,
      bronze: 3,
      steel: 5,
      blackiron: 6,
      graveiron: 7,
    };
    for (const [token, tier] of Object.entries(pinned)) {
      const hits = withToken(token);
      assert.ok(hits.length >= 3, `token "${token}" has under three items`);
      for (const d of hits) {
        assert.equal(d.tier, tier, `"${d.id}" is ${token} but tier ${d.tier}`);
      }
    }
  });

  it("silver and gold gear sits one tier above its raw metal", () => {
    // Raw silver/gold (and their bars) are the material tier; the
    // homestead gear worked from them is one tier up. Pinning the
    // offset stops a silver piece drifting to steel's tier or below
    // its own ore.
    for (const [token, matTier] of [["silver", 4], ["gold", 5]] as const) {
      for (const d of withToken(token)) {
        const expected = d.kind === "mat" ? matTier : matTier + 1;
        assert.equal(d.tier, expected, `"${d.id}" (${d.kind}) is tier ${d.tier}, expected ${expected}`);
      }
    }
  });

  it("early material tokens never reach the metal tiers", () => {
    // Flint, stone, leather and oak are the opening materials: even
    // the best piece named for them stays at tier 3 or below, so the
    // first metal tiers always outrank them by name as well as stats.
    const caps: Record<string, number> = { flint: 0, leather: 1, stone: 2, oak: 3 };
    for (const [token, cap] of Object.entries(caps)) {
      const hits = withToken(token);
      assert.ok(hits.length > 0, `token "${token}" vanished`);
      for (const d of hits) {
        assert.ok(d.tier <= cap, `"${d.id}" is ${token} but tier ${d.tier}`);
      }
      assert.equal(Math.max(...hits.map((d) => d.tier)), cap, `"${token}" no longer reaches tier ${cap}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 43. Cross-world crafting dependencies
// ---------------------------------------------------------------------------

describe("cross-world crafting dependencies", () => {
  const all = [...RECIPES, ...BASE_RECIPES];
  const makers = new Map<string, typeof all>();
  for (const r of all) makers.set(r.out, [...(makers.get(r.out) ?? []), r]);
  const isHome = (station: string) => station.startsWith("base_");

  it("only three recipes depend solely on the other world's crafting", () => {
    // Town and homestead crafting are meant to stand alone: a craftable
    // input should have a maker in the same world. Exactly three
    // recipes break that, all through refined mats — town steel and
    // ember shards need homestead charcoal (mat_coal is only made at
    // base_furnace), and the homestead ruby blade needs a town-made
    // ember shard. Pinning the list stops a new silent dependency
    // making one world unplayable without the other.
    const cross: string[] = [];
    for (const r of all) {
      for (const inp of r.inputs) {
        const ms = makers.get(inp.id);
        if (!ms) continue;
        if (!ms.some((m) => isHome(m.station) === isHome(r.station))) {
          cross.push(`${r.id} needs ${inp.id}`);
        }
      }
    }
    assert.deepEqual(cross.sort(), [
      "recipe_ember_shard needs mat_coal",
      "recipe_home_ruby_blade needs mat_ember_shard",
      "recipe_steel needs mat_coal",
    ]);
  });

  it("coal and ember shards each have exactly one maker, in opposite worlds", () => {
    // The two mats behind the cross-world exceptions: if either gained
    // a second maker the exception list above would shrink, and if a
    // maker moved station it would grow — either change should be a
    // deliberate data edit, not a side effect.
    assert.deepEqual(
      (makers.get("mat_coal") ?? []).map((r) => r.station),
      ["base_furnace"],
    );
    assert.deepEqual(
      (makers.get("mat_ember_shard") ?? []).map((r) => r.station),
      ["enchanter"],
    );
  });
});

// ---------------------------------------------------------------------------
// 44. Material words in display names agree with tier
// ---------------------------------------------------------------------------

describe("material words in names vs tier", () => {
  const items = Object.values(PLAY_ITEMS);
  const named = (word: string) =>
    items.filter((d) => d.name.split(/\s+/).includes(word));

  it("single-material name words pin their tier exactly", () => {
    // §42 pinned material tokens in ids; the display name makes the
    // same promise to the player. Bronze/copper read tier 3, steel 5,
    // houndhide 5, black/gilded/knight 6 — a piece renamed or
    // re-tiered out of line would mislead every shop and loot list.
    const pinned: Record<string, number> = {
      Bronze: 3,
      Copper: 3,
      Steel: 5,
      Houndhide: 5,
      Black: 6,
      Gilded: 6,
      Knight: 6,
    };
    for (const [word, tier] of Object.entries(pinned)) {
      const hits = named(word);
      assert.ok(hits.length >= 3, `name word "${word}" has under three items`);
      for (const d of hits) {
        assert.equal(d.tier, tier, `"${d.name}" (${d.id}) is tier ${d.tier}, expected ${tier}`);
      }
    }
  });

  it("iron in a name is tiered by its qualifier", () => {
    // Plain "Iron" is tier 4, "Black Iron" tier 6 and "Grave Iron"
    // tier 7; the qualifier is the whole tier signal, so no iron-named
    // piece may sit outside its qualifier's tier.
    for (const d of items) {
      if (/\bGrave Iron\b/.test(d.name)) {
        assert.equal(d.tier, 7, `"${d.name}" (${d.id}) is tier ${d.tier}`);
      } else if (/\bBlack Iron\b/.test(d.name)) {
        assert.equal(d.tier, 6, `"${d.name}" (${d.id}) is tier ${d.tier}`);
      } else if (/\bIron\b/.test(d.name)) {
        assert.equal(d.tier, 4, `"${d.name}" (${d.id}) is tier ${d.tier}`);
      }
    }
  });

  it("grave iron in a description means tier 7", () => {
    // Descriptions that claim grave iron construction belong only to
    // the tier-7 grave iron pieces (plus the two soulbound uniques
    // forged from it); a lower-tier piece borrowing the phrase would
    // oversell itself in its own tooltip.
    const hits = items.filter((d) =>
      (DESCRIPTIONS[d.id] ?? "").toLowerCase().includes("grave iron"),
    );
    assert.ok(hits.length >= 5, "grave iron descriptions vanished");
    for (const d of hits) {
      assert.equal(d.tier, 7, `"${d.id}" claims grave iron at tier ${d.tier}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 45. Armour slot words in names agree with slot
// ---------------------------------------------------------------------------

describe("armour slot words in names", () => {
  const items = Object.values(PLAY_ITEMS);
  const named = (word: string) =>
    items.filter((d) => d.name.split(/\s+/).includes(word));

  it("garment words pin the slot they equip in", () => {
    // The name is what a player reads in loot and shop lists before
    // equipping: a "Helm" that equipped as chest, or "Greaves" for
    // hands, would be a data bug the slot field alone cannot catch.
    const pinned: Record<string, string> = {
      Helm: "head",
      Cuirass: "chest",
      Coat: "chest",
      Gauntlets: "hands",
      Bracers: "hands",
      Greaves: "legs",
      Legplates: "legs",
      Boots: "feet",
      Sabatons: "feet",
      Amulet: "trinket",
    };
    for (const [word, slot] of Object.entries(pinned)) {
      const hits = named(word);
      assert.ok(hits.length >= 2, `name word "${word}" has under two items`);
      for (const d of hits) {
        assert.equal(d.slot, slot, `"${d.name}" (${d.id}) equips in "${d.slot}", expected "${slot}"`);
      }
    }
  });

  it("anything called a shield is an off-hand shield", () => {
    // Shield in the name promises the off slot and the shield family
    // the held-model lookup keys on (§12); a shield-named piece
    // missing either would render or equip wrong.
    const hits = named("Shield");
    assert.ok(hits.length >= 5, "shield-named items vanished");
    for (const d of hits) {
      assert.equal(d.slot, "off", `"${d.name}" (${d.id}) slot is "${d.slot}"`);
      assert.equal(d.family, "shield", `"${d.name}" (${d.id}) family is "${d.family}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// 46. Weapon type words in names agree with family
// ---------------------------------------------------------------------------

describe("weapon type words in names", () => {
  const items = Object.values(PLAY_ITEMS);
  const named = (word: string) =>
    items.filter((d) => d.name.split(/\s+/).includes(word));

  it("type words pin the weapon family (and so the moveset)", () => {
    // Family drives moveset, reach and stamina bands (§15/§19); the
    // type word in the name is the player's only preview of that. A
    // "Spear" in the sword family would swing wrong for its name.
    const pinned: Record<string, string> = {
      Sword: "sword",
      Greatsword: "greatsword",
      Axe: "axe",
      Hatchet: "axe",
      Mace: "mace",
      Spear: "spear",
      Staff: "staff",
      Pick: "pick",
      Pickaxe: "pick",
      Bow: "bow",
    };
    for (const [word, family] of Object.entries(pinned)) {
      const hits = named(word);
      assert.ok(hits.length >= 2, `name word "${word}" has under two items`);
      for (const d of hits) {
        assert.equal(d.kind, "weapon", `"${d.name}" (${d.id}) is kind "${d.kind}"`);
        assert.equal(d.family, family, `"${d.name}" (${d.id}) family is "${d.family}", expected "${family}"`);
      }
    }
  });

  it("blade and longsword names stay in the sword families", () => {
    // The two loose type words: "Blade" spans sword and greatsword
    // (the ruby blade is a greatsword), and "Longsword" covers
    // Finlay's greatsword-family unique and the silver sword — but
    // neither word may wander into another family.
    for (const word of ["Blade", "Longsword"]) {
      const hits = named(word);
      assert.ok(hits.length >= 2, `name word "${word}" has under two items`);
      for (const d of hits) {
        assert.ok(
          d.family === "sword" || d.family === "greatsword",
          `"${d.name}" (${d.id}) family is "${d.family}"`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 47. Refined-material form words (Ore / Bar / Ingot / Brick / Plank / Pane)
// ---------------------------------------------------------------------------

describe("refined material form words", () => {
  const items = Object.values(PLAY_ITEMS);
  const mats = items.filter((d) => d.kind === "mat");
  const named = (word: string) =>
    mats.filter((d) => d.name.split(/\s+/).includes(word));
  const makers = (id: string) =>
    [...RECIPES, ...BASE_RECIPES].filter((r) => r.out === id);

  it("ore is raw: tin, silver and gold, never craftable, tiers and values rise", () => {
    // "Ore" in the name promises a mined raw material. If an ore
    // became craftable, or a refined bar were renamed ore, the
    // gather-then-smelt loop the names teach would break silently.
    const ores = named("Ore").sort((a, b) => a.tier - b.tier);
    assert.deepEqual(
      ores.map((d) => d.id),
      ["mat_tin", "mat_silver", "mat_gold"],
    );
    for (let i = 1; i < ores.length; i++) {
      assert.ok(ores[i].tier > ores[i - 1].tier, "ore tiers must rise");
      assert.ok(ores[i].value > ores[i - 1].value, "ore values must rise");
    }
    for (const d of ores) {
      assert.equal(makers(d.id).length, 0, `"${d.id}" is ore but craftable`);
    }
  });

  it("bars and the steel ingot are smelted from metal plus coal", () => {
    // Every Bar/Ingot is a furnace product: craftable, and every
    // recipe for one burns coal alongside the metal. Silver and
    // gold bars keep their ore's tier and are worth over 2.5x it;
    // bronze is the alloy, copper plus tin.
    const refined = [...named("Bar"), ...named("Ingot")];
    assert.deepEqual(
      refined.map((d) => d.id).sort(),
      ["mat_bronze_bar", "mat_gold_bar", "mat_silver_bar", "mat_steel"],
    );
    for (const d of refined) {
      const recipes = makers(d.id);
      assert.ok(recipes.length >= 1, `"${d.id}" is refined but uncraftable`);
      for (const r of recipes) {
        assert.ok(
          r.inputs.some((i) => i.id === "mat_coal"),
          `"${r.id}" smelts "${d.id}" without coal`,
        );
      }
    }
    for (const [bar, ore] of [
      ["mat_silver_bar", "mat_silver"],
      ["mat_gold_bar", "mat_gold"],
    ] as const) {
      assert.equal(PLAY_ITEMS[bar].tier, PLAY_ITEMS[ore].tier, `${bar} tier drifted from its ore`);
      assert.ok(
        PLAY_ITEMS[bar].value > 2.5 * PLAY_ITEMS[ore].value,
        `${bar} is not worth smelting over ${ore}`,
      );
      assert.ok(
        makers(bar).every((r) => r.inputs.some((i) => i.id === ore)),
        `${bar} must be smelted from ${ore}`,
      );
    }
    const bronze = makers("mat_bronze_bar");
    assert.equal(bronze.length, 1);
    assert.ok(bronze[0].inputs.some((i) => i.id === "mat_copper"), "bronze needs copper");
    assert.ok(bronze[0].inputs.some((i) => i.id === "mat_tin"), "bronze needs tin");
  });

  it("brick, plank and pane are cheap homestead-only building mats", () => {
    // The building-material forms are made at the homestead, never
    // in town, and stay cheap and low-tier so settlement building
    // is not gated behind endgame materials.
    const building = [...named("Brick"), ...named("Plank"), ...named("Pane")];
    assert.deepEqual(
      building.map((d) => d.id).sort(),
      ["mat_brick", "mat_glass", "mat_plank"],
    );
    for (const d of building) {
      assert.ok(d.tier <= 3, `"${d.id}" tier ${d.tier} gates building too late`);
      assert.ok(d.value <= 4, `"${d.id}" value ${d.value} is not cheap`);
      const recipes = makers(d.id);
      assert.ok(recipes.length >= 1, `"${d.id}" is uncraftable`);
      for (const r of recipes) {
        assert.ok(r.station.startsWith("base_"), `"${r.id}" makes "${d.id}" in town`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 48. Low-tier binder inputs in high-tier recipes
// ---------------------------------------------------------------------------

describe("binder inputs in high-tier recipes", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("only eight named inputs ever sit 3+ tiers below their output", () => {
    // Leather grips, wooden hafts and bone fittings legitimately
    // bind high-tier gear, so big tier gaps exist — but only from
    // this named binder set. A new 3+-tier gap from any other
    // material would mean a recipe quietly stopped needing
    // tier-appropriate materials.
    const binders = new Set<string>();
    for (const r of all) {
      const out = PLAY_ITEMS[r.out];
      for (const i of r.inputs) {
        if (out.tier - PLAY_ITEMS[i.id].tier >= 3) binders.add(i.id);
      }
    }
    assert.deepEqual(
      [...binders].sort(),
      [
        "gem_amethyst",
        "herb_marigold",
        "mat_bone",
        "mat_flint",
        "mat_leather",
        "mat_plank",
        "mat_stone",
        "mat_wood",
      ],
    );
    // Apart from the amethyst set into a staff and the marigold in
    // an ember shard, every binder is a tier 0-1 staple.
    for (const id of binders) {
      if (id === "gem_amethyst") continue;
      assert.ok(PLAY_ITEMS[id].tier <= 1, `"${id}" binder is tier ${PLAY_ITEMS[id].tier}`);
    }
  });

  it("tier 4+ gear always consumes something within one tier of itself", () => {
    // Binders may pad a recipe, but from tier 4 up the headline
    // material must be present: no grave-iron sword forged from
    // wood and leather alone. The only gear with no near-tier
    // input is the tier 2-3 starter set.
    const starterOnly: string[] = [];
    for (const r of all) {
      const out = PLAY_ITEMS[r.out];
      if (out.kind !== "weapon" && out.kind !== "armour") continue;
      const maxIn = Math.max(...r.inputs.map((i) => PLAY_ITEMS[i.id].tier));
      if (maxIn < out.tier - 1) {
        assert.ok(
          out.tier <= 3,
          `"${r.id}" makes tier ${out.tier} gear from tier ${maxIn} inputs at best`,
        );
        starterOnly.push(r.id);
      }
    }
    assert.ok(starterOnly.length >= 5, "starter-gear exceptions vanished");
    assert.ok(starterOnly.length <= 10, `starter exceptions grew: ${starterOnly.join(", ")}`);
  });
});

// ---------------------------------------------------------------------------
// 49. Consumable form words and homestead-only consumables
// ---------------------------------------------------------------------------

describe("consumable form words", () => {
  const cons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable");
  const makers = (id: string) =>
    [...RECIPES, ...BASE_RECIPES].filter((r) => r.out === id);

  it("the draught ladder heals more at every named step", () => {
    // Plain, Greater, Last Rites: the names promise a strict
    // upgrade path, and "Greater" is used nowhere else in the game,
    // so the word always means this draught.
    const draughts = cons.filter((d) => d.name.split(/\s+/).includes("Draught"));
    assert.deepEqual(
      draughts.map((d) => d.id).sort(),
      ["cons_draught", "cons_greater_draught", "cons_last_rites"],
    );
    assert.ok(PLAY_ITEMS.cons_draught.heal! < PLAY_ITEMS.cons_greater_draught.heal!);
    assert.ok(PLAY_ITEMS.cons_greater_draught.heal! < PLAY_ITEMS.cons_last_rites.heal!);
    const greater = Object.values(PLAY_ITEMS).filter((d) =>
      d.name.split(/\s+/).includes("Greater"),
    );
    assert.deepEqual(greater.map((d) => d.id), ["cons_greater_draught"]);
  });

  it("bottled forms stack to 10 and cooked forms to 20", () => {
    // Draught/Tonic/Elixir are bottled and stack 10; the cooked
    // forms (pie, roast, stew and friends) stack 20. The form
    // word in the name is how a player predicts the stack size.
    for (const word of ["Draught", "Tonic", "Elixir"]) {
      const hits = cons.filter((d) => d.name.split(/\s+/).includes(word));
      assert.ok(hits.length >= 1, `no ${word} consumable`);
      for (const d of hits) assert.equal(d.stack, 10, `"${d.id}" stack is ${d.stack}`);
    }
    for (const word of ["Pie", "Stew", "Broth", "Loaf", "Flatbread", "Feast", "Jerky", "Skewer"]) {
      const hits = cons.filter((d) => d.name.split(/\s+/).includes(word));
      assert.ok(hits.length >= 1, `no ${word} consumable`);
      for (const d of hits) assert.equal(d.stack, 20, `"${d.id}" stack is ${d.stack}`);
    }
    // Roast hides inside "Spit-Roast", so match it as a substring.
    const roasts = cons.filter((d) => d.name.includes("Roast"));
    assert.ok(roasts.length >= 3, "roast consumables vanished");
    for (const d of roasts) assert.equal(d.stack, 20, `"${d.id}" stack is ${d.stack}`);
  });

  it("cons_home_ consumables are homestead-only, the rest have a town maker", () => {
    // The home_ id prefix is a promise about where a consumable
    // can be made: homestead stations only. Every other
    // consumable keeps at least one town (or hand) recipe, even
    // the roast and stew that also have homestead twins.
    const home = cons.filter((d) => d.id.startsWith("cons_home_"));
    assert.equal(home.length, 8);
    for (const d of home) {
      const recipes = makers(d.id);
      assert.ok(recipes.length >= 1, `"${d.id}" is uncraftable`);
      for (const r of recipes) {
        assert.ok(r.station.startsWith("base_"), `"${r.id}" makes "${d.id}" in town`);
      }
    }
    for (const d of cons.filter((c) => !c.id.startsWith("cons_home_"))) {
      assert.ok(
        makers(d.id).some((r) => !r.station.startsWith("base_")),
        `"${d.id}" has no town maker but no home_ prefix`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 50. Ungated (level-absent) recipes are the starter set
// ---------------------------------------------------------------------------

describe("ungated starter recipes", () => {
  it("recipes without a level make only common or uncommon, tier 4 at most", () => {
    // An absent level means "available from level 1" (see
    // RecipeDef). That starter set must stay humble: nothing
    // soulbound, unique or legendary, and tier 4 is reached by
    // exactly three named recipes.
    const ungated = [...RECIPES, ...BASE_RECIPES].filter((r) => r.level === undefined);
    assert.equal(RECIPES.filter((r) => r.level === undefined).length, 15);
    assert.equal(BASE_RECIPES.filter((r) => r.level === undefined).length, 22);
    for (const r of ungated) {
      const out = PLAY_ITEMS[r.out];
      assert.ok(out.tier <= 4, `"${r.id}" is ungated but makes tier ${out.tier}`);
      assert.ok(
        out.rarity === "common" || out.rarity === "uncommon",
        `"${r.id}" is ungated but makes ${out.rarity} "${out.id}"`,
      );
      assert.ok(!out.soulbound, `"${r.id}" is ungated but makes soulbound "${out.id}"`);
    }
    assert.deepEqual(
      ungated.filter((r) => PLAY_ITEMS[r.out].tier === 4).map((r) => r.id).sort(),
      ["recipe_home_blade", "recipe_home_rivet_iron", "recipe_ironwood_spear"],
    );
  });

  it("level gating starts at 2 in town and 4 at the homestead", () => {
    // Town crafting introduces its first gate almost immediately;
    // the homestead leaves a wider ungated starter set and only
    // starts gating at level 4.
    const townGated = RECIPES.filter((r) => r.level !== undefined);
    const baseGated = BASE_RECIPES.filter((r) => r.level !== undefined);
    assert.equal(Math.min(...townGated.map((r) => r.level!)), 2);
    assert.equal(Math.min(...baseGated.map((r) => r.level!)), 4);
  });
});

// ---------------------------------------------------------------------------
// 51. Upgrade-in-place recipes: gear/consumable inputs
// ---------------------------------------------------------------------------

describe("upgrade-in-place recipes", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("armour, keys and coin are never recipe inputs", () => {
    // Crafting consumes materials, and occasionally a weapon or a
    // lesser brew to upgrade — never a worn piece, a key or money.
    for (const r of all) {
      for (const input of r.inputs) {
        const kind = PLAY_ITEMS[input.id].kind;
        assert.ok(
          kind === "mat" || kind === "weapon" || kind === "consumable",
          `"${r.id}" consumes ${kind} "${input.id}"`,
        );
      }
    }
  });

  it("exactly six recipes upgrade a weapon, always within its family", () => {
    // The bow line is one long upgrade chain (hunting -> oak ->
    // horn -> ironwood -> ember); the copper pick reforges the
    // stone pick; the ember sword reforges steel at the same tier
    // and gains fire. Every other weapon is crafted from raw mats.
    const upgrades = all.filter((r) =>
      r.inputs.some((i) => PLAY_ITEMS[i.id].kind === "weapon"),
    );
    assert.deepEqual(
      upgrades.map((r) => r.id).sort(),
      [
        "recipe_copper_pick",
        "recipe_ember_bow",
        "recipe_ember_sword",
        "recipe_horn_recurve",
        "recipe_ironwood_warbow",
        "recipe_oak_longbow",
      ],
    );
    for (const r of upgrades) {
      const base = PLAY_ITEMS[r.inputs.find((i) => PLAY_ITEMS[i.id].kind === "weapon")!.id];
      const out = PLAY_ITEMS[r.out];
      assert.equal(out.kind, "weapon", `"${r.id}" upgrades a weapon into ${out.kind}`);
      assert.equal(out.family, base.family, `"${r.id}" changes family ${base.family} -> ${out.family}`);
      assert.ok(out.damage > base.damage, `"${r.id}" output does not out-damage its base`);
      if (r.id === "recipe_ember_sword") {
        assert.equal(out.tier, base.tier);
        assert.equal(base.element, "none");
        assert.equal(out.element, "fire");
      } else {
        assert.equal(out.tier, base.tier + 1, `"${r.id}" skips a tier`);
      }
    }
  });

  it("exactly four recipes refine a consumable, always to a stronger heal", () => {
    // Draught -> greater -> last rites in town; salve -> balm and
    // amethyst tonic -> ruby elixir at the homestead. The refined
    // brew always heals more, costs more and unlocks later.
    const refinements = all.filter((r) =>
      r.inputs.some((i) => PLAY_ITEMS[i.id].kind === "consumable"),
    );
    assert.deepEqual(
      refinements.map((r) => r.id).sort(),
      [
        "recipe_greater_draught",
        "recipe_home_balm",
        "recipe_home_ruby_elixir",
        "recipe_last_rites",
      ],
    );
    for (const r of refinements) {
      const base = PLAY_ITEMS[r.inputs.find((i) => PLAY_ITEMS[i.id].kind === "consumable")!.id];
      const out = PLAY_ITEMS[r.out];
      assert.equal(out.kind, "consumable");
      assert.ok(out.heal > base.heal, `"${r.id}" refines ${base.heal} heal into ${out.heal}`);
      assert.ok(out.value > base.value, `"${r.id}" output is not dearer than its base`);
    }
  });
});

// ---------------------------------------------------------------------------
// 52. Gems and herbs: the alchemy/jewellery raw materials
// ---------------------------------------------------------------------------

describe("gems and herbs", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("the three gems climb tier, rarity and value together", () => {
    const gems = ["gem_amethyst", "gem_sapphire", "gem_ruby"].map((id) => PLAY_ITEMS[id]);
    assert.deepEqual(gems.map((g) => g.tier), [3, 5, 6]);
    assert.deepEqual(gems.map((g) => g.rarity), ["uncommon", "rare", "rare"]);
    assert.deepEqual(gems.map((g) => g.value), [30, 60, 90]);
    for (const g of gems) {
      assert.equal(g.kind, "mat");
      assert.equal(g.stack, 50, `"${g.id}" should stack like a gem`);
    }
    // No other gem_ items exist.
    assert.deepEqual(
      Object.keys(PLAY_ITEMS).filter((id) => id.startsWith("gem_")).sort(),
      ["gem_amethyst", "gem_ruby", "gem_sapphire"],
    );
  });

  it("jewellery is set with two gems and the matching bar metal", () => {
    // Amethyst ring (bronze), sapphire amulet (silver), ruby
    // amulet (gold): each piece keeps its gem's tier, defends
    // more than the last and unlocks later. The circlet is the
    // only piece set with two different gems.
    const pieces: [string, string, string][] = [
      ["recipe_home_amethyst_ring", "gem_amethyst", "mat_bronze_bar"],
      ["recipe_home_sapphire_amulet", "gem_sapphire", "mat_silver_bar"],
      ["recipe_home_ruby_amulet", "gem_ruby", "mat_gold_bar"],
    ];
    let lastDefence = 0;
    let lastLevel = 0;
    for (const [recipeId, gemId, barId] of pieces) {
      const r = all.find((x) => x.id === recipeId)!;
      assert.equal(r.station, "base_jeweller");
      assert.equal(r.inputs.find((i) => i.id === gemId)?.n, 2, `"${recipeId}" gem count`);
      assert.ok(r.inputs.some((i) => i.id === barId), `"${recipeId}" should use ${barId}`);
      const out = PLAY_ITEMS[r.out];
      assert.equal(out.tier, PLAY_ITEMS[gemId].tier, `"${out.id}" tier vs its gem`);
      assert.ok(out.defence > lastDefence, `"${out.id}" does not out-defend the previous piece`);
      assert.ok((r.level ?? 1) > lastLevel, `"${recipeId}" does not unlock later`);
      lastDefence = out.defence;
      lastLevel = r.level ?? 1;
    }
    const circlet = all.find((x) => x.id === "recipe_home_gold_circlet")!;
    assert.deepEqual(
      circlet.inputs.filter((i) => i.id.startsWith("gem_")).map((i) => i.id).sort(),
      ["gem_ruby", "gem_sapphire"],
    );
  });

  it("the three herbs have distinct roles and prices", () => {
    // Marigold is the everyday herb (cooking and basic brews in
    // both worlds); widowsveil only strengthens brews; rotcap
    // exists solely for the rot tonic.
    const herbs = ["herb_marigold", "herb_rotcap", "herb_widowsveil"].map((id) => PLAY_ITEMS[id]);
    assert.deepEqual(herbs.map((h) => h.value), [2, 6, 9]);
    for (const h of herbs) {
      assert.equal(h.kind, "mat");
      assert.equal(h.tier, 0);
      assert.equal(h.stack, 99);
    }
    const users = (herb: string) =>
      all.filter((r) => r.inputs.some((i) => i.id === herb)).map((r) => r.id);
    assert.deepEqual(users("herb_rotcap"), ["recipe_rot_tonic"]);
    for (const id of users("herb_widowsveil")) {
      const r = all.find((x) => x.id === id)!;
      assert.ok(
        r.station === "alchemist" || r.station === "base_alchemy",
        `"${id}" uses widowsveil outside alchemy`,
      );
      assert.ok(PLAY_ITEMS[r.out].heal >= 65, `"${id}" is a weak brew for widowsveil`);
    }
    assert.ok(users("herb_marigold").length >= 10, "marigold should be the common herb");
  });
});

// ---------------------------------------------------------------------------
// 53. Fire weapons, legendary set, unique roster
// ---------------------------------------------------------------------------

describe("fire, legendary and unique roster", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("exactly three weapons burn, and each is forged with ember shards", () => {
    // Fire is rare: the ember sword and bow (town upgrades) and
    // the homestead ruby blade. Each carries a burn passive and
    // its recipe consumes mat_ember_shard — the shard's only
    // other use is staves, whose heat is a passive, not element.
    const fire = Object.values(PLAY_ITEMS).filter((d) => d.element === "fire");
    assert.deepEqual(
      fire.map((d) => d.id).sort(),
      ["wpn_ember_bow", "wpn_ember_sword", "wpn_home_ruby_blade"],
    );
    for (const d of fire) {
      assert.equal(d.kind, "weapon");
      assert.ok(d.tier >= 5 && d.tier <= 6, `"${d.id}" burns at tier ${d.tier}`);
      assert.ok((d.passive ?? "").includes("burns"), `"${d.id}" passive should say it burns`);
      const r = all.find((x) => x.out === d.id)!;
      assert.ok(
        r.inputs.some((i) => i.id === "mat_ember_shard"),
        `"${r.id}" forges a fire weapon without ember shards`,
      );
    }
    const shardUsers = all
      .filter((r) => r.inputs.some((i) => i.id === "mat_ember_shard"))
      .map((r) => PLAY_ITEMS[r.out]);
    for (const out of shardUsers) {
      assert.ok(
        out.element === "fire" || out.family === "staff",
        `ember shards spent on "${out.id}" (${out.family}, ${out.element})`,
      );
    }
  });

  it("legendary rarity is exactly the five-piece knight set", () => {
    const legendary = Object.values(PLAY_ITEMS).filter((d) => d.rarity === "legendary");
    assert.deepEqual(
      legendary.map((d) => d.id).sort(),
      ["arm_bk_chest", "arm_bk_feet", "arm_bk_hands", "arm_bk_head", "arm_bk_legs"],
    );
    for (const d of legendary) {
      assert.equal(d.kind, "armour");
      assert.equal(d.tier, 6);
      assert.ok(d.soulbound, `"${d.id}" legendary but tradeable`);
    }
  });

  it("unique rarity is fifteen named pieces: nine weapons, three keys, three boss mats", () => {
    // Boss trophies and one-of-a-kind weapons/keys. The weapons
    // and keys are soulbound; the three boss materials are the
    // only tradeable uniques (they feed later crafting).
    const unique = Object.values(PLAY_ITEMS).filter((d) => d.rarity === "unique");
    assert.equal(unique.length, 15);
    const byKind = (kind: string) =>
      unique.filter((d) => d.kind === kind).map((d) => d.id).sort();
    assert.deepEqual(byKind("mat"), ["mat_boe_fang", "mat_bram_heartwood", "mat_king_marrow"]);
    assert.deepEqual(byKind("key"), ["key_cookie_core", "key_crown_shard", "key_red_collar"]);
    assert.equal(byKind("weapon").length, 9);
    assert.deepEqual(byKind("armour"), []);
    assert.deepEqual(byKind("consumable"), []);
    for (const d of unique) {
      assert.ok(d.tier >= 4, `"${d.id}" unique below tier 4`);
      assert.equal(d.soulbound, d.kind !== "mat", `"${d.id}" soulbound=${d.soulbound}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 54. Station roster and level profile
// ---------------------------------------------------------------------------

describe("station roster and level profile", () => {
  const all = [...RECIPES, ...BASE_RECIPES];

  it("seventeen stations: eight town, nine homestead, none shared", () => {
    const town = new Set(RECIPES.map((r) => r.station));
    const base = new Set(BASE_RECIPES.map((r) => r.station));
    assert.equal(town.size, 8);
    assert.equal(base.size, 9);
    for (const s of base) {
      assert.ok(s.startsWith("base_"), `homestead station "${s}" lacks base_ prefix`);
      assert.ok(!(town as Set<string>).has(s), `station "${s}" serves both worlds`);
    }
    for (const s of town) assert.ok(!s.startsWith("base_"), `town station "${s}"`);
    assert.equal(all.length, 136);
    assert.equal(RECIPES.length, 80);
    assert.equal(BASE_RECIPES.length, 56);
  });

  it("the busiest stations are the anvil, armourer and blacksmith", () => {
    const counts = new Map<string, number>();
    for (const r of all) counts.set(r.station, (counts.get(r.station) ?? 0) + 1);
    assert.equal(counts.get("base_anvil"), 25);
    assert.equal(counts.get("armourer"), 23);
    assert.equal(counts.get("blacksmith"), 17);
    assert.equal(counts.get("bench"), 16);
    // Every station earns its place except the sawmill's single plank.
    for (const [s, n] of counts) {
      assert.ok(n >= (s === "base_sawmill" ? 1 : 2), `station "${s}" has only ${n} recipes`);
    }
  });

  it("four stations have no ungated recipe; the enchanter gates hardest", () => {
    const gated = [...new Set(all.map((r) => r.station))]
      .filter((s) => all.filter((r) => r.station === s).every((r) => (r.level ?? 1) > 1))
      .sort();
    assert.deepEqual(gated, ["armourer", "base_jeweller", "enchanter", "forge"]);
    const maxLevel = (s: string) =>
      Math.max(...all.filter((r) => r.station === s).map((r) => r.level ?? 1));
    assert.equal(maxLevel("enchanter"), 15);
    for (const s of new Set(all.map((r) => r.station))) {
      if (s !== "enchanter") assert.ok(maxLevel(s) <= 14, `"${s}" gates past the enchanter`);
    }
    // Armour is a mid-game craft in town: nothing before level 5.
    const armourerMin = Math.min(
      ...all.filter((r) => r.station === "armourer").map((r) => r.level ?? 1),
    );
    assert.equal(armourerMin, 5);
  });
});

// ---------------------------------------------------------------------------
// 55. Moveset roster and lore names in descriptions
// ---------------------------------------------------------------------------

describe("moveset roster", () => {
  it("fourteen movesets; singletons are fists and the four unique weapons", () => {
    const byMoveset = new Map<string, string[]>();
    for (const d of Object.values(PLAY_ITEMS)) {
      if (d.moveset) byMoveset.set(d.moveset, [...(byMoveset.get(d.moveset) ?? []), d.id]);
    }
    assert.equal(byMoveset.size, 14);
    const singletons = [...byMoveset.entries()]
      .filter(([, ids]) => ids.length === 1)
      .map(([m]) => m)
      .sort();
    assert.deepEqual(singletons, ["cookie_blade", "cookie_pick", "finlay", "fists", "smacko"]);
    assert.equal(byMoveset.get("spear")!.length, 10);
    assert.equal(byMoveset.get("sword")!.length, 10);
    assert.equal(byMoveset.get("pick")!.length, 8);
  });

  it("every weapon has a moveset; only shields join them", () => {
    for (const d of Object.values(PLAY_ITEMS)) {
      if (d.kind === "weapon") assert.ok(d.moveset, `"${d.id}" weapon without moveset`);
      else if (d.moveset) {
        assert.equal(d.family, "shield", `"${d.id}" (${d.kind}) has moveset "${d.moveset}"`);
        assert.equal(d.moveset, "shield");
      }
    }
    const shields = Object.values(PLAY_ITEMS).filter((d) => d.moveset === "shield");
    assert.equal(shields.length, 9);
  });

  it("lore names appear only on their named items", () => {
    // Proper nouns are flavour pinned to specific items; a new
    // mention should be a deliberate lore decision, not drift.
    const mentions = (name: string) =>
      Object.values(PLAY_ITEMS)
        .filter((d) => (DESCRIPTIONS[d.id] ?? "").includes(name))
        .map((d) => d.id)
        .sort();
    assert.deepEqual(mentions("Elspeth"), ["key_red_collar"]);
    assert.deepEqual(mentions("Corrin"), ["mat_bone"]);
    assert.deepEqual(mentions("Harrenvale"), ["coin_crown"]);
    assert.deepEqual(mentions("Hearthfen"), ["mat_oak"]);
    assert.deepEqual(mentions("Mara"), ["wpn_copper_sword"]);
    assert.deepEqual(mentions("Bram"), ["wpn_bram_maul", "wpn_heartwood_axe"]);
    assert.deepEqual(mentions("Finlay"), ["wpn_blackiron_sword"]);
  });
});

// ---------------------------------------------------------------------------
// 56. Item roster census
// ---------------------------------------------------------------------------

describe("item roster census", () => {
  const items = Object.values(PLAY_ITEMS);

  it("184 items: 132 town plus 52 homestead, disjoint", () => {
    assert.equal(items.length, 184);
    assert.equal(Object.keys(ITEMS).length, 132);
    assert.equal(BASE_ITEMS.length, 52);
    for (const d of BASE_ITEMS) {
      assert.ok(!ITEMS[d.id], `homestead item "${d.id}" also in town ITEMS`);
      assert.ok(PLAY_ITEMS[d.id], `homestead item "${d.id}" missing from PLAY_ITEMS`);
    }
  });

  it("kind census: armour and weapons dominate, singletons are coin and bell", () => {
    const count = (kind: string) => items.filter((d) => d.kind === kind).length;
    assert.equal(count("armour"), 63);
    assert.equal(count("weapon"), 55);
    assert.equal(count("mat"), 40);
    assert.equal(count("consumable"), 21);
    assert.equal(count("key"), 3);
    assert.equal(count("coin"), 1);
    assert.equal(count("trinket"), 1);
  });

  it("tier 5 is the widest tier and rarity thins as it climbs", () => {
    const tier = (t: number) => items.filter((d) => d.tier === t).length;
    assert.equal(tier(5), 41);
    for (let t = 1; t <= 7; t++) {
      if (t !== 5) assert.ok(tier(t) < tier(5), `tier ${t} outnumbers tier 5`);
    }
    const rarity = (r: string) => items.filter((d) => d.rarity === r).length;
    assert.ok(rarity("common") > rarity("uncommon"));
    assert.ok(rarity("uncommon") > rarity("rare"));
    assert.ok(rarity("rare") > rarity("epic"));
    assert.equal(rarity("legendary"), 5);
  });
});

// ---------------------------------------------------------------------------
// 57. Recipe input-kind profile per station
// ---------------------------------------------------------------------------

describe("recipe input kinds by station", () => {
  const all = [...RECIPES, ...BASE_RECIPES];
  const inputKinds = (station: string) =>
    new Set(
      all
        .filter((r) => r.station === station)
        .flatMap((r) => r.inputs.map((i) => PLAY_ITEMS[i.id].kind)),
    );

  it("only bench, forge and enchanter consume finished weapons", () => {
    // Upgrade-in-place work happens at exactly three town
    // stations; every homestead station works from raw mats.
    for (const s of new Set(all.map((r) => r.station))) {
      const eatsWeapons = inputKinds(s).has("weapon");
      assert.equal(
        eatsWeapons,
        ["bench", "enchanter", "forge"].includes(s),
        `station "${s}" weapon-input profile changed`,
      );
    }
  });

  it("only the two alchemy stations consume consumables", () => {
    for (const s of new Set(all.map((r) => r.station))) {
      const eatsConsumables = inputKinds(s).has("consumable");
      assert.equal(
        eatsConsumables,
        ["alchemist", "base_alchemy"].includes(s),
        `station "${s}" consumable-input profile changed`,
      );
    }
  });

  it("every other station works from materials alone", () => {
    for (const s of new Set(all.map((r) => r.station))) {
      for (const kind of inputKinds(s)) {
        assert.ok(
          kind === "mat" || kind === "weapon" || kind === "consumable",
          `station "${s}" consumes kind "${kind}"`,
        );
      }
      assert.ok(inputKinds(s).has("mat"), `station "${s}" uses no materials`);
    }
  });
});

// ---------------------------------------------------------------------------
// 58. Passive text form
// ---------------------------------------------------------------------------

describe("passive text form", () => {
  const withPassive = Object.values(PLAY_ITEMS).filter((d) => d.passive);

  it("32 passives: 30 weapons plus the bell and the rot tonic", () => {
    assert.equal(withPassive.length, 32);
    const nonWeapon = withPassive.filter((d) => d.kind !== "weapon").map((d) => d.id).sort();
    assert.deepEqual(nonWeapon, ["cons_rot_tonic", "trk_hound_bell"]);
    // Armour carries set bonuses instead; mats, keys and coin are inert.
    for (const d of withPassive) {
      assert.ok(!["armour", "mat", "key", "coin"].includes(d.kind), `"${d.id}" passive on ${d.kind}`);
    }
    assert.ok(!withPassive.some((d) => d.rarity === "legendary"));
    assert.deepEqual(
      withPassive.filter((d) => d.rarity === "epic").map((d) => d.id).sort(),
      ["wpn_amethyst_staff", "wpn_grave_staff", "wpn_home_ruby_blade"],
    );
  });

  it("every passive is one capitalised sentence of 17-72 chars", () => {
    for (const d of withPassive) {
      assert.match(d.passive!, /^[A-Z].*\.$/, `"${d.id}" passive not a sentence`);
      assert.ok(d.passive!.length >= 17 && d.passive!.length <= 72, `"${d.id}" passive length ${d.passive!.length}`);
    }
  });

  it("27 use the named 'Name: effect.' form; five plain sentences are named", () => {
    const plain = withPassive.filter((d) => !/^[A-Z][^:]{1,30}: .+\.$/.test(d.passive!)).map((d) => d.id).sort();
    assert.deepEqual(plain, [
      "cons_rot_tonic",
      "trk_hound_bell",
      "wpn_cookie_pick",
      "wpn_fangbreaker",
      "wpn_soulbreaker_pick",
    ]);
    assert.equal(withPassive.length - plain.length, 27);
  });
});

// ---------------------------------------------------------------------------
// 59. Armour set value shape and templated descriptions
// ---------------------------------------------------------------------------

describe("armour set value shape", () => {
  const sets: Record<string, string[]> = {
    leather: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_leather_${s}`),
    iron: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_iron_${s}`),
    steel: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_steel_${s}`),
    hound: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_hound_${s}`),
    graveIron: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_gi_${s}`),
    homeBronze: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_home_bronze_${s}`),
    homeSilver: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_home_silver_${s}`),
    homeGold: ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_home_gold_${s}`),
  };

  it("in every formula set chest > legs > head > hands = feet in value", () => {
    for (const [name, ids] of Object.entries(sets)) {
      const v = Object.fromEntries(ids.map((id) => [PLAY_ITEMS[id].slot, PLAY_ITEMS[id].value]));
      assert.ok(v.chest > v.legs && v.legs > v.head && v.head > v.hands, `${name} value order`);
      assert.equal(v.hands, v.feet, `${name} hands/feet value`);
    }
  });

  it("homestead gold armour is priced at exactly twice silver, slot for slot", () => {
    for (const slot of ["head", "chest", "hands", "legs", "feet"]) {
      assert.equal(
        PLAY_ITEMS[`arm_home_gold_${slot}`].value,
        2 * PLAY_ITEMS[`arm_home_silver_${slot}`].value,
        `gold ${slot} not 2x silver`,
      );
    }
  });

  it("templated slot descriptions are exactly the five town sets, 25 pieces", () => {
    const templated = Object.values(PLAY_ITEMS)
      .filter((d) => /^(Head|Chest|Hands|Legs|Feet) armour/.test(DESCRIPTIONS[d.id] ?? ""))
      .map((d) => d.id)
      .sort();
    const expected = ["arm_leather_", "arm_iron_", "arm_steel_", "arm_hound_", "arm_bk_"]
      .flatMap((p) => ["head", "chest", "hands", "legs", "feet"].map((s) => `${p}${s}`))
      .sort();
    assert.deepEqual(templated, expected);
  });
});

// ---------------------------------------------------------------------------
// 60. Consumable description form
// ---------------------------------------------------------------------------

describe("consumable description form", () => {
  const consumables = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable");

  it("nine town staples lead with the Restores sentence; the rest end with it", () => {
    const leads = consumables.filter((d) => DESCRIPTIONS[d.id].startsWith("Restores ")).map((d) => d.id).sort();
    assert.deepEqual(leads, [
      "cons_bandage",
      "cons_boar_roast",
      "cons_bread",
      "cons_draught",
      "cons_greater_draught",
      "cons_last_rites",
      "cons_roast",
      "cons_rot_tonic",
      "cons_stew",
    ]);
    for (const d of consumables) {
      if (leads.includes(d.id)) continue;
      assert.match(DESCRIPTIONS[d.id], /\. Restores \d+ health/, `"${d.id}" Restores not the closing sentence`);
    }
    // Every homestead consumable is flavour-first.
    for (const d of consumables.filter((d) => d.id.startsWith("cons_home_"))) {
      assert.ok(!leads.includes(d.id), `"${d.id}" homestead consumable leads with Restores`);
    }
  });

  it("only three consumables add a clause after the health number", () => {
    const extra = consumables
      .filter((d) => /Restores \d+ health and /.test(DESCRIPTIONS[d.id]))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(extra, ["cons_home_hearth_feast", "cons_home_spit_haunch", "cons_rot_tonic"]);
  });
});

// ---------------------------------------------------------------------------
// 61. Name and description sentence shape
// ---------------------------------------------------------------------------

describe("name and description shape", () => {
  const items = Object.values(PLAY_ITEMS);

  it("names are 1-3 words, sole five-word exception the Grave King marrow", () => {
    const words = (d: (typeof items)[number]) => d.name.split(" ").length;
    assert.equal(items.filter((d) => words(d) === 2).length, 128);
    assert.equal(items.filter((d) => words(d) === 3).length, 33);
    assert.equal(items.filter((d) => words(d) === 1).length, 22);
    assert.deepEqual(items.filter((d) => words(d) > 3).map((d) => d.id), ["mat_king_marrow"]);
    // One-word names are raw mats, herbs, gems, coin, fists, Smacko, bandage.
    for (const d of items.filter((d) => words(d) === 1)) {
      assert.ok(
        ["mat", "coin"].includes(d.kind) || ["wpn_fists", "wpn_smacko", "cons_bandage"].includes(d.id),
        `"${d.id}" one-word ${d.kind}`,
      );
    }
  });

  it("names are Title Case, lower-case only for 'of the' in the marrow", () => {
    for (const d of items) {
      for (const w of d.name.split(" ")) {
        assert.ok(/^[A-Z]/.test(w) || w === "of" || w === "the", `"${d.name}" word "${w}"`);
      }
    }
    assert.deepEqual(
      items.filter((d) => / (of|the) /.test(d.name)).map((d) => d.id),
      ["mat_king_marrow"],
    );
  });

  it("descriptions run 1-2 sentences; two named three-sentence exceptions", () => {
    const sentences = (d: (typeof items)[number]) => (DESCRIPTIONS[d.id].match(/\./g) ?? []).length;
    assert.equal(items.filter((d) => sentences(d) === 1).length, 61);
    assert.equal(items.filter((d) => sentences(d) === 2).length, 121);
    assert.deepEqual(
      items.filter((d) => sentences(d) >= 3).map((d) => d.id).sort(),
      ["arm_stump_shield", "cons_jerky"],
    );
  });
});

// ---------------------------------------------------------------------------
// 62. Value roundness by tier and kind
// ---------------------------------------------------------------------------

describe("value roundness", () => {
  const items = Object.values(PLAY_ITEMS);
  const priced = items.filter((d) => d.value > 0);

  it("tier 7 is priced entirely in round tens; tier 1 has no round price at all", () => {
    const t7 = priced.filter((d) => d.tier === 7);
    assert.equal(t7.length, 12);
    for (const d of t7) assert.equal(d.value % 10, 0, `"${d.id}" tier-7 value ${d.value}`);
    const t1 = priced.filter((d) => d.tier === 1);
    assert.equal(t1.length, 7);
    for (const d of t1) assert.notEqual(d.value % 5, 0, `"${d.id}" tier-1 round value ${d.value}`);
  });

  it("the share of round-five prices climbs with tier, bar the formula-priced armour sets", () => {
    const share = (t: number) => {
      const a = priced.filter((d) => d.tier === t);
      return a.filter((d) => d.value % 5 === 0).length / a.length;
    };
    assert.ok(share(7) === 1 && share(6) > share(3) && share(3) > share(1), "roundness does not climb");
    // Tier 6's only non-round prices are the homestead gold set plus grave dust:
    // armour is formula-priced (see set value shape), weapons/mats round off.
    assert.deepEqual(
      priced.filter((d) => d.tier === 6 && d.value % 5 !== 0).map((d) => d.id).sort(),
      [
        "arm_home_gold_chest",
        "arm_home_gold_feet",
        "arm_home_gold_hands",
        "arm_home_gold_head",
        "arm_home_gold_legs",
        "mat_grave_dust",
      ],
    );
  });

  it("only six raw staples sit at the one-crown floor, coin included", () => {
    assert.deepEqual(
      items.filter((d) => d.value === 1).map((d) => d.id).sort(),
      ["coin_crown", "mat_fibre", "mat_flint", "mat_stone", "mat_wheat", "mat_wood"],
    );
    for (const d of items.filter((d) => d.value === 1 && d.id !== "coin_crown")) {
      assert.equal(d.kind, "mat", `"${d.id}" one-crown non-mat`);
      assert.equal(d.tier, 0, `"${d.id}" one-crown above tier 0`);
    }
  });

  it("town weapons from tier 2 up are round-five priced; homestead forgings are the exceptions", () => {
    const odd = items
      .filter((d) => d.kind === "weapon" && d.tier >= 2 && d.value > 0 && d.value % 5 !== 0)
      .map((d) => d.id)
      .sort();
    assert.deepEqual(odd, [
      "wpn_home_bronze_mace",
      "wpn_home_bronze_pick",
      "wpn_home_forged_axe",
      "wpn_home_forged_blade",
      "wpn_hunting_bow",
      "wpn_stone_pick",
    ]);
  });
});

// ---------------------------------------------------------------------------
// 63. Passive name roster
// ---------------------------------------------------------------------------

describe("passive name roster", () => {
  const items = Object.values(PLAY_ITEMS);
  const named = items.filter((d) => d.passive?.includes(":"));
  const byName = new Map<string, typeof named>();
  for (const d of named) {
    const name = d.passive!.split(":")[0];
    byName.set(name, [...(byName.get(name) ?? []), d]);
  }

  it("shared passive names stay inside one weapon family", () => {
    const shared = [...byName.entries()].filter(([, v]) => v.length > 1);
    assert.deepEqual(
      Object.fromEntries(shared.map(([n, v]) => [n, v.length])),
      { Ember: 5, Reach: 4, Loose: 3, Stun: 3, "Ember edge": 2, Heavy: 2 },
    );
    for (const [name, v] of shared) {
      assert.equal(new Set(v.map((d) => d.family)).size, 1, `"${name}" spans families`);
    }
    assert.equal(byName.get("Ember")![0].family, "staff");
    assert.equal(byName.get("Reach")![0].family, "spear");
    assert.equal(byName.get("Loose")![0].family, "bow");
    assert.equal(byName.get("Stun")![0].family, "mace");
  });

  it("one-off named passives belong to unique weapons, bar Cleave and the bow graduations", () => {
    const singles = [...byName.entries()].filter(([, v]) => v.length === 1);
    assert.deepEqual(
      singles.map(([n]) => n).sort(),
      ["Captain's Riposte", "Cleave", "Ember string", "Full draw", "Lullaby", "Rootbound", "Smack", "Soul Harvest"],
    );
    for (const [name, v] of singles) {
      if (["Cleave", "Ember string", "Full draw"].includes(name)) continue;
      assert.equal(v[0].rarity, "unique", `"${name}" one-off passive on non-unique "${v[0].id}"`);
    }
    // Cleave is the sole axe passive; Full draw / Ember string graduate the bow line.
    assert.equal(byName.get("Cleave")![0].id, "wpn_iron_axe");
    assert.ok(byName.get("Full draw")![0].tier > Math.max(...byName.get("Loose")!.map((d) => d.tier)));
    assert.ok(byName.get("Ember string")![0].tier > byName.get("Full draw")![0].tier);
  });

  it("Ember staff heat names never collide with the fire weapons' Ember edge", () => {
    for (const d of byName.get("Ember")!) assert.equal(d.element, "none", `"${d.id}" Ember staff is fire`);
    for (const d of byName.get("Ember edge")!) assert.equal(d.element, "fire", `"${d.id}" Ember edge not fire`);
    assert.equal(byName.get("Ember string")![0].element, "fire");
  });
});

// ---------------------------------------------------------------------------
// 64. Description voice and digits
// ---------------------------------------------------------------------------

describe("description voice and digits", () => {
  const items = Object.values(PLAY_ITEMS);

  it("descriptions never shout, ask, quote or speak in first person", () => {
    for (const d of items) {
      const desc = DESCRIPTIONS[d.id];
      assert.ok(!/[!?"]/.test(desc), `"${d.id}" punctuation in "${desc}"`);
      assert.ok(!/\b(I|we|my|our)\b/.test(desc), `"${d.id}" first person in "${desc}"`);
      assert.ok(!desc.includes("(") && !desc.includes("—"), `"${d.id}" aside in "${desc}"`);
    }
    // Sole semicolon in the catalogue is the crown's.
    assert.deepEqual(items.filter((d) => DESCRIPTIONS[d.id].includes(";")).map((d) => d.id), ["coin_crown"]);
    assert.deepEqual(
      items.filter((d) => DESCRIPTIONS[d.id].includes(":")).map((d) => d.id).sort(),
      ["key_red_collar", "mat_meat", "wpn_home_gold_greatsword", "wpn_home_ruby_blade"],
    );
  });

  it("second person is rare and named: seven 'you', seven 'your'", () => {
    assert.deepEqual(
      items.filter((d) => /\byou\b/i.test(DESCRIPTIONS[d.id])).map((d) => d.id).sort(),
      [
        "cons_home_hearth_feast",
        "cons_home_spit_haunch",
        "herb_widowsveil",
        "mat_iron",
        "mat_meat",
        "mat_wheat",
        "wpn_finlay_longsword",
      ],
    );
    const your = items.filter((d) => /\byour\b/i.test(DESCRIPTIONS[d.id]));
    assert.equal(your.length, 7);
    // "your own bench/fire/anvil" is homestead flavour, bar the bronze bar.
    for (const d of your) {
      assert.ok(d.id.includes("_home_") || d.id === "mat_bronze_bar", `"${d.id}" your outside homestead`);
    }
  });

  it("digits in descriptions are only armour defence or consumable heal", () => {
    const digit = items.filter((d) => /\d/.test(DESCRIPTIONS[d.id]));
    assert.deepEqual([...new Set(digit.map((d) => d.kind))].sort(), ["armour", "consumable"]);
    for (const d of digit.filter((x) => x.kind === "armour")) {
      assert.match(DESCRIPTIONS[d.id], /\+\d+ defence/, `"${d.id}" digit not defence`);
    }
    for (const d of digit.filter((x) => x.kind === "consumable")) {
      assert.match(DESCRIPTIONS[d.id], /Restores \d+ health/, `"${d.id}" digit not heal`);
    }
    // No weapon or mat description quotes a stat number.
    for (const d of items.filter((x) => x.kind === "weapon" || x.kind === "mat")) {
      assert.ok(!/\d/.test(DESCRIPTIONS[d.id]), `"${d.id}" stat digit in description`);
    }
  });
});

// ---------------------------------------------------------------------------
// 65. Recipe id naming
// ---------------------------------------------------------------------------

describe("recipe id naming", () => {
  const all = [
    ...RECIPES.map((r) => ({ ...r, world: "town" as const })),
    ...BASE_RECIPES.map((r) => ({ ...r, world: "base" as const })),
  ];

  it("every recipe id is recipe_-prefixed, and 'home' in the id means homestead", () => {
    for (const r of all) {
      assert.ok(r.id.startsWith("recipe_"), `"${r.id}" prefix`);
      assert.equal(r.id.includes("home"), r.world === "base", `"${r.id}" home/world mismatch`);
    }
  });

  it("homestead recipes making a non-homestead item are exactly the shared staples", () => {
    const shared = BASE_RECIPES.filter((r) => !r.out.includes("_home_")).map((r) => r.out).sort();
    assert.deepEqual(shared, [
      "cons_roast",
      "cons_stew",
      "mat_brick",
      "mat_bronze_bar",
      "mat_coal",
      "mat_glass",
      "mat_gold_bar",
      "mat_plank",
      "mat_silver_bar",
      "mat_steel",
    ]);
    // Town recipes never make a homestead item.
    for (const r of RECIPES) assert.ok(!r.out.includes("_home_"), `"${r.id}" town makes homestead item`);
  });

  it("recipe id suffix mirrors the output suffix, bar nineteen named renames", () => {
    const strip = (s: string) => s.replace(/^(recipe_|wpn_|arm_|cons_|mat_|trk_|gem_|herb_)/, "");
    const mismatch = all.filter((r) => strip(r.id) !== strip(r.out)).map((r) => r.id).sort();
    assert.deepEqual(mismatch, [
      "recipe_home_axe",
      "recipe_home_blade",
      "recipe_home_brick",
      "recipe_home_bronze_bar",
      "recipe_home_camp_roast",
      "recipe_home_camp_stew",
      "recipe_home_charcoal",
      "recipe_home_ember_spear",
      "recipe_home_glass",
      "recipe_home_gold_bar",
      "recipe_home_ironband",
      "recipe_home_oak_buckler",
      "recipe_home_plank",
      "recipe_home_rivet_iron",
      "recipe_home_silver_bar",
      "recipe_home_steel",
      "recipe_home_trail_boots",
      "recipe_home_vest",
      "recipe_hunter_bracers",
    ]);
    // All but one rename is a homestead recipe; hunter bracers is the town exception.
    for (const id of mismatch) {
      assert.ok(id.startsWith("recipe_home_") || id === "recipe_hunter_bracers", `"${id}" town rename`);
    }
  });
});

// ---------------------------------------------------------------------------
// 66. Family roster by kind
// ---------------------------------------------------------------------------

describe("family roster by kind", () => {
  it("family means weapon type or shield, and nothing else carries one", () => {
    // Held-model and moveset lookups key on family. A mat or consumable
    // with a family, or a body-armour piece claiming one, would be
    // rendered or animated as something it is not.
    const weaponFamilies = new Set<string>();
    let shields = 0;
    for (const def of Object.values(PLAY_ITEMS)) {
      if (def.kind === "weapon") {
        assert.notEqual(def.family, "", `weapon "${def.id}" has no family`);
        assert.notEqual(def.family, "shield", `weapon "${def.id}" claims the shield family`);
        weaponFamilies.add(def.family);
      } else if (def.family === "shield") {
        shields++;
        assert.equal(def.kind, "armour", `"${def.id}" is shield family but kind ${def.kind}`);
        assert.equal(def.slot, "off", `shield "${def.id}" equips in ${def.slot}, not off`);
      } else {
        assert.equal(def.family, "", `"${def.id}" (${def.kind}) carries family "${def.family}"`);
      }
    }
    assert.deepEqual(
      [...weaponFamilies].sort(),
      ["axe", "bow", "dagger", "fists", "greatsword", "mace", "pick", "spear", "staff", "sword"],
      "weapon family roster drifted",
    );
    assert.equal(shields, 9, "shield count drifted");
  });
});

// ---------------------------------------------------------------------------
// 67. Description opening words
// ---------------------------------------------------------------------------

describe("description opening words", () => {
  it("slot-led descriptions are exactly the templated town set pieces", () => {
    // Five town sets describe every piece with the same template
    // ("Chest armour, +6 defence."). A slot word opening any other
    // description would read as a template that lost its numbers, and
    // a set piece losing the template breaks the set's uniform voice.
    for (const slot of ["head", "chest", "hands", "legs", "feet"]) {
      const word = slot[0].toUpperCase() + slot.slice(1);
      const led = Object.values(PLAY_ITEMS).filter((d) => DESCRIPTIONS[d.id].startsWith(`${word} `));
      assert.equal(led.length, 5, `${led.length} descriptions open with "${word}"`);
      for (const def of led) {
        assert.equal(def.slot, slot, `"${def.id}" opens with ${word} but equips in ${def.slot}`);
        assert.match(DESCRIPTIONS[def.id], new RegExp(`^${word} armour, \\+\\d+ defence\\.$`));
      }
    }
  });

  it("only the named pieces open their description with their own name", () => {
    // The bag already shows the name above the description, so most
    // descriptions spend their opening on flavour. The exceptions are
    // the homestead metal pieces (whose second sentence carries the
    // templated slot line) plus three town pieces; a new one joining
    // them should be a deliberate voice choice, not an accident.
    const repeats = Object.values(PLAY_ITEMS)
      .filter((d) => DESCRIPTIONS[d.id].toLowerCase().startsWith(d.name.toLowerCase()))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(repeats, [
      "arm_cloth", "arm_gi_legs", "arm_home_bronze_hands", "arm_home_bronze_head",
      "arm_home_bronze_legs", "arm_home_gold_feet", "arm_home_gold_hands",
      "arm_home_silver_feet", "arm_home_silver_hands", "arm_home_silver_legs",
      "mat_iron",
    ]);
  });
});

// ---------------------------------------------------------------------------
// 68. Set bonus roster and material name forms
// ---------------------------------------------------------------------------

describe("set bonus roster", () => {
  it("exactly two sets carry a bonus, each five body pieces at one tier", () => {
    // The set field and SET_BONUS must agree: a piece naming a set with
    // no bonus entry promises a reward that never triggers, and a bonus
    // entry with no pieces is dead text in the journal.
    const bySet = new Map<string, (typeof PLAY_ITEMS)[string][]>();
    for (const def of Object.values(PLAY_ITEMS)) {
      if (!def.set) continue;
      bySet.set(def.set, [...(bySet.get(def.set) ?? []), def]);
    }
    assert.deepEqual([...bySet.keys()].sort(), Object.keys(SET_BONUS).sort());
    for (const [set, pieces] of bySet) {
      assert.equal(pieces.length, SET_BONUS[set].pieces, `set "${set}" piece count`);
      assert.deepEqual(
        pieces.map((d) => d.slot).sort(),
        ["chest", "feet", "hands", "head", "legs"],
        `set "${set}" does not cover the five body slots`,
      );
      assert.equal(new Set(pieces.map((d) => d.tier)).size, 1, `set "${set}" spans tiers`);
      assert.ok(SET_BONUS[set].name.length >= 3, `set "${set}" bonus is unnamed`);
      assert.ok(SET_BONUS[set].text.endsWith("."), `set "${set}" bonus text is unfinished`);
    }
  });
});

describe("material name forms", () => {
  it("Bar, Ore and Ingot names are exactly the smelting chain", () => {
    // The name form tells the player where a material sits in the
    // chain: Ore is dug raw, Bar/Ingot is smelted. A gear piece or
    // consumable borrowing the word, or a bar that is not smelted,
    // breaks that shorthand.
    const forms = Object.values(PLAY_ITEMS).filter((d) => /\b(Bar|Ore|Ingot)$/.test(d.name));
    for (const def of forms) assert.equal(def.kind, "mat", `"${def.id}" (${def.kind}) is named like a material`);
    const bars = forms.filter((d) => /\b(Bar|Ingot)$/.test(d.name)).map((d) => d.id).sort();
    const ores = forms.filter((d) => d.name.endsWith(" Ore")).map((d) => d.id).sort();
    assert.deepEqual(bars, ["mat_bronze_bar", "mat_gold_bar", "mat_silver_bar", "mat_steel"]);
    assert.deepEqual(ores, ["mat_gold", "mat_silver", "mat_tin"]);
    const crafted = new Set([...RECIPES, ...BASE_RECIPES].map((r) => r.out));
    for (const id of bars) assert.ok(crafted.has(id), `bar "${id}" cannot be smelted`);
    for (const id of ores) assert.ok(!crafted.has(id), `ore "${id}" is craftable, not dug`);
  });
});

// ---------------------------------------------------------------------------
// 69. Description openings: articles and possessives
// ---------------------------------------------------------------------------

describe("description opening articles", () => {
  it("every description opens capitalised, with A/An agreeing with the next word", () => {
    // The bag renders descriptions verbatim, so a lowercase opening or
    // "a amethyst" ships straight to the player. Article-led openings
    // are the commonest voice in the catalogue (46 of 184), which makes
    // the agreement worth pinning rather than eyeballing.
    let a = 0;
    let an = 0;
    for (const def of Object.values(PLAY_ITEMS)) {
      const text = DESCRIPTIONS[def.id];
      assert.match(text, /^[A-Z]/, `"${def.id}" description opens lowercase: "${text.slice(0, 30)}"`);
      const m = text.match(/^(A|An) ([A-Za-z]+)/);
      if (!m) continue;
      if (m[1] === "An") {
        an++;
        assert.match(m[2], /^[aeiou]/i, `"${def.id}" says "An ${m[2]}" before a consonant`);
      } else {
        a++;
        assert.match(m[2], /^[^aeiou]/i, `"${def.id}" says "A ${m[2]}" before a vowel`);
      }
    }
    assert.equal(a, 38, "A-led description count drifted");
    assert.equal(an, 4, "An-led description count drifted");
  });

  it("only the named pieces open with The or a possessive", () => {
    // "The" claims uniqueness, so it is reserved for one-of-a-kind
    // things: the coin itself, the Keep's iron, the Grave King's blade
    // and the ember bow. A possessive opening credits a maker or owner
    // (Mara, Holt, Blackwood, Boe) and is likewise a deliberate choice.
    const the = Object.values(PLAY_ITEMS)
      .filter((d) => DESCRIPTIONS[d.id].startsWith("The "))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(the, ["coin_crown", "mat_black_iron", "wpn_ember_bow", "wpn_grave_blade"]);
    const possessive = Object.values(PLAY_ITEMS)
      .filter((d) => /^[A-Z][a-z]+'s /.test(DESCRIPTIONS[d.id]))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(possessive, [
      "mat_boe_fang", "mat_ironwood", "wpn_copper_sword", "wpn_fangbreaker", "wpn_steel_sword",
    ]);
  });
});

// ---------------------------------------------------------------------------
// 70. Name punctuation roster
// ---------------------------------------------------------------------------

describe("name punctuation", () => {
  it("apostrophes appear only as possessives, on exactly the named pieces", () => {
    // A possessive name credits an owner (Cookie, Boe, Bram), which is
    // why these pieces read as one-offs even when tradeable. A stray
    // apostrophe elsewhere is a typo the bag would show every time.
    const owners = new Map<string, number>();
    const named: string[] = [];
    for (const def of Object.values(PLAY_ITEMS)) {
      assert.doesNotMatch(def.name, /\d/, `"${def.id}" name "${def.name}" carries a digit`);
      if (!def.name.includes("'")) continue;
      const m = def.name.match(/^([A-Z][a-z]+(?: [A-Z][a-z]+)?)'s /);
      assert.ok(m, `"${def.id}" name "${def.name}" apostrophe is not a possessive`);
      owners.set(m[1], (owners.get(m[1]) ?? 0) + 1);
      named.push(def.id);
    }
    assert.deepEqual(named.sort(), [
      "cons_home_hearth_feast", "cons_home_miner_pie", "cons_stew", "key_cookie_core",
      "key_red_collar", "mat_boe_fang", "mat_bram_heartwood", "trk_hound_bell",
      "wpn_bram_maul", "wpn_cookie_blade", "wpn_cookie_pick", "wpn_finlay_longsword",
      "wpn_grave_blade", "wpn_stevie_flipper",
    ]);
    // Only the three recurring characters own more than one named piece.
    assert.deepEqual(
      [...owners.entries()].filter(([, n]) => n > 1).sort(),
      [["Boe", 2], ["Bram", 2], ["Cookie", 3]],
    );
  });

  it("hyphenated names are exactly the three compound forms", () => {
    const hyphenated = Object.values(PLAY_ITEMS)
      .filter((d) => d.name.includes("-"))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(hyphenated, ["arm_hunter_hands", "cons_home_spit_haunch", "wpn_home_tongspear"]);
    for (const id of hyphenated) {
      assert.match(PLAY_ITEMS[id].name, /^[A-Z][a-z]+-[A-Z][a-z]+ /, `"${id}" hyphen form drifted`);
    }
  });
});

// ---------------------------------------------------------------------------
// 71. Weapon range quantisation and ladder
// ---------------------------------------------------------------------------

describe("weapon range ladder", () => {
  const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");

  it("every range is a multiple of 0.05 and bows reach further each tier", () => {
    // Reach is tuned in twentieths; an off-grid value is a typo or an
    // unreviewed balance change. Bows are the one family whose reach
    // is the progression: each tier shoots further than the last.
    for (const def of weapons) {
      assert.ok(
        Math.abs(def.range * 20 - Math.round(def.range * 20)) < 1e-9,
        `"${def.id}" range ${def.range} is off the 0.05 grid`,
      );
    }
    const bows = weapons.filter((d) => d.family === "bow").sort((a, b) => a.tier - b.tier);
    assert.deepEqual(bows.map((d) => d.tier), [2, 3, 4, 5, 6]);
    for (let i = 1; i < bows.length; i++) {
      assert.ok(bows[i].range > bows[i - 1].range, `"${bows[i].id}" does not outrange "${bows[i - 1].id}"`);
    }
  });

  it("the longest reach in sword, axe, spear and greatsword is homestead-forged", () => {
    // Homestead weapons trade price for reach: the forged blade, forged
    // axe, tongspear and gold greatsword each out-reach every town piece
    // of their family. If a town piece ever takes that crown, the
    // homestead niche has quietly moved.
    const longest: Record<string, string> = {
      sword: "wpn_home_forged_blade",
      axe: "wpn_home_forged_axe",
      spear: "wpn_home_tongspear",
      greatsword: "wpn_home_gold_greatsword",
    };
    for (const [family, id] of Object.entries(longest)) {
      const fam = weapons.filter((d) => d.family === family);
      const max = Math.max(...fam.map((d) => d.range));
      assert.deepEqual(
        fam.filter((d) => d.range === max).map((d) => d.id),
        [id],
        `${family} longest reach is not solely "${id}"`,
      );
    }
    // Fists are the shortest reach in the game, alone below 1.5.
    assert.deepEqual(
      weapons.filter((d) => d.range < 1.5).map((d) => d.id),
      ["wpn_fists"],
    );
  });
});

// ---------------------------------------------------------------------------
// 72. Description closings: templated endings
// ---------------------------------------------------------------------------

describe("description closings", () => {
  it("only armour closes on defence, and the silent armour is named", () => {
    // Most armour descriptions end with the templated "+N defence."
    // line (53 of 63). The ten that do not are the shields with flavour
    // text, the starting cloth and the grave-iron set; a new silent
    // piece hides its defence number from the bag.
    const closing = Object.values(PLAY_ITEMS).filter((d) => /defence\.$/.test(DESCRIPTIONS[d.id]));
    assert.equal(closing.length, 53);
    for (const def of closing) assert.equal(def.kind, "armour", `"${def.id}" (${def.kind}) closes on defence`);
    const silent = Object.values(PLAY_ITEMS)
      .filter((d) => d.kind === "armour" && !/defence\.$/.test(DESCRIPTIONS[d.id]))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(silent, [
      "arm_cloth", "arm_gi_chest", "arm_gi_feet", "arm_gi_hands", "arm_gi_head",
      "arm_gi_legs", "arm_gi_shield", "arm_iron_shield", "arm_steel_kite", "arm_stump_shield",
    ]);
  });

  it("only consumables close on health, with four named exceptions", () => {
    // 17 of 21 consumables end "Restores N health." The four that carry
    // on past the number all add a second effect or flavour clause;
    // nothing else in the catalogue may promise health it cannot give.
    const closing = Object.values(PLAY_ITEMS).filter((d) => /health\.$/.test(DESCRIPTIONS[d.id]));
    assert.equal(closing.length, 17);
    for (const def of closing) assert.equal(def.kind, "consumable", `"${def.id}" (${def.kind}) closes on health`);
    const exceptions = Object.values(PLAY_ITEMS)
      .filter((d) => d.kind === "consumable" && !/health\.$/.test(DESCRIPTIONS[d.id]))
      .map((d) => d.id)
      .sort();
    assert.deepEqual(exceptions, [
      "cons_home_hearth_feast", "cons_home_spit_haunch", "cons_last_rites", "cons_rot_tonic",
    ]);
  });
});

// ---------------------------------------------------------------------------
// 73. Stack-size census
// ---------------------------------------------------------------------------

describe("stack-size census", () => {
  it("stack sizes are exactly the seven established values", () => {
    // Bag UI and save code assume a small set of stack sizes: 1 for
    // gear and keys, 5 boss drops, 10 bottled/banner, 20 food, 50
    // gems, 99 bulk materials, 99999 crowns. A new size is a design
    // decision that should show up here first.
    const census = new Map<number, number>();
    for (const def of Object.values(PLAY_ITEMS)) {
      census.set(def.stack, (census.get(def.stack) ?? 0) + 1);
    }
    assert.deepEqual(
      [...census.entries()].sort((a, b) => a[0] - b[0]),
      [[1, 122], [5, 3], [10, 8], [20, 14], [50, 3], [99, 33], [99999, 1]],
    );
    const stackOne = new Set(
      Object.values(PLAY_ITEMS).filter((d) => d.stack === 1).map((d) => d.kind),
    );
    assert.deepEqual([...stackOne].sort(), ["armour", "key", "trinket", "weapon"]);
  });
});

// ---------------------------------------------------------------------------
// 74. Dearest piece per tier
// ---------------------------------------------------------------------------

describe("dearest piece per tier", () => {
  it("the value ceiling rises every tier from 1, held by a weapon from tier 2", () => {
    // The top price in each tier is the ladder players save towards.
    // Tier 0 is the exception: consumables all sit there, so the Last
    // Rites draught out-prices the starting gear. From tier 2 the
    // ceiling is always a weapon, and a staff holds it at 2, 3, 6, 7.
    const items = Object.values(PLAY_ITEMS);
    const ceilings: number[] = [];
    for (let tier = 1; tier <= 7; tier++) {
      const inTier = items.filter((d) => d.tier === tier);
      const dearest = inTier.reduce((a, b) => (b.value > a.value ? b : a));
      ceilings.push(dearest.value);
      if (tier >= 2) assert.equal(dearest.kind, "weapon", `tier ${tier} dearest "${dearest.id}" is not a weapon`);
    }
    assert.deepEqual(ceilings, [24, 40, 120, 160, 480, 900, 1600]);
    const staffTiers = [2, 3, 6, 7].filter((tier) => {
      const dearest = items.filter((d) => d.tier === tier).reduce((a, b) => (b.value > a.value ? b : a));
      return dearest.family === "staff";
    });
    assert.deepEqual(staffTiers, [2, 3, 6, 7]);
    const tier0 = items.filter((d) => d.tier === 0).reduce((a, b) => (b.value > a.value ? b : a));
    assert.equal(tier0.id, "cons_last_rites");
  });
});

// ---------------------------------------------------------------------------
// 75. Id-prefix census
// ---------------------------------------------------------------------------

describe("id-prefix census", () => {
  it("nine prefixes with exact counts; trk is the only split prefix", () => {
    // §13 pins prefix/kind agreement; this pins the census itself, so a
    // new prefix (or a quiet bulk addition under an old one) is a
    // deliberate, reviewed change. trk_ is the sole prefix spanning two
    // kinds: three armour jewellery pieces plus the hound bell trinket.
    const census = new Map<string, number>();
    for (const id of Object.keys(PLAY_ITEMS)) {
      const prefix = id.split("_")[0];
      census.set(prefix, (census.get(prefix) ?? 0) + 1);
    }
    assert.deepEqual(Object.fromEntries([...census.entries()].sort()), {
      arm: 60, coin: 1, cons: 21, gem: 3, herb: 3, key: 3, mat: 34, trk: 4, wpn: 55,
    });
    const kindsByPrefix = new Map<string, Set<string>>();
    for (const def of Object.values(PLAY_ITEMS)) {
      const prefix = def.id.split("_")[0];
      if (!kindsByPrefix.has(prefix)) kindsByPrefix.set(prefix, new Set());
      kindsByPrefix.get(prefix)!.add(def.kind);
    }
    const split = [...kindsByPrefix.entries()].filter(([, k]) => k.size > 1).map(([p]) => p);
    assert.deepEqual(split, ["trk"]);
    const trkArmour = Object.values(PLAY_ITEMS)
      .filter((d) => d.id.startsWith("trk_") && d.kind === "armour")
      .map((d) => d.id)
      .sort();
    assert.deepEqual(trkArmour, [
      "trk_home_amethyst_ring", "trk_home_ruby_amulet", "trk_home_sapphire_amulet",
    ]);
  });
});

// ---------------------------------------------------------------------------
// 76. Modifier cost totals
// ---------------------------------------------------------------------------

describe("modifier cost totals", () => {
  it("weapon modifiers cost more than armour ones; keen dearest, fleet cheapest", () => {
    // Exact basket values, so repricing a cost material (ember shard,
    // steel, iron) surfaces here as a modifier-economy change too.
    // Every modifier takes exactly two distinct materials.
    const totals = new Map<string, number>();
    for (const mod of Object.values(MODIFIERS)) {
      assert.equal(mod.cost.length, 2, `"${mod.id}" cost inputs`);
      assert.equal(new Set(mod.cost.map(([id]) => id)).size, 2, `"${mod.id}" repeats a cost material`);
      totals.set(mod.id, mod.cost.reduce((sum, [id, n]) => sum + PLAY_ITEMS[id].value * n, 0));
    }
    assert.deepEqual(Object.fromEntries([...totals.entries()].sort()), {
      balanced: 34, fleet: 21, heavy: 37, keen: 56, sturdy: 22,
    });
    const weaponCosts = Object.values(MODIFIERS).filter((m) => m.on === "weapon").map((m) => totals.get(m.id)!);
    const armourCosts = Object.values(MODIFIERS).filter((m) => m.on === "armour").map((m) => totals.get(m.id)!);
    assert.ok(Math.min(...weaponCosts) > Math.max(...armourCosts), "a weapon modifier undercuts an armour one");
    // Keen is the only modifier paid for entirely in tier-5 materials;
    // fleet the only one touching an herb.
    const allTier5 = Object.values(MODIFIERS)
      .filter((m) => m.cost.every(([id]) => PLAY_ITEMS[id].tier === 5))
      .map((m) => m.id);
    assert.deepEqual(allTier5, ["keen"]);
    const herbUsers = Object.values(MODIFIERS)
      .filter((m) => m.cost.some(([id]) => id.startsWith("herb_")))
      .map((m) => m.id);
    assert.deepEqual(herbUsers, ["fleet"]);
  });
});

// ---------------------------------------------------------------------------
// 77. Recipe level census
// ---------------------------------------------------------------------------

describe("recipe level census", () => {
  it("gates cluster at 5, 7, 8 and 14; no recipe gates at 13; grave staff alone at 15", () => {
    // The unlock curve is stepped, not smooth: tier bands land at
    // levels 5/7/8 and the grave-iron set at 14, with the grave staff
    // the single level-15 recipe. A recipe slipped to a stray level
    // (13 has none) breaks the band it was priced for.
    const all = [...RECIPES, ...BASE_RECIPES];
    const census = new Map<number, number>();
    for (const r of all) census.set(r.level ?? 1, (census.get(r.level ?? 1) ?? 0) + 1);
    assert.deepEqual(Object.fromEntries([...census.entries()].sort((a, b) => a[0] - b[0])), {
      1: 37, 2: 7, 3: 2, 4: 3, 5: 18, 6: 5, 7: 18, 8: 16, 9: 3, 10: 4, 11: 8, 12: 3, 14: 11, 15: 1,
    });
    assert.ok(!census.has(13), "a recipe gates at level 13");
    assert.deepEqual(all.filter((r) => r.level === 15).map((r) => r.id), ["recipe_grave_staff"]);
    const gated = all.filter((r) => (r.level ?? 1) > 1).length;
    assert.equal(gated, 99);
  });
});

// ---------------------------------------------------------------------------
// 78. Description closing words
// ---------------------------------------------------------------------------

describe("description closing words", () => {
  it("only defence, health and it close more than four descriptions", () => {
    // §72 pins the templated defence/health closings. Beyond those,
    // copy stays varied: "it" (14) is the only other repeated closer
    // above four, and no other closing word repeats more than four
    // times, so descriptions do not collapse into a template.
    const census = new Map<string, number>();
    for (const def of Object.values(PLAY_ITEMS)) {
      const word = DESCRIPTIONS[def.id].trim().split(/\s+/).pop()!
        .replace(/[^A-Za-z]/g, "").toLowerCase();
      census.set(word, (census.get(word) ?? 0) + 1);
    }
    assert.equal(census.get("defence"), 53);
    assert.equal(census.get("health"), 17);
    assert.equal(census.get("it"), 14);
    for (const [word, n] of census) {
      if (["defence", "health", "it"].includes(word)) continue;
      assert.ok(n <= 4, `closing word "${word}" repeats ${n} times`);
    }
  });
});

// ---------------------------------------------------------------------------
// 79. Recipe input-count census
// ---------------------------------------------------------------------------

describe("recipe input-count census", () => {
  it("two-input recipes dominate both worlds; totals cap at 11 items", () => {
    // §32 pins which recipes are single/four-input. The shape around
    // them: 84 of 136 recipes take exactly two distinct inputs, town
    // and homestead in the same proportions, and no recipe consumes
    // more than 11 items total (grave staff) — a recipe ballooning
    // past that is a data slip, not a grind design.
    type AnyRecipe = { id: string; inputs: { id: string; n: number }[] };
    const census = (list: readonly AnyRecipe[], fn: (r: AnyRecipe) => number) => {
      const m = new Map<number, number>();
      for (const r of list) m.set(fn(r), (m.get(fn(r)) ?? 0) + 1);
      return Object.fromEntries([...m.entries()].sort((a, b) => a[0] - b[0]));
    };
    const all = [...RECIPES, ...BASE_RECIPES];
    assert.deepEqual(census(all, (r) => r.inputs.length), { 1: 9, 2: 84, 3: 40, 4: 3 });
    assert.deepEqual(census(RECIPES, (r) => r.inputs.length), { 1: 5, 2: 50, 3: 23, 4: 2 });
    assert.deepEqual(census(BASE_RECIPES, (r) => r.inputs.length), { 1: 4, 2: 34, 3: 17, 4: 1 });
    const total = (r: AnyRecipe) => r.inputs.reduce((s, i) => s + i.n, 0);
    assert.deepEqual(census(all, total), {
      1: 2, 2: 11, 3: 22, 4: 31, 5: 26, 6: 18, 7: 15, 8: 7, 9: 1, 10: 2, 11: 1,
    });
    assert.deepEqual(all.filter((r) => total(r) === 11).map((r) => r.id), ["recipe_grave_staff"]);
    // Per-input counts stay small: 1 is commonest, 7 the sole maximum.
    const perInput = new Map<number, number>();
    for (const r of all) for (const i of r.inputs) perInput.set(i.n, (perInput.get(i.n) ?? 0) + 1);
    assert.deepEqual(Object.fromEntries([...perInput.entries()].sort((a, b) => a[0] - b[0])), {
      1: 118, 2: 94, 3: 57, 4: 28, 5: 9, 6: 2, 7: 1,
    });
  });
});

// ---------------------------------------------------------------------------
// 80. Weapon stamina census
// ---------------------------------------------------------------------------

describe("weapon stamina census", () => {
  it("light swings cost 6-15, heavies 12-30, pick and staff never vary", () => {
    // §19 pins heavy/light ratios and family light caps. The census
    // around them: 8 is the modal light cost (17 weapons), nothing
    // swings cheaper than fists/steel dagger/smacko at 6, and the
    // dearest heavy is 30 (two greatswords). Picks and staves are
    // fixed-cost families at every tier; every other family varies.
    const wpns = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census = (fn: (d: (typeof wpns)[number]) => number) => {
      const m = new Map<number, number>();
      for (const w of wpns) m.set(fn(w), (m.get(fn(w)) ?? 0) + 1);
      return Object.fromEntries([...m.entries()].sort((a, b) => a[0] - b[0]));
    };
    assert.deepEqual(census((w) => w.stamLight), {
      6: 3, 7: 2, 8: 17, 9: 7, 10: 11, 11: 4, 12: 7, 14: 1, 15: 3,
    });
    assert.deepEqual(census((w) => w.stamHeavy), {
      12: 1, 13: 1, 14: 3, 16: 15, 17: 2, 18: 4, 19: 2, 20: 11,
      21: 1, 22: 4, 23: 1, 24: 6, 25: 1, 27: 1, 30: 2,
    });
    assert.deepEqual(
      wpns.filter((w) => w.stamLight === 6).map((w) => w.id).sort(),
      ["wpn_fists", "wpn_smacko", "wpn_steel_dagger"],
    );
    assert.deepEqual(
      wpns.filter((w) => w.stamHeavy === 30).map((w) => w.id).sort(),
      ["wpn_home_gold_greatsword", "wpn_steel_greatsword"],
    );
    for (const family of ["pick", "staff"]) {
      const fam = wpns.filter((w) => w.family === family);
      assert.ok(fam.length >= 5, `${family} family shrank`);
      for (const w of fam) {
        assert.equal(w.stamLight, 8, `"${w.id}" light cost drifted`);
        assert.equal(w.stamHeavy, 16, `"${w.id}" heavy cost drifted`);
      }
    }
    // Axe/mace are the heavy families: no light swing under 10.
    for (const w of wpns.filter((d) => d.family === "axe" || d.family === "mace")) {
      assert.ok(w.stamLight >= 10, `"${w.id}" swings too cheap for its family`);
    }
  });
});

// ---------------------------------------------------------------------------
// 81. Material tier and value census
// ---------------------------------------------------------------------------

describe("material tier and value census", () => {
  it("mats thin out with tier; king marrow alone breaks 120 crowns", () => {
    // §21/§34 pin mat stacks and rarity bands. The census: 40 mats,
    // twelve of them tier-0 gatherables and only two at tier 7, and
    // value ceilings set by the unique boss drops — Boe's fang and
    // Bram's heartwood at 120, the Grave King's marrow at 400 the
    // dearest material in the game, above every smelted bar.
    const mats = Object.values(PLAY_ITEMS).filter((d) => d.kind === "mat");
    assert.equal(mats.length, 40);
    const byTier = new Map<number, typeof mats>();
    for (const m of mats) byTier.set(m.tier, [...(byTier.get(m.tier) ?? []), m]);
    assert.deepEqual(
      Object.fromEntries([...byTier.entries()].sort((a, b) => a[0] - b[0]).map(([t, ms]) => [t, ms.length])),
      { 0: 12, 1: 1, 2: 3, 3: 5, 4: 5, 5: 8, 6: 4, 7: 2 },
    );
    const ceiling = (t: number) => Math.max(...byTier.get(t)!.map((m) => m.value));
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(ceiling), [9, 2, 6, 30, 120, 120, 90, 400]);
    assert.deepEqual(
      mats.filter((m) => m.value > 120).map((m) => m.id),
      ["mat_king_marrow"],
    );
    assert.deepEqual(
      mats.filter((m) => m.value === 120).map((m) => m.id).sort(),
      ["mat_boe_fang", "mat_bram_heartwood"],
    );
    // The one-crown floor is exactly five raw gatherables.
    assert.deepEqual(
      mats.filter((m) => m.value === 1).map((m) => m.id).sort(),
      ["mat_fibre", "mat_flint", "mat_stone", "mat_wheat", "mat_wood"],
    );
  });
});

// ---------------------------------------------------------------------------
// 82. Description opening-word census
// ---------------------------------------------------------------------------

describe("description opening-word census", () => {
  it("A-led and slot-led openings dominate; 46 openings are one-offs", () => {
    // §67/§69 pin slot-led and A/An/The openings. The full census:
    // 74 distinct opening words across 184 descriptions, material
    // names (Iron/Silver/Bronze) the next commonest after articles
    // and slot words, and nearly two-thirds of openings used once —
    // copy has not collapsed into a handful of templates.
    const census = new Map<string, number>();
    for (const def of Object.values(PLAY_ITEMS)) {
      const word = DESCRIPTIONS[def.id].trim().split(/\s+/)[0].replace(/[^A-Za-z']/g, "");
      census.set(word, (census.get(word) ?? 0) + 1);
    }
    assert.equal(census.size, 74);
    assert.equal([...census.values()].filter((n) => n === 1).length, 46);
    assert.deepEqual(
      Object.fromEntries([...census.entries()].filter(([, n]) => n > 4).sort((a, b) => b[1] - a[1])),
      {
        A: 38, Restores: 9, Iron: 7, Silver: 6, Bronze: 6,
        Head: 5, Chest: 5, Hands: 5, Legs: 5, Feet: 5,
      },
    );
    for (const [word, n] of census) {
      if (word === "A") continue;
      assert.ok(n <= 9, `opening word "${word}" repeats ${n} times`);
    }
  });
});

// ---------------------------------------------------------------------------
// 83. Armour defence census by slot
// ---------------------------------------------------------------------------

describe("armour defence census by slot", () => {
  it("chest carries the most defence; grave-iron chest is the lone 26", () => {
    // §20 pins the per-slot ladder; the census: 63 armour pieces hold
    // 476 defence in total, chest the heaviest slot and hands the
    // lightest, and no defence value between 19 and 25 exists — the
    // grave-iron chest jumps straight from the 18s to 26. Two
    // homestead pieces break their slot's tier order: rivet legs
    // (t4, 11) out-defend every t5 leg piece, hound boots (t5, 11)
    // every higher-tier foot piece.
    const arm = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
    assert.equal(arm.length, 63);
    assert.equal(arm.reduce((s, a) => s + a.defence, 0), 476);
    const bySlot = new Map<string, typeof arm>();
    for (const a of arm) bySlot.set(a.slot, [...(bySlot.get(a.slot) ?? []), a]);
    assert.deepEqual(
      Object.fromEntries(
        [...bySlot.entries()].map(([slot, ps]) => [
          slot,
          [ps.length, Math.max(...ps.map((p) => p.defence)), ps.reduce((s, p) => s + p.defence, 0)],
        ]),
      ),
      {
        off: [9, 18, 100],
        chest: [11, 26, 125],
        head: [10, 15, 66],
        hands: [10, 10, 34],
        legs: [10, 18, 91],
        feet: [10, 11, 48],
        trinket: [3, 6, 12],
      },
    );
    assert.deepEqual(
      arm.filter((a) => a.defence > 18).map((a) => [a.id, a.defence]),
      [["arm_gi_chest", 26]],
    );
    assert.deepEqual(
      arm.filter((a) => a.defence === 0).map((a) => a.id),
      ["arm_cloth"],
    );
    const legs = bySlot.get("legs")!;
    assert.ok(
      legs.find((a) => a.id === "arm_home_rivet_legs")!.defence >
        Math.max(...legs.filter((a) => a.tier === 5).map((a) => a.defence)),
    );
    const feet = bySlot.get("feet")!;
    assert.ok(
      feet.find((a) => a.id === "arm_home_hound_boots")!.defence >
        Math.max(...feet.filter((a) => a.tier > 5).map((a) => a.defence)),
    );
  });
});

// ---------------------------------------------------------------------------
// 84. Recipe output-count census
// ---------------------------------------------------------------------------

describe("recipe output-count census", () => {
  it("127 single-output recipes; batching is nine named recipes", () => {
    // §24/§35 pin batch kinds and stations. The census: of 136
    // recipes only nine yield more than one item, eight of them
    // homestead — town jerky (x3) is the sole town batch, and the
    // brick kiln's x4 is the largest yield in the game.
    const all = [
      ...RECIPES.map((r) => ({ ...r, world: "town" })),
      ...BASE_RECIPES.map((r) => ({ ...r, world: "base" })),
    ];
    assert.equal(all.length, 136);
    const census = new Map<number, number>();
    for (const r of all) census.set(r.n ?? 1, (census.get(r.n ?? 1) ?? 0) + 1);
    assert.deepEqual(Object.fromEntries([...census.entries()].sort((a, b) => a[0] - b[0])), {
      1: 127,
      2: 6,
      3: 2,
      4: 1,
    });
    assert.deepEqual(
      all.filter((r) => (r.n ?? 1) > 1).map((r) => [r.id, r.n, r.world]).sort(),
      [
        ["recipe_home_amethyst_tonic", 2, "base"],
        ["recipe_home_brick", 4, "base"],
        ["recipe_home_bronze_bar", 2, "base"],
        ["recipe_home_flatbread", 2, "base"],
        ["recipe_home_glass", 2, "base"],
        ["recipe_home_miner_pie", 2, "base"],
        ["recipe_home_plank", 3, "base"],
        ["recipe_home_ruby_elixir", 2, "base"],
        ["recipe_jerky", 3, "town"],
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// 85. Weapon damage census by family
// ---------------------------------------------------------------------------

describe("weapon damage census by family", () => {
  it("greatswords hit hardest, staves softest; six weapons reach 39+", () => {
    // §19/§24 pin reach, stamina and the tier ladder. The damage
    // census: 55 weapons from fists (4) to the Grave Blade (52),
    // greatsword the only family whose floor (35) beats most
    // families' ceilings, staff the softest real weapon family —
    // its grave staff caps at 20, under every other family's best.
    const wpn = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    assert.equal(wpn.length, 55);
    const byFam = new Map<string, typeof wpn>();
    for (const w of wpn) byFam.set(w.family, [...(byFam.get(w.family) ?? []), w]);
    assert.deepEqual(
      Object.fromEntries(
        [...byFam.entries()].map(([fam, ws]) => [
          fam,
          [ws.length, Math.min(...ws.map((w) => w.damage)), Math.max(...ws.map((w) => w.damage))],
        ]),
      ),
      {
        fists: [1, 4, 4],
        dagger: [3, 10, 28],
        pick: [9, 7, 22],
        sword: [12, 14, 39],
        axe: [6, 10, 50],
        mace: [5, 18, 34],
        spear: [5, 18, 30],
        greatsword: [4, 35, 52],
        staff: [5, 6, 20],
        bow: [5, 12, 33],
      },
    );
    assert.deepEqual(
      wpn.filter((w) => w.damage >= 39).map((w) => w.id).sort(),
      [
        "wpn_crownbreaker_axe",
        "wpn_finlay_longsword",
        "wpn_grave_blade",
        "wpn_graveiron_axe",
        "wpn_graveiron_sword",
        "wpn_home_gold_greatsword",
      ],
    );
    assert.deepEqual(
      wpn.filter((w) => w.damage <= 7).map((w) => w.id).sort(),
      ["wpn_ash_staff", "wpn_fists", "wpn_stone_pick"],
    );
  });
});

// ---------------------------------------------------------------------------
// 86. Consumable value census
// ---------------------------------------------------------------------------

describe("consumable value census", () => {
  it("21 consumables, all even-priced, last rites dearest at 140", () => {
    // §17 pins heal/value bands. The census: values run 4 (homestead
    // flatbread) to 140 (last rites), every price even, only four
    // consumables at 60+ — and the ruby elixir heals more than the
    // dearer greater draught, homestead alchemy undercutting town.
    const cons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable");
    assert.equal(cons.length, 21);
    assert.deepEqual(
      cons.map((c) => c.value).sort((a, b) => a - b),
      [4, 6, 6, 8, 8, 12, 14, 14, 16, 18, 20, 26, 28, 30, 30, 36, 40, 60, 80, 90, 140],
    );
    for (const c of cons) assert.equal(c.value % 2, 0, `"${c.id}" is odd-priced`);
    assert.deepEqual(
      cons.filter((c) => c.value >= 60).map((c) => [c.id, c.value]).sort(),
      [
        ["cons_greater_draught", 90],
        ["cons_home_hearth_feast", 60],
        ["cons_home_ruby_elixir", 80],
        ["cons_last_rites", 140],
      ],
    );
    const elixir = cons.find((c) => c.id === "cons_home_ruby_elixir")!;
    const draught = cons.find((c) => c.id === "cons_greater_draught")!;
    assert.ok(elixir.heal > draught.heal && elixir.value < draught.value);
  });
});

// ---------------------------------------------------------------------------
// 87. Description word-count census
// ---------------------------------------------------------------------------

describe("description word-count census", () => {
  it("templated armour is terse; lore items run long", () => {
    // §61 pins sentence counts, §36 char length. Word counts: the
    // 25 templated town-set pieces sit at 4 words (26th armour piece
    // joins them), armour averages shortest of any multi-item kind,
    // and only nine descriptions reach 17+ words — boss mats, staves
    // and named uniques, never a templated piece.
    const items = Object.values(PLAY_ITEMS);
    const wc = (id: string) => DESCRIPTIONS[id].trim().split(/\s+/).length;
    const dist: Record<number, number> = {};
    for (const d of items) dist[wc(d.id)] = (dist[wc(d.id)] ?? 0) + 1;
    assert.deepEqual(dist, {
      2: 3, 3: 10, 4: 28, 5: 2, 6: 12, 7: 14, 8: 21, 9: 14, 10: 14,
      11: 18, 12: 15, 13: 9, 14: 9, 15: 5, 16: 1, 17: 2, 18: 3, 19: 4,
    });
    assert.deepEqual(
      items.filter((d) => wc(d.id) === 2).map((d) => d.id).sort(),
      ["arm_cloth", "mat_leather", "mat_stone"],
    );
    assert.equal(items.filter((d) => d.kind === "armour" && wc(d.id) === 4).length, 26);
    assert.deepEqual(
      items.filter((d) => wc(d.id) >= 17).map((d) => d.id).sort(),
      [
        "arm_stump_shield",
        "cons_home_hearth_feast",
        "mat_boe_fang",
        "mat_bram_heartwood",
        "mat_king_marrow",
        "wpn_amethyst_staff",
        "wpn_ash_staff",
        "wpn_home_ruby_blade",
        "wpn_stevie_flipper",
      ],
    );
    const avg = (kind: string) => {
      const v = items.filter((d) => d.kind === kind);
      return v.reduce((a, d) => a + wc(d.id), 0) / v.length;
    };
    assert.ok(avg("armour") < avg("consumable"));
    assert.ok(avg("consumable") < avg("mat"));
    assert.ok(avg("mat") < avg("weapon"));
    assert.ok(avg("weapon") < avg("key"));
  });
});

// ---------------------------------------------------------------------------
// 88. Recipe station output-value census
// ---------------------------------------------------------------------------

describe("recipe station output-value census", () => {
  it("town stations mint the expensive gear; enchanter tops the list", () => {
    // §54 pins station recipe counts, §39 value ratios. Output
    // value (value x batch) per station: the enchanter's grave
    // staff (1600) is the dearest single craft in the game, town
    // recipes mint over 3x the homestead total, and the only
    // zero-value outputs are the blacksmith's three soulbound axes.
    const all = [...RECIPES, ...BASE_RECIPES];
    const outVal = (r: (typeof all)[number]) => PLAY_ITEMS[r.out].value * (r.n ?? 1);
    const byStation = new Map<string, number[]>();
    for (const r of all) {
      byStation.set(r.station, [...(byStation.get(r.station) ?? []), outVal(r)]);
    }
    assert.deepEqual(
      Object.fromEntries(
        [...byStation.entries()].map(([s, vs]) => [
          s,
          [vs.length, Math.min(...vs), Math.max(...vs), vs.reduce((a, b) => a + b, 0)],
        ]),
      ),
      {
        blacksmith: [17, 0, 1150, 6001],
        armourer: [23, 50, 1000, 6860],
        alchemist: [4, 28, 140, 298],
        hand: [2, 6, 6, 12],
        bench: [16, 8, 320, 881],
        forge: [4, 30, 90, 240],
        enchanter: [6, 30, 1600, 4070],
        cook: [8, 8, 36, 160],
        base_workbench: [4, 8, 24, 78],
        base_forge: [2, 24, 40, 64],
        base_anvil: [25, 13, 476, 3574],
        base_alchemy: [4, 6, 160, 244],
        base_rack: [2, 16, 29, 45],
        base_furnace: [9, 5, 70, 269],
        base_sawmill: [1, 6, 6, 6],
        base_jeweller: [5, 60, 520, 1420],
        base_campfire: [4, 8, 30, 76],
      },
    );
    const town = RECIPES.reduce((a, r) => a + outVal(r), 0);
    const base = BASE_RECIPES.reduce((a, r) => a + outVal(r), 0);
    assert.equal(town, 18522);
    assert.equal(base, 5776);
    assert.ok(town > 3 * base);
    assert.deepEqual(
      all.filter((r) => outVal(r) === 0).map((r) => [r.id, r.station]).sort(),
      [
        ["recipe_crownbreaker_axe", "blacksmith"],
        ["recipe_fangbreaker", "blacksmith"],
        ["recipe_heartwood_axe", "blacksmith"],
      ],
    );
    const dearest = all.reduce((a, r) => (outVal(r) > outVal(a) ? r : a));
    assert.equal(dearest.id, "recipe_grave_staff");
    assert.equal(outVal(dearest), 1600);
  });
});

// ---------------------------------------------------------------------------
// 89. Item value census by kind, rarity and tier
// ---------------------------------------------------------------------------

describe("item value census by kind, rarity and tier", () => {
  it("epics hold 43% of catalogue value; legendaries are priceless", () => {
    // §74 pins the dearest item per tier. The full census: 184
    // items totalling 25162 crowns of catalogue value, weapons
    // ahead of armour, 15 epics holding more value than all 74
    // commons and 46 uncommons combined, and tier 7 outvaluing
    // tier 5 despite 25 fewer items.
    const items = Object.values(PLAY_ITEMS);
    assert.equal(items.reduce((a, d) => a + d.value, 0), 25162);
    const census = (key: (d: (typeof items)[number]) => string | number) => {
      const m = new Map<string | number, [number, number]>();
      for (const d of items) {
        const [n, sum] = m.get(key(d)) ?? [0, 0];
        m.set(key(d), [n + 1, sum + d.value]);
      }
      return Object.fromEntries(m);
    };
    assert.deepEqual(census((d) => d.kind), {
      coin: [1, 1],
      mat: [40, 1290],
      weapon: [55, 12826],
      armour: [63, 10359],
      trinket: [1, 0],
      consumable: [21, 686],
      key: [3, 0],
    });
    assert.deepEqual(census((d) => d.rarity), {
      common: [74, 1996],
      uncommon: [46, 4806],
      unique: [15, 640],
      rare: [29, 6820],
      epic: [15, 10900],
      legendary: [5, 0],
    });
    assert.deepEqual(census((d) => d.tier), {
      0: [37, 734],
      1: [7, 78],
      2: [10, 145],
      3: [20, 613],
      4: [28, 1577],
      5: [41, 6477],
      6: [25, 6418],
      7: [16, 9120],
    });
    const epic = items.filter((d) => d.rarity === "epic");
    assert.ok(epic.reduce((a, d) => a + d.value, 0) > 25162 * 0.43);
    assert.ok(Math.min(...epic.map((d) => d.value)) >= 140);
  });
});

// ---------------------------------------------------------------------------
// 90. Recipe input-value census
// ---------------------------------------------------------------------------

describe("recipe input-value census", () => {
  it("dearest basket feeds a soulbound axe; cheapest costs 2 crowns", () => {
    // §88 pins station output values, §39 output/input ratios.
    // Input baskets: no recipe is free, the dearest (536) feeds
    // the soulbound crownbreaker axe — value destroyed by design —
    // and homestead baskets total 82% of town despite minting
    // under a third of the output value (§88).
    const all = [...RECIPES, ...BASE_RECIPES];
    const inVal = (r: (typeof all)[number]) =>
      r.inputs.reduce((a, i) => a + PLAY_ITEMS[i.id].value * i.n, 0);
    for (const r of all) assert.ok(inVal(r) > 0, `"${r.id}" has a free basket`);
    assert.deepEqual(
      all.map((r) => [r.id, inVal(r)]).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 3),
      [
        ["recipe_crownbreaker_axe", 536],
        ["recipe_home_gold_chest", 460],
        ["recipe_grave_staff", 414],
      ],
    );
    assert.equal(Math.min(...all.map(inVal)), 2);
    assert.deepEqual(
      all.filter((r) => inVal(r) === 2).map((r) => r.id).sort(),
      ["recipe_bandage", "recipe_home_flatbread", "recipe_home_plank"],
    );
    assert.equal(RECIPES.reduce((a, r) => a + inVal(r), 0), 7129);
    assert.equal(BASE_RECIPES.reduce((a, r) => a + inVal(r), 0), 5839);
    const crownbreaker = all.find((r) => r.id === "recipe_crownbreaker_axe")!;
    assert.equal(PLAY_ITEMS[crownbreaker.out].value, 0);
    assert.ok(PLAY_ITEMS[crownbreaker.out].soulbound);
  });
});

// ---------------------------------------------------------------------------
// 91. Recipe level vs output-tier gap census
// ---------------------------------------------------------------------------

describe("recipe level vs output-tier gap census", () => {
  it("unlock level tracks output tier; homestead runs ahead of it", () => {
    // §77 censuses gates alone. Against output tier: the modal gap
    // is +1 (38 recipes unlock one level past their tier), 23 unlock
    // below tier — 17 of them homestead, the base letting you forge
    // ahead of your level — and the widest gap is last rites, a
    // tier-0 consumable gated to level 14. Tier 5+ outputs are
    // never ungated (§50), tier 7 never before 14.
    const all = [...RECIPES, ...BASE_RECIPES];
    const gap = (r: (typeof all)[number]) => (r.level ?? 1) - PLAY_ITEMS[r.out].tier;
    const dist: Record<number, number> = {};
    for (const r of all) dist[gap(r)] = (dist[gap(r)] ?? 0) + 1;
    assert.deepEqual(dist, {
      "-3": 3, "-2": 13, "-1": 7, 0: 4, 1: 38, 2: 17, 3: 15, 4: 7,
      5: 13, 6: 3, 7: 10, 8: 4, 10: 1, 14: 1,
    });
    assert.deepEqual(
      all.filter((r) => gap(r) === -3).map((r) => r.id).sort(),
      ["recipe_home_blade", "recipe_home_rivet_iron", "recipe_ironwood_spear"],
    );
    assert.deepEqual(all.filter((r) => gap(r) === 14).map((r) => r.id), ["recipe_last_rites"]);
    const neg = all.filter((r) => gap(r) < 0);
    assert.equal(neg.length, 23);
    const baseIds = new Set(BASE_RECIPES.map((r) => r.id));
    assert.equal(neg.filter((r) => baseIds.has(r.id)).length, 17);
    const bands: Record<number, [number, number, number]> = {};
    for (const r of all) {
      const t = PLAY_ITEMS[r.out].tier;
      const lv = r.level ?? 1;
      const b = (bands[t] ??= [0, Infinity, -Infinity]);
      b[0] += 1;
      b[1] = Math.min(b[1], lv);
      b[2] = Math.max(b[2], lv);
    }
    assert.deepEqual(bands, {
      0: [24, 1, 14], 1: [7, 1, 2], 2: [8, 1, 3], 3: [18, 1, 6],
      4: [18, 1, 7], 5: [35, 6, 9], 6: [15, 7, 12], 7: [11, 14, 15],
    });
  });
});

// ---------------------------------------------------------------------------
// 92. Passive word-count by rarity
// ---------------------------------------------------------------------------

describe("passive word-count by rarity", () => {
  it("rarer passives explain themselves at greater length", () => {
    // §58 pins passive text form. By rarity the average length
    // climbs every step — common 6.0 words to unique 8.6 — and the
    // extremes are named: smacko's 12-word passive longest, the
    // ash staff and fangbreaker tersest at 3. No legendary carries
    // one (§58), so the ladder ends at unique.
    const pass = Object.values(PLAY_ITEMS).filter((d) => d.passive);
    assert.equal(pass.length, 32);
    const wc = (d: (typeof pass)[number]) => d.passive!.trim().split(/\s+/).length;
    const census: Record<string, [number, number, number]> = {};
    for (const d of pass) {
      const c = (census[d.rarity] ??= [0, Infinity, -Infinity]);
      c[0] += 1;
      c[1] = Math.min(c[1], wc(d));
      c[2] = Math.max(c[2], wc(d));
    }
    assert.deepEqual(census, {
      common: [8, 3, 9],
      uncommon: [7, 5, 8],
      rare: [7, 3, 11],
      epic: [3, 6, 11],
      unique: [7, 6, 12],
    });
    const avg = (rarity: string) => {
      const v = pass.filter((d) => d.rarity === rarity);
      return v.reduce((a, d) => a + wc(d), 0) / v.length;
    };
    const ladder = ["common", "uncommon", "rare", "epic", "unique"].map(avg);
    for (let i = 1; i < ladder.length; i++) {
      assert.ok(ladder[i] > ladder[i - 1], `passive length ladder breaks at step ${i}`);
    }
    assert.deepEqual(pass.filter((d) => wc(d) === 12).map((d) => d.id), ["wpn_smacko"]);
    assert.deepEqual(
      pass.filter((d) => wc(d) === 3).map((d) => d.id).sort(),
      ["wpn_ash_staff", "wpn_fangbreaker"],
    );
  });
});

// ---------------------------------------------------------------------------
// 93. Most-consumed recipe inputs census
// ---------------------------------------------------------------------------

describe("most-consumed recipe inputs census", () => {
  it("leather feeds the crafting economy; most inputs are shared", () => {
    // §79 censuses inputs per recipe, §90 their value. By volume:
    // 47 distinct inputs, 653 units across 136 recipes, leather
    // alone in 51 recipes (71 units) — every armour set wants it.
    // Town consumes 368 units to homestead's 285, yet only 18
    // inputs are town-only and 9 base-only; the other 20 feed both
    // worlds. Sixteen inputs are spent exactly once, six of them
    // weapons consumed by their own upgrade (§51).
    const all = [...RECIPES, ...BASE_RECIPES];
    const units = new Map<string, number>();
    const using = new Map<string, number>();
    for (const r of all) {
      for (const i of r.inputs) {
        units.set(i.id, (units.get(i.id) ?? 0) + i.n);
        using.set(i.id, (using.get(i.id) ?? 0) + 1);
      }
    }
    assert.equal(units.size, 47);
    assert.equal([...units.values()].reduce((a, b) => a + b, 0), 653);
    assert.deepEqual(
      [...units.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4),
      [["mat_leather", 71], ["mat_wood", 59], ["mat_iron", 55], ["mat_steel", 52]],
    );
    assert.equal(using.get("mat_leather"), 51);
    const worldUnits = (rs: readonly (typeof all)[number][]) =>
      rs.reduce((a, r) => a + r.inputs.reduce((b, i) => b + i.n, 0), 0);
    assert.equal(worldUnits(RECIPES), 368);
    assert.equal(worldUnits(BASE_RECIPES), 285);
    const inputsOf = (rs: readonly (typeof all)[number][]) => new Set(rs.flatMap((r) => r.inputs.map((i) => i.id)));
    const town = inputsOf(RECIPES);
    const base = inputsOf(BASE_RECIPES);
    assert.equal([...town].filter((id) => !base.has(id)).length, 18);
    assert.deepEqual(
      [...base].filter((id) => !town.has(id)).sort(),
      [
        "cons_home_amethyst_tonic", "cons_home_salve", "gem_sapphire",
        "mat_bronze_bar", "mat_gold_bar", "mat_plank", "mat_silver_bar",
        "mat_stone", "mat_tin",
      ],
    );
    assert.equal([...town].filter((id) => base.has(id)).length, 20);
    const once = [...using.entries()].filter(([, n]) => n === 1).map(([id]) => id);
    assert.equal(once.length, 16);
    assert.equal(once.filter((id) => PLAY_ITEMS[id].kind === "weapon").length, 6);
  });
});

// ---------------------------------------------------------------------------
// 94. Item name length census
// ---------------------------------------------------------------------------

describe("item name length census", () => {
  it("names run 4 to 24 characters, modal length 15", () => {
    // §61 censuses name word counts, §70 punctuation. By character:
    // five four-letter staples (Bone, Coal, Iron, Ruby, Wood), the
    // Marrow of the Grave King longest at 24, and no name sits at
    // 23 — the black knight pieces fill 20-22 beneath it.
    const items = Object.values(PLAY_ITEMS);
    const dist: Record<number, number> = {};
    for (const d of items) dist[d.name.length] = (dist[d.name.length] ?? 0) + 1;
    assert.deepEqual(dist, {
      4: 5, 5: 5, 6: 5, 7: 3, 8: 8, 9: 8, 10: 21, 11: 20, 12: 11,
      13: 8, 14: 16, 15: 22, 16: 16, 17: 10, 18: 13, 19: 4, 20: 6,
      21: 1, 22: 1, 24: 1,
    });
    assert.deepEqual(
      items.filter((d) => d.name.length === 4).map((d) => d.name).sort(),
      ["Bone", "Coal", "Iron", "Ruby", "Wood"],
    );
    assert.deepEqual(
      items.filter((d) => d.name.length >= 21).map((d) => d.name).sort(),
      ["Black Knight Gauntlets", "Black Knight Sabatons", "Marrow of the Grave King"],
    );
    assert.equal(Math.max(...Object.values(dist)), 22);
  });
});

// ---------------------------------------------------------------------------
// 95. Description character-length census by kind
// ---------------------------------------------------------------------------

describe("description character-length census by kind", () => {
  it("weapons carry the most prose; armour the least per piece", () => {
    // §87 censuses description words. By character: 9,136 across
    // the roster, weapons the largest share, armour the shortest
    // average of any multi-item kind (templated pieces, §59). The
    // stevie flipper's 104 characters are the longest single
    // description; leather's 11 the shortest.
    const items = Object.values(PLAY_ITEMS);
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of items) {
      const len = DESCRIPTIONS[d.id].length;
      const c = (census[d.kind] ??= [0, Infinity, -Infinity, 0]);
      c[0] += 1;
      c[1] = Math.min(c[1], len);
      c[2] = Math.max(c[2], len);
      c[3] += len;
    }
    assert.deepEqual(census, {
      coin: [1, 69, 69, 69],
      mat: [40, 11, 94, 2126],
      weapon: [55, 18, 104, 3034],
      armour: [63, 13, 82, 2593],
      trinket: [1, 77, 77, 77],
      consumable: [21, 19, 100, 1042],
      key: [3, 58, 78, 195],
    });
    assert.equal(items.reduce((a, d) => a + DESCRIPTIONS[d.id].length, 0), 9136);
    const avg = (kind: string) => census[kind][3] / census[kind][0];
    assert.ok(avg("armour") < avg("consumable"));
    assert.ok(avg("consumable") < avg("mat"));
    assert.ok(avg("mat") < avg("weapon"));
    assert.deepEqual(
      items.filter((d) => DESCRIPTIONS[d.id].length === 104).map((d) => d.id),
      ["wpn_stevie_flipper"],
    );
    assert.deepEqual(
      items.filter((d) => DESCRIPTIONS[d.id].length === 11).map((d) => d.id),
      ["mat_leather"],
    );
  });
});

// ---------------------------------------------------------------------------
// 96. Weapon value census by family
// ---------------------------------------------------------------------------

describe("weapon value census by family", () => {
  it("swords hold the most value; staves the dearest single piece", () => {
    // §85 censuses damage by family, §89 value by kind. By family:
    // twelve swords total 3,384 crowns, ahead of five staves at
    // 3,080 — yet the dearest single weapon is a staff (grave,
    // 1,600, §88). Six families contain a soulbound zero-value
    // member; dagger, spear, staff and bow are tradeable throughout.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of weapons) {
      const c = (census[d.family] ??= [0, Infinity, -Infinity, 0]);
      c[0] += 1;
      c[1] = Math.min(c[1], d.value);
      c[2] = Math.max(c[2], d.value);
      c[3] += d.value;
    }
    assert.deepEqual(census, {
      fists: [1, 0, 0, 0],
      dagger: [3, 6, 850, 1056],
      pick: [9, 0, 260, 490],
      sword: [12, 0, 1100, 3384],
      axe: [6, 0, 1150, 1308],
      mace: [5, 0, 720, 857],
      spear: [5, 40, 260, 690],
      greatsword: [4, 0, 420, 740],
      staff: [5, 40, 1600, 3080],
      bow: [5, 26, 640, 1221],
    });
    assert.deepEqual(
      Object.entries(census).filter(([, c]) => c[1] > 0).map(([f]) => f).sort(),
      ["bow", "dagger", "spear", "staff"],
    );
    assert.ok(census.sword[3] > census.staff[3]);
    assert.ok(census.staff[2] > census.axe[2]);
  });
});

// ---------------------------------------------------------------------------
// 97. Recipe station input census
// ---------------------------------------------------------------------------

describe("recipe station input census", () => {
  it("the homestead anvil is the busiest bench in the game", () => {
    // §88 censuses station output value, §93 inputs overall. By
    // station: base_anvil runs 25 recipes consuming 145 units —
    // more than any town station — while base_sawmill is the sole
    // single-recipe station, eating one distinct input (wood).
    // Blacksmith and bench tie widest at 13 distinct inputs.
    const all = [...RECIPES, ...BASE_RECIPES];
    const census = new Map<string, [number, number, Set<string>]>();
    for (const r of all) {
      const c = census.get(r.station) ?? [0, 0, new Set<string>()];
      c[0] += 1;
      c[1] += r.inputs.reduce((a, i) => a + i.n, 0);
      for (const i of r.inputs) c[2].add(i.id);
      census.set(r.station, c);
    }
    assert.deepEqual(
      Object.fromEntries([...census.entries()].map(([s, c]) => [s, [c[0], c[1], c[2].size]])),
      {
        blacksmith: [17, 96, 13],
        armourer: [23, 92, 8],
        alchemist: [4, 13, 7],
        hand: [2, 5, 3],
        bench: [16, 74, 13],
        forge: [4, 24, 6],
        enchanter: [6, 40, 12],
        cook: [8, 24, 5],
        base_workbench: [4, 25, 6],
        base_forge: [2, 17, 4],
        base_anvil: [25, 145, 11],
        base_alchemy: [4, 14, 7],
        base_rack: [2, 10, 3],
        base_furnace: [9, 39, 12],
        base_sawmill: [1, 2, 1],
        base_jeweller: [5, 24, 8],
        base_campfire: [4, 9, 4],
      },
    );
    assert.equal([...census.values()].reduce((a, c) => a + c[1], 0), 653);
    const busiest = [...census.entries()].sort((a, b) => b[1][0] - a[1][0])[0];
    assert.equal(busiest[0], "base_anvil");
    assert.deepEqual(
      [...census.entries()].filter(([, c]) => c[0] === 1).map(([s]) => s),
      ["base_sawmill"],
    );
  });
});

// ---------------------------------------------------------------------------
// 98. Consumable heal census
// ---------------------------------------------------------------------------

describe("consumable heal census", () => {
  it("21 consumables heal 18 to 160; the median is the draught", () => {
    // §86 censuses consumable value, §41 heal by station. The heal
    // ladder itself: 1,415 total across 21 items, 17 distinct
    // values with four duplicated rungs (30, 55, 65, 110), median
    // the 60-heal draught. Homestead cooking sums 595 against
    // town's 820, but holds the second-strongest heal (ruby elixir
    // 150, behind only last rites at 160).
    const cons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable");
    assert.equal(cons.length, 21);
    const heals = cons.map((d) => d.heal).sort((a, b) => a - b);
    assert.deepEqual(heals, [
      18, 25, 28, 30, 30, 32, 42, 50, 55, 55, 60, 65, 65, 70, 75,
      90, 95, 110, 110, 150, 160,
    ]);
    assert.equal(heals.reduce((a, b) => a + b, 0), 1415);
    assert.equal(heals[10], 60);
    assert.equal(cons.find((d) => d.heal === 60)?.id, "cons_draught");
    const dup = [...new Set(heals)].filter((h) => heals.filter((x) => x === h).length > 1);
    assert.deepEqual(dup, [30, 55, 65, 110]);
    const home = cons.filter((d) => d.id.startsWith("cons_home_"));
    assert.equal(home.length, 8);
    assert.equal(home.reduce((a, d) => a + d.heal, 0), 595);
    assert.equal(cons.filter((d) => !d.id.startsWith("cons_home_")).reduce((a, d) => a + d.heal, 0), 820);
    assert.deepEqual(
      cons.filter((d) => d.heal >= 150).map((d) => d.id).sort(),
      ["cons_home_ruby_elixir", "cons_last_rites"],
    );
  });
});

// ---------------------------------------------------------------------------
// 99. Armour value census by slot
// ---------------------------------------------------------------------------

describe("armour value census by slot", () => {
  it("chest holds the money; Grave Iron tops every worn slot", () => {
    // §83 censuses armour defence, §96 weapon value by family. By
    // slot [count, soulbound, min, max, sum]: chest is the dearest
    // slot (2,643 of 10,359 total), hands the cheapest body slot.
    // A Grave Iron piece is the dearest in every body/off slot;
    // the five zero-value pieces are exactly the soulbound Black
    // Knight set, and all three trinket-slot pieces are homestead
    // jewellery with no soulbound among them.
    const armour = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
    const census = new Map<string, [number, number, number, number, number]>();
    for (const d of armour) {
      const c = census.get(d.slot) ?? [0, 0, Infinity, 0, 0];
      c[0] += 1;
      if (d.soulbound) c[1] += 1;
      c[2] = Math.min(c[2], d.value);
      c[3] = Math.max(c[3], d.value);
      c[4] += d.value;
      census.set(d.slot, c);
    }
    assert.deepEqual(Object.fromEntries(census), {
      off: [9, 0, 8, 760, 1390],
      chest: [11, 1, 0, 1000, 2643],
      head: [10, 1, 0, 600, 1841],
      hands: [10, 1, 0, 450, 1041],
      legs: [10, 1, 0, 700, 1872],
      feet: [10, 1, 0, 450, 1052],
      trinket: [3, 0, 60, 300, 520],
    });
    assert.equal(armour.reduce((a, d) => a + d.value, 0), 10359);
    for (const slot of ["chest", "legs", "head", "hands", "feet", "off"]) {
      const dearest = armour
        .filter((d) => d.slot === slot)
        .sort((a, b) => b.value - a.value)[0];
      assert.ok(dearest.id.startsWith("arm_gi_"), `${slot} dearest ${dearest.id}`);
    }
    assert.deepEqual(
      armour.filter((d) => d.value === 0).map((d) => d.id).sort(),
      ["arm_bk_chest", "arm_bk_feet", "arm_bk_hands", "arm_bk_head", "arm_bk_legs"],
    );
    assert.ok(
      armour
        .filter((d) => d.slot === "trinket")
        .every((d) => d.id.startsWith("trk_home_") && !d.soulbound),
    );
  });
});

// ---------------------------------------------------------------------------
// 100. Description sentence-length census
// ---------------------------------------------------------------------------

describe("description sentence-length census", () => {
  it("309 sentences, median 25 chars, none over 58", () => {
    // §87 censuses whole-description words, §95 characters by kind.
    // Sentence by sentence (split on ". ", trailing stop dropped):
    // 309 sentences from "Raw" (mat_meat, 3 chars) to the ruby
    // blade's 58-char ember-edge line, median 25, modal bucket
    // 20-29. Only two sentences run six chars or fewer. Per kind
    // [sentences, min, upper-median, max]: consumables are the
    // most uniform (their "Restores N health" closers), keys the
    // longest-median kind bar the lone coin.
    const sentences: Array<[string, string]> = [];
    for (const [id, desc] of Object.entries(DESCRIPTIONS)) {
      for (const s of desc.split(". ")) sentences.push([id, s.replace(/\.$/, "")]);
    }
    assert.equal(sentences.length, 309);
    const lens = sentences.map(([, s]) => s.length).sort((a, b) => a - b);
    assert.equal(lens[0], 3);
    assert.equal(lens[154], 25);
    assert.equal(lens[lens.length - 1], 58);
    assert.deepEqual(
      [
        lens.filter((x) => x < 10).length,
        lens.filter((x) => x >= 10 && x < 20).length,
        lens.filter((x) => x >= 20 && x < 30).length,
        lens.filter((x) => x >= 30 && x < 40).length,
        lens.filter((x) => x >= 40 && x < 50).length,
        lens.filter((x) => x >= 50).length,
      ],
      [5, 63, 121, 71, 34, 15],
    );
    assert.deepEqual(
      sentences.filter(([, s]) => s.length <= 6).map(([id, s]) => [id, s]),
      [
        ["mat_meat", "Raw"],
        ["wpn_steel_dagger", "Quick"],
      ],
    );
    assert.equal(sentences.find(([, s]) => s.length === 58)?.[0], "wpn_home_ruby_blade");
    const byKind = new Map<string, number[]>();
    for (const [id, s] of sentences) {
      const kind = PLAY_ITEMS[id].kind;
      byKind.set(kind, [...(byKind.get(kind) ?? []), s.length]);
    }
    assert.deepEqual(
      Object.fromEntries(
        [...byKind.entries()].map(([k, v]) => {
          const sorted = [...v].sort((a, b) => a - b);
          return [k, [v.length, sorted[0], sorted[Math.floor(v.length / 2)], sorted[v.length - 1]]];
        }),
      ),
      {
        mat: [70, 3, 31, 52],
        consumable: [35, 18, 19, 57],
        weapon: [99, 5, 27, 58],
        key: [6, 25, 30, 42],
        armour: [95, 12, 24, 56],
        coin: [2, 17, 49, 49],
        trinket: [2, 36, 38, 38],
      },
    );
  });
});

// ---------------------------------------------------------------------------
// 101. Station output-kind counts
// ---------------------------------------------------------------------------

describe("station output-kind counts", () => {
  it("armourer/base_anvil make the armour, smiths the weapons", () => {
    // §35 pins which kinds each station may output; this pins how
    // many. Armour is concentrated: armourer 23 + base_anvil 17 of
    // 63 armour recipes. Only bench is perfectly split (8/8), only
    // base_jeweller mixes a lone weapon into armour, and the two
    // mat outputs at town stations are the blacksmith/enchanter
    // refining exceptions.
    const byStation: Record<string, Record<string, number>> = {};
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      const kind = PLAY_ITEMS[r.out].kind;
      byStation[r.station] ??= {};
      byStation[r.station][kind] = (byStation[r.station][kind] ?? 0) + 1;
    }
    assert.deepEqual(byStation, {
      blacksmith: { weapon: 16, mat: 1 },
      armourer: { armour: 23 },
      alchemist: { consumable: 4 },
      hand: { weapon: 1, consumable: 1 },
      bench: { armour: 8, weapon: 8 },
      forge: { weapon: 4 },
      enchanter: { weapon: 5, mat: 1 },
      cook: { consumable: 8 },
      base_workbench: { armour: 3, weapon: 1 },
      base_forge: { weapon: 2 },
      base_anvil: { weapon: 8, armour: 17 },
      base_alchemy: { consumable: 4 },
      base_rack: { armour: 2 },
      base_furnace: { mat: 7, consumable: 2 },
      base_sawmill: { mat: 1 },
      base_jeweller: { armour: 4, weapon: 1 },
      base_campfire: { consumable: 4 },
    });
  });
});

// ---------------------------------------------------------------------------
// 102. Recipe level census by station
// ---------------------------------------------------------------------------

describe("recipe level census by station", () => {
  it("enchanter gates highest, hand/sawmill never gate", () => {
    // Per station [recipes, min level, max level, ungated count,
    // level sum] with ungated counted as level 1. §54 pinned the
    // gated-only stations; here the full shape: enchanter's floor
    // of 8 is the highest in the game, armourer's 23 recipes carry
    // the largest level sum, and cook is the most open town
    // station (6 of 8 ungated).
    const levels = new Map<string, number[]>();
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      levels.set(r.station, [...(levels.get(r.station) ?? []), r.level ?? 1]);
    }
    assert.deepEqual(
      Object.fromEntries(
        [...levels.entries()].map(([s, v]) => [
          s,
          [v.length, Math.min(...v), Math.max(...v), v.filter((x) => x === 1).length, v.reduce((a, b) => a + b, 0)],
        ]),
      ),
      {
        blacksmith: [17, 1, 14, 1, 138],
        armourer: [23, 5, 14, 0, 191],
        alchemist: [4, 1, 14, 1, 31],
        hand: [2, 1, 1, 2, 2],
        bench: [16, 1, 8, 5, 44],
        forge: [4, 2, 5, 0, 15],
        enchanter: [6, 8, 15, 0, 63],
        cook: [8, 1, 5, 6, 16],
        base_workbench: [4, 1, 5, 3, 8],
        base_forge: [2, 1, 8, 1, 9],
        base_anvil: [25, 1, 11, 8, 164],
        base_alchemy: [4, 1, 10, 1, 20],
        base_rack: [2, 1, 6, 1, 7],
        base_furnace: [9, 1, 9, 5, 35],
        base_sawmill: [1, 1, 1, 1, 1],
        base_jeweller: [5, 4, 12, 0, 47],
        base_campfire: [4, 1, 5, 2, 12],
      },
    );
  });
});

// ---------------------------------------------------------------------------
// 103. Name word-count census by kind
// ---------------------------------------------------------------------------

describe("name word-count census by kind", () => {
  it("armour never one word, mats own the one-word names", () => {
    // §61 censused name lengths overall; by kind: armour is always
    // two or three words (material + slot word), 18 of the 22
    // one-word names are raw mats, and the only non-mat one-word
    // names are the crown, fists, Smacko and the bandage. The
    // five-word Marrow of the Grave King is the sole name past
    // three words.
    const byKind: Record<string, Record<number, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      const words = d.name.split(" ").length;
      byKind[d.kind] ??= {};
      byKind[d.kind][words] = (byKind[d.kind][words] ?? 0) + 1;
    }
    assert.deepEqual(byKind, {
      coin: { 1: 1 },
      mat: { 1: 18, 2: 21, 5: 1 },
      weapon: { 1: 2, 2: 43, 3: 10 },
      armour: { 2: 45, 3: 18 },
      trinket: { 3: 1 },
      consumable: { 1: 1, 2: 17, 3: 3 },
      key: { 2: 2, 3: 1 },
    });
    assert.deepEqual(
      Object.values(PLAY_ITEMS)
        .filter((d) => d.kind !== "mat" && d.name.split(" ").length === 1)
        .map((d) => d.id)
        .sort(),
      ["coin_crown", "cons_bandage", "wpn_fists", "wpn_smacko"],
    );
  });
});

// ---------------------------------------------------------------------------
// 104. Material value census by rarity
// ---------------------------------------------------------------------------

describe("material value census by rarity", () => {
  it("unique mats hold most mat value in three items", () => {
    // Per rarity [count, min, max, total]: common mats are pocket
    // change (19 items, 69 crowns all-in, none over 12), while the
    // three unique boss mats total 640 — more than every other
    // mat combined (650 across the other 37). Rare and uncommon
    // totals nearly tie (290 vs 291) despite 5 vs 13 items.
    const byRarity = new Map<string, number[]>();
    for (const d of Object.values(PLAY_ITEMS).filter((d) => d.kind === "mat")) {
      byRarity.set(d.rarity, [...(byRarity.get(d.rarity) ?? []), d.value]);
    }
    assert.deepEqual(
      Object.fromEntries(
        [...byRarity.entries()].map(([r, v]) => [
          r,
          [v.length, Math.min(...v), Math.max(...v), v.reduce((a, b) => a + b, 0)],
        ]),
      ),
      {
        common: [19, 1, 12, 69],
        uncommon: [13, 4, 70, 291],
        rare: [5, 40, 90, 290],
        unique: [3, 120, 400, 640],
      },
    );
    const uniqueTotal = byRarity.get("unique")!.reduce((a, b) => a + b, 0);
    const restTotal = [...byRarity.entries()]
      .filter(([r]) => r !== "unique")
      .flatMap(([, v]) => v)
      .reduce((a, b) => a + b, 0);
    assert.equal(restTotal, 650);
    assert.ok(uniqueTotal > restTotal - 20, "unique mats nearly outweigh all other mats");
  });
});

// ---------------------------------------------------------------------------
// 105. Weapon and armour value census by rarity
// ---------------------------------------------------------------------------

describe("weapon and armour value census by rarity", () => {
  it("epic gear holds nearly half the gear value; soulbound rarities zero", () => {
    // §89 censuses value by rarity overall, §104 materials alone.
    // Gear: six epic weapons total 6,120 of 12,826 weapon value,
    // eight epic armour pieces 4,640 of 10,359 — and the two
    // soulbound rarities price at exactly zero (nine unique
    // weapons, five legendary armour pieces, §53). Epic floors
    // (520 weapon, 300 armour) clear every common ceiling.
    const items = Object.values(PLAY_ITEMS);
    const census = (kind: string) => {
      const c: Record<string, [number, number, number, number]> = {};
      for (const d of items.filter((i) => i.kind === kind)) {
        const e = (c[d.rarity] ??= [0, Infinity, -Infinity, 0]);
        e[0] += 1;
        e[1] = Math.min(e[1], d.value);
        e[2] = Math.max(e[2], d.value);
        e[3] += d.value;
      }
      return c;
    };
    assert.deepEqual(census("weapon"), {
      common: [19, 0, 120, 948],
      uncommon: [12, 38, 320, 2118],
      rare: [9, 0, 720, 3640],
      epic: [6, 520, 1600, 6120],
      unique: [9, 0, 0, 0],
    });
    assert.deepEqual(census("armour"), {
      common: [25, 2, 143, 870],
      uncommon: [14, 29, 333, 2189],
      rare: [11, 132, 476, 2660],
      legendary: [5, 0, 0, 0],
      epic: [8, 300, 1000, 4640],
    });
    assert.ok(census("weapon").epic[1] > census("weapon").common[2]);
    assert.ok(census("armour").epic[1] > census("armour").common[2]);
  });
});

// ---------------------------------------------------------------------------
// 106. Description words and consumable heal by rarity
// ---------------------------------------------------------------------------

describe("description words and consumable heal by rarity", () => {
  it("unique items get the longest prose; heal climbs with rarity", () => {
    // §87 censuses description words overall, §92 passive words by
    // rarity. Whole descriptions: unique items average longest
    // (204 words over 15), legendary shortest — the five black
    // knight pieces at exactly four templated words each (§59).
    // Consumable heal floors climb every rarity step, common 18
    // to the lone epic at 160, and rare's three average highest
    // of the multi-item rarities.
    const items = Object.values(PLAY_ITEMS);
    const wc = (id: string) => DESCRIPTIONS[id].trim().split(/\s+/).length;
    const words: Record<string, [number, number, number, number]> = {};
    for (const d of items) {
      const e = (words[d.rarity] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], wc(d.id));
      e[2] = Math.max(e[2], wc(d.id));
      e[3] += wc(d.id);
    }
    assert.deepEqual(words, {
      common: [74, 2, 19, 594],
      uncommon: [46, 3, 16, 394],
      unique: [15, 7, 19, 204],
      rare: [29, 3, 19, 278],
      epic: [15, 4, 18, 148],
      legendary: [5, 4, 4, 20],
    });
    const avgWords = (r: string) => words[r][3] / words[r][0];
    assert.ok(avgWords("unique") > avgWords("epic"));
    assert.ok(avgWords("epic") > avgWords("rare"));
    assert.ok(avgWords("rare") > avgWords("uncommon"));
    assert.ok(avgWords("uncommon") > avgWords("common"));
    assert.ok(avgWords("common") > avgWords("legendary"));
    const heal: Record<string, [number, number, number, number]> = {};
    for (const d of items.filter((i) => i.kind === "consumable")) {
      const e = (heal[d.rarity] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.heal);
      e[2] = Math.max(e[2], d.heal);
      e[3] += d.heal;
    }
    assert.deepEqual(heal, {
      common: [10, 18, 65, 405],
      uncommon: [7, 25, 95, 480],
      rare: [3, 110, 150, 370],
      epic: [1, 160, 160, 160],
    });
    assert.ok(heal.common[1] < heal.uncommon[1]);
    assert.ok(heal.uncommon[1] < heal.rare[1]);
    assert.ok(heal.rare[1] < heal.epic[1]);
  });
});

// ---------------------------------------------------------------------------
// 107. Station input-kind counts
// ---------------------------------------------------------------------------

describe("station input-kind counts", () => {
  it("crafting eats materials; only three stations eat gear or food", () => {
    // §57 pins which kinds each station may consume, §97 the unit
    // totals. Counted by kind: 653 input units are 643 materials,
    // 6 weapons and 4 consumables. Weapons are eaten only at
    // bench, forge and enchanter (the upgrade benches, §51);
    // consumables only at the two alchemy stations (§52). Every
    // other station runs on materials alone.
    const all = [...RECIPES, ...BASE_RECIPES];
    const census: Record<string, Record<string, number>> = {};
    for (const r of all) {
      const c = (census[r.station] ??= {});
      for (const i of r.inputs) {
        const k = PLAY_ITEMS[i.id].kind;
        c[k] = (c[k] ?? 0) + i.n;
      }
    }
    assert.deepEqual(census, {
      blacksmith: { mat: 96 },
      armourer: { mat: 92 },
      alchemist: { consumable: 2, mat: 11 },
      hand: { mat: 5 },
      bench: { mat: 71, weapon: 3 },
      forge: { mat: 23, weapon: 1 },
      enchanter: { mat: 38, weapon: 2 },
      cook: { mat: 24 },
      base_workbench: { mat: 25 },
      base_forge: { mat: 17 },
      base_anvil: { mat: 145 },
      base_alchemy: { mat: 12, consumable: 2 },
      base_rack: { mat: 10 },
      base_furnace: { mat: 39 },
      base_sawmill: { mat: 2 },
      base_jeweller: { mat: 24 },
      base_campfire: { mat: 9 },
    });
    const byKind: Record<string, number> = {};
    for (const c of Object.values(census)) {
      for (const [k, n] of Object.entries(c)) byKind[k] = (byKind[k] ?? 0) + n;
    }
    assert.deepEqual(byKind, { mat: 643, weapon: 6, consumable: 4 });
  });
});

// ---------------------------------------------------------------------------
// 108. Material stack census by tier
// ---------------------------------------------------------------------------

describe("material stack census by tier", () => {
  it("materials stack 99 bar gems, boss mats and the banner", () => {
    // §73 censuses stack sizes overall. Materials: 33 of 40 stack
    // to 99 at every tier; the exceptions are the three gems at 50
    // (§52), the three boss mats at 5, and the ruined banner alone
    // at 10. No tier is stack-free of the 99 default.
    const mats = Object.values(PLAY_ITEMS).filter((d) => d.kind === "mat");
    assert.equal(mats.length, 40);
    const census: Record<number, Record<number, number>> = {};
    for (const d of mats) {
      const c = (census[d.tier] ??= {});
      c[d.stack] = (c[d.stack] ?? 0) + 1;
    }
    assert.deepEqual(census, {
      0: { 99: 12 },
      1: { 99: 1 },
      2: { 99: 3 },
      3: { 50: 1, 99: 4 },
      4: { 5: 1, 99: 4 },
      5: { 5: 1, 50: 1, 99: 6 },
      6: { 10: 1, 50: 1, 99: 2 },
      7: { 5: 1, 99: 1 },
    });
    assert.deepEqual(
      mats.filter((d) => d.stack === 50).map((d) => d.id).sort(),
      ["gem_amethyst", "gem_ruby", "gem_sapphire"],
    );
    assert.deepEqual(
      mats.filter((d) => d.stack === 5).map((d) => d.id).sort(),
      ["mat_boe_fang", "mat_bram_heartwood", "mat_king_marrow"],
    );
    assert.deepEqual(
      mats.filter((d) => d.stack === 10).map((d) => d.id),
      ["mat_ruined_banner"],
    );
  });
});

// ---------------------------------------------------------------------------
// 109. Station output-rarity counts
// ---------------------------------------------------------------------------

describe("station output-rarity counts", () => {
  it("epic work lives at five stations; four make commons only", () => {
    // §101 pins output kinds per station; this pins output rarity.
    // Of 136 recipes, 58 make commons and only one makes a unique
    // (the blacksmith's crownbreaker axe). Epic outputs come from
    // just five stations — blacksmith, armourer, alchemist,
    // enchanter and base_jeweller (the homestead's lone epic
    // bench) — while forge, hand, base_workbench and base_sawmill
    // never rise above common. No recipe makes a legendary.
    const census: Record<string, Record<string, number>> = {};
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      const c = (census[r.station] ??= {});
      const rarity = PLAY_ITEMS[r.out].rarity;
      c[rarity] = (c[rarity] ?? 0) + 1;
    }
    assert.deepEqual(census, {
      blacksmith: { epic: 3, uncommon: 5, common: 4, rare: 4, unique: 1 },
      armourer: { epic: 6, common: 6, uncommon: 6, rare: 5 },
      alchemist: { epic: 1, uncommon: 2, rare: 1 },
      hand: { common: 2 },
      bench: { common: 13, uncommon: 3 },
      forge: { common: 4 },
      enchanter: { rare: 3, epic: 2, uncommon: 1 },
      cook: { common: 6, uncommon: 2 },
      base_workbench: { common: 4 },
      base_forge: { common: 1, uncommon: 1 },
      base_anvil: { uncommon: 10, common: 8, rare: 7 },
      base_alchemy: { common: 1, uncommon: 2, rare: 1 },
      base_rack: { common: 1, uncommon: 1 },
      base_furnace: { common: 5, uncommon: 3, rare: 1 },
      base_sawmill: { common: 1 },
      base_jeweller: { uncommon: 1, rare: 1, epic: 3 },
      base_campfire: { common: 2, uncommon: 2 },
    });
    const totals: Record<string, number> = {};
    for (const c of Object.values(census)) {
      for (const [k, n] of Object.entries(c)) totals[k] = (totals[k] ?? 0) + n;
    }
    assert.deepEqual(totals, {
      epic: 15, common: 58, uncommon: 39, rare: 23, unique: 1,
    });
    assert.deepEqual(
      [...RECIPES, ...BASE_RECIPES]
        .filter((r) => PLAY_ITEMS[r.out].rarity === "unique")
        .map((r) => r.out),
      ["wpn_crownbreaker_axe"],
    );
  });
});

// ---------------------------------------------------------------------------
// 110. Weapon damage census by rarity
// ---------------------------------------------------------------------------

describe("weapon damage census by rarity", () => {
  it("floors, ceilings and averages all climb with rarity", () => {
    // §85 censuses damage by family; by rarity the ladder is clean:
    // floors 4<9<12<16, ceilings 23<35<40<44<52 and averages climb
    // at every step. There are no legendary weapons — the unique
    // tier (9 weapons, Grave Blade's 52 the ceiling) sits above
    // epic, and common is the widest band at 19 weapons.
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon")) {
      const c = (census[d.rarity] ??= [0, Infinity, 0, 0]);
      c[0]++; c[1] = Math.min(c[1], d.damage);
      c[2] = Math.max(c[2], d.damage); c[3] += d.damage;
    }
    assert.deepEqual(census, {
      common: [19, 4, 23, 267],
      uncommon: [12, 9, 35, 290],
      rare: [9, 12, 40, 243],
      epic: [6, 16, 44, 182],
      unique: [9, 16, 52, 294],
    });
    const ladder = ["common", "uncommon", "rare", "epic", "unique"];
    for (let i = 1; i < ladder.length; i++) {
      const prev: [number, number, number, number] = census[ladder[i - 1]];
      const cur: [number, number, number, number] = census[ladder[i]];
      assert.ok(cur[2] > prev[2], `${ladder[i]} ceiling should beat ${ladder[i - 1]}`);
      assert.ok(cur[3] / cur[0] > prev[3] / prev[0], `${ladder[i]} average should beat ${ladder[i - 1]}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 111. Armour defence census by rarity
// ---------------------------------------------------------------------------

describe("armour defence census by rarity", () => {
  it("epic armour leads; rare averages dip below uncommon", () => {
    // §83 censuses defence by slot; by rarity the ladder is less
    // tidy than weapons (§110). Floors climb 0<2<3 then legendary
    // (the 5 bk pieces, §53) sits at 4 below epic's 6, and rare's
    // average (7.0) dips under uncommon's (8.0) because rare holds
    // the light jewellery. Epic leads on every measure, its 26
    // ceiling the gi chest alone (§83).
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour")) {
      const c = (census[d.rarity] ??= [0, Infinity, 0, 0]);
      c[0]++; c[1] = Math.min(c[1], d.defence);
      c[2] = Math.max(c[2], d.defence); c[3] += d.defence;
    }
    assert.deepEqual(census, {
      common: [25, 0, 14, 129],
      uncommon: [14, 2, 15, 112],
      rare: [11, 3, 16, 77],
      legendary: [5, 4, 17, 46],
      epic: [8, 6, 26, 112],
    });
    const avg = (r: string) => census[r][3] / census[r][0];
    assert.ok(avg("rare") < avg("uncommon"));
    assert.ok(avg("epic") > avg("legendary"));
    assert.ok(avg("legendary") > avg("uncommon"));
    assert.deepEqual(
      Object.values(PLAY_ITEMS).filter((d) => d.defence === 26).map((d) => d.id),
      ["arm_gi_chest"],
    );
  });
});

// ---------------------------------------------------------------------------
// 112. Description word census by tier
// ---------------------------------------------------------------------------

describe("description word census by tier", () => {
  it("tier 1 is tersest, tier 2 wordiest, tier 0 widest", () => {
    // §106 censuses description words by rarity; by tier, all 184
    // items carry a description totalling 1,638 words. Tier 0 is
    // the widest band (37 items) but mid-length on average; tier 1
    // averages just 5.3 words (the starter kit), tier 2 the most
    // at 10.6, and the top tiers stay wordy (t7 10.5) rather than
    // thinning out.
    const census: Record<number, [number, number, number, number]> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      const words = DESCRIPTIONS[d.id].trim().split(/\s+/).length;
      const c = (census[d.tier] ??= [0, 0, Infinity, 0]);
      c[0]++; c[1] += words;
      c[2] = Math.min(c[2], words); c[3] = Math.max(c[3], words);
    }
    assert.deepEqual(census, {
      0: [37, 301, 2, 19],
      1: [7, 37, 4, 10],
      2: [10, 106, 3, 19],
      3: [20, 187, 6, 15],
      4: [28, 260, 4, 19],
      5: [41, 344, 3, 19],
      6: [25, 235, 4, 18],
      7: [16, 168, 4, 18],
    });
    const avg = (t: number) => census[t][1] / census[t][0];
    for (let t = 0; t <= 7; t++) {
      if (t !== 1) assert.ok(avg(1) < avg(t), `tier 1 should be terser than tier ${t}`);
      if (t !== 2) assert.ok(avg(2) > avg(t), `tier 2 should be wordier than tier ${t}`);
    }
    assert.equal(
      Object.values(census).reduce((s, c) => s + c[1], 0),
      1638,
    );
  });
});

// ---------------------------------------------------------------------------
// 113. Weapon range census by rarity
// ---------------------------------------------------------------------------

describe("weapon range census by rarity", () => {
  it("epic and unique weapons are all melee; bows skew the rest", () => {
    // §71 censuses range by family and tier. By rarity: epic and
    // unique weapons top out at 2.15/2.45 — no epic or unique bow
    // exists — while common, uncommon and rare each hold bows
    // past 10. Uncommon averages longest (3.98) on its bows;
    // epic shortest (1.98), all close work.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census: Record<string, [number, number, number]> = {};
    for (const d of weapons) {
      const e = (census[d.rarity] ??= [0, Infinity, -Infinity]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.range);
      e[2] = Math.max(e[2], d.range);
    }
    assert.deepEqual(census, {
      common: [19, 1.2, 10.5],
      uncommon: [12, 1.55, 13],
      rare: [9, 1.7, 13.5],
      epic: [6, 1.6, 2.15],
      unique: [9, 1.7, 2.45],
    });
    const avg = (r: string) => {
      const v = weapons.filter((d) => d.rarity === r);
      return v.reduce((a, d) => a + d.range, 0) / v.length;
    };
    assert.ok(avg("uncommon") > avg("rare"));
    assert.ok(avg("rare") > avg("common"));
    assert.ok(avg("common") > avg("unique"));
    assert.ok(avg("unique") > avg("epic"));
    assert.deepEqual(
      weapons.filter((d) => d.range > 10).map((d) => d.rarity).sort(),
      ["common", "rare", "uncommon", "uncommon"],
    );
  });
});

// ---------------------------------------------------------------------------
// 114. Recipe input rarity census
// ---------------------------------------------------------------------------

describe("recipe input rarity census", () => {
  it("crafting runs on common inputs; unique inputs are boss mats", () => {
    // §107 censuses input kinds, §109 output rarities. Inputs by
    // rarity: 389 of 653 units common, 194 uncommon, 67 rare and
    // exactly 3 unique — the three boss mats, each spent once,
    // all in town recipes (§93). No epic or legendary input is
    // ever consumed; homestead inputs run rarer-poor (14 rare
    // units against town's 53).
    const tally = (rs: readonly { inputs: { id: string; n: number }[] }[]) => {
      const c: Record<string, number> = {};
      for (const r of rs) {
        for (const i of r.inputs) {
          const k = PLAY_ITEMS[i.id].rarity;
          c[k] = (c[k] ?? 0) + i.n;
        }
      }
      return c;
    };
    assert.deepEqual(tally([...RECIPES, ...BASE_RECIPES]), {
      common: 389, uncommon: 194, rare: 67, unique: 3,
    });
    assert.deepEqual(tally(RECIPES), { common: 216, uncommon: 96, rare: 53, unique: 3 });
    assert.deepEqual(tally(BASE_RECIPES), { common: 173, uncommon: 98, rare: 14 });
    const uniqueInputs = [...RECIPES, ...BASE_RECIPES]
      .flatMap((r) => r.inputs)
      .filter((i) => PLAY_ITEMS[i.id].rarity === "unique")
      .map((i) => i.id)
      .sort();
    assert.deepEqual(uniqueInputs, ["mat_boe_fang", "mat_bram_heartwood", "mat_king_marrow"]);
  });
});

// ---------------------------------------------------------------------------
// 115. Name character-length census by kind
// ---------------------------------------------------------------------------

describe("name character-length census by kind", () => {
  it("armour names run longest; materials hold both extremes", () => {
    // §94 censuses name lengths overall, §103 word counts by kind.
    // By character and kind: armour averages longest of the
    // multi-item kinds (947 over 63), materials shortest (346
    // over 40) yet hold both the four-letter staples and the
    // 24-character Marrow of the Grave King (§94). No weapon name
    // passes 19 characters.
    const items = Object.values(PLAY_ITEMS);
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of items) {
      const e = (census[d.kind] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.name.length);
      e[2] = Math.max(e[2], d.name.length);
      e[3] += d.name.length;
    }
    assert.deepEqual(census, {
      coin: [1, 6, 6, 6],
      mat: [40, 4, 24, 346],
      weapon: [55, 5, 19, 734],
      armour: [63, 9, 22, 947],
      trinket: [1, 20, 20, 20],
      consumable: [21, 7, 20, 282],
      key: [3, 11, 16, 40],
    });
    const avg = (k: string) => census[k][3] / census[k][0];
    assert.ok(avg("armour") > avg("consumable"));
    assert.ok(avg("consumable") > avg("weapon"));
    assert.ok(avg("weapon") > avg("mat"));
  });
});

// ---------------------------------------------------------------------------
// 116. Station output-tier census
// ---------------------------------------------------------------------------

describe("station output-tier census", () => {
  it("food stations stay tier 0; only town benches reach tier 7", () => {
    // §101 censuses output kinds by station, §109 rarities. By
    // output tier: cook, alchemist, base_alchemy and base_campfire
    // make tier-0 only (food and tonics carry no tier, §98);
    // tier-7 outputs come only from blacksmith, armourer and
    // enchanter — no homestead station reaches past tier 6, and
    // base_anvil spans widest at home (tiers 3-6).
    const all = [...RECIPES, ...BASE_RECIPES];
    const census: Record<string, Record<number, number>> = {};
    for (const r of all) {
      const c = (census[r.station] ??= {});
      const t = PLAY_ITEMS[r.out].tier;
      c[t] = (c[t] ?? 0) + 1;
    }
    assert.deepEqual(census, {
      blacksmith: { 4: 5, 5: 5, 6: 3, 7: 4 },
      armourer: { 4: 6, 5: 11, 7: 6 },
      alchemist: { 0: 4 },
      hand: { 0: 1, 1: 1 },
      bench: { 0: 1, 1: 5, 2: 6, 3: 2, 4: 1, 5: 1 },
      forge: { 3: 2, 4: 2 },
      enchanter: { 5: 3, 6: 2, 7: 1 },
      cook: { 0: 8 },
      base_workbench: { 2: 1, 3: 2, 4: 1 },
      base_forge: { 4: 1, 5: 1 },
      base_anvil: { 3: 7, 4: 1, 5: 10, 6: 7 },
      base_alchemy: { 0: 4 },
      base_rack: { 3: 1, 5: 1 },
      base_furnace: { 0: 2, 2: 1, 3: 3, 4: 1, 5: 2 },
      base_sawmill: { 1: 1 },
      base_jeweller: { 3: 1, 5: 1, 6: 3 },
      base_campfire: { 0: 4 },
    });
    assert.deepEqual(
      Object.entries(census).filter(([, c]) => (c as Record<number, number>)[7]).map(([s]) => s).sort(),
      ["armourer", "blacksmith", "enchanter"],
    );
    assert.deepEqual(
      Object.entries(census)
        .filter(([, c]) => Object.keys(c).length === 1 && (c as Record<number, number>)[0])
        .map(([s]) => s)
        .sort(),
      ["alchemist", "base_alchemy", "base_campfire", "cook"],
    );
  });
});

// ---------------------------------------------------------------------------
// 117. Weapon light-stamina census by rarity
// ---------------------------------------------------------------------------

describe("weapon light-stamina census by rarity", () => {
  it("stamina cost barely tracks rarity; uncommon swings dearest", () => {
    // §80 censuses stamina by family. By rarity the light-swing
    // cost is nearly flat — averages 9.0 to 10.25 with uncommon
    // dearest and common cheapest — unlike damage (§110), whose
    // floors and ceilings climb every step. Rarity buys damage,
    // not heavier swings.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of weapons) {
      const e = (census[d.rarity] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.stamLight);
      e[2] = Math.max(e[2], d.stamLight);
      e[3] += d.stamLight;
    }
    assert.deepEqual(census, {
      common: [19, 6, 12, 171],
      uncommon: [12, 6, 15, 123],
      rare: [9, 8, 15, 91],
      epic: [6, 7, 12, 55],
      unique: [9, 6, 12, 88],
    });
    const avg = (r: string) => census[r][3] / census[r][0];
    assert.ok(avg("uncommon") > avg("rare"));
    assert.ok(avg("rare") > avg("unique"));
    assert.ok(avg("unique") > avg("epic"));
    assert.ok(avg("epic") > avg("common"));
    assert.ok(avg("uncommon") - avg("common") < 1.5);
  });
});

// ---------------------------------------------------------------------------
// 118. Armour value census by tier
// ---------------------------------------------------------------------------

describe("armour value census by tier", () => {
  it("tier 7 holds the dearest armour; tier 5 the most pieces", () => {
    // §99 censuses armour value by slot, §105 by rarity. By tier:
    // six tier-7 pieces total 3,960, ahead of nineteen tier-5
    // pieces at 3,389; tier 6 dips to 2,080 because the five
    // soulbound black knight pieces price at zero (§105). Tier-7
    // floor (450) clears every tier-5 ceiling (374).
    const armour = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
    const census: Record<number, [number, number, number, number]> = {};
    for (const d of armour) {
      const e = (census[d.tier] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.value);
      e[2] = Math.max(e[2], d.value);
      e[3] += d.value;
    }
    assert.deepEqual(census, {
      0: [2, 2, 10, 12],
      1: [5, 8, 24, 70],
      2: [3, 8, 24, 50],
      3: [8, 13, 60, 209],
      4: [8, 24, 143, 589],
      5: [19, 29, 374, 3389],
      6: [12, 0, 476, 2080],
      7: [6, 450, 1000, 3960],
    });
    assert.ok(census[7][3] > census[5][3]);
    assert.ok(census[5][3] > census[6][3]);
    assert.ok(census[7][1] > census[5][2]);
  });
});

// ---------------------------------------------------------------------------
// 119. Recipe input-tier census
// ---------------------------------------------------------------------------

describe("recipe input-tier census", () => {
  it("tier-0 staples dominate inputs; tier 7 is town-only", () => {
    // §114 censuses input rarity, §93 the most-consumed inputs.
    // By input tier: 243 of 653 units are tier 0 (16 distinct
    // staples), tier 5 is next at 126, and the curve dips hard at
    // tiers 1-2 (15 and 13 units — one distinct tier-1 input).
    // Town recipes never consume tier 1 and are the only users of
    // tier 7 (35 units, 2 distinct inputs); homestead recipes top
    // out at tier 6.
    const census = (recipes: readonly { inputs: readonly { id: string; n: number }[] }[]) => {
      const c: Record<number, number> = {};
      for (const r of recipes)
        for (const inp of r.inputs) {
          const t = PLAY_ITEMS[inp.id].tier;
          c[t] = (c[t] ?? 0) + inp.n;
        }
      return c;
    };
    assert.deepEqual(census(RECIPES), { 0: 156, 2: 12, 3: 17, 4: 55, 5: 68, 6: 25, 7: 35 });
    assert.deepEqual(census(BASE_RECIPES), { 0: 87, 1: 15, 2: 1, 3: 63, 4: 50, 5: 58, 6: 11 });
    const distinct: Record<number, Set<string>> = {};
    for (const r of [...RECIPES, ...BASE_RECIPES])
      for (const inp of r.inputs) (distinct[PLAY_ITEMS[inp.id].tier] ??= new Set()).add(inp.id);
    assert.deepEqual(
      Object.fromEntries(Object.entries(distinct).map(([t, s]) => [t, s.size])),
      { 0: 16, 1: 1, 2: 4, 3: 5, 4: 6, 5: 10, 6: 3, 7: 2 },
    );
    const all = census([...RECIPES, ...BASE_RECIPES]);
    assert.equal(Object.values(all).reduce((a, b) => a + b, 0), 653);
    assert.ok(all[0] > all[5] + all[4]);
    assert.ok(all[1] + all[2] < all[6]);
  });
});

// ---------------------------------------------------------------------------
// 120. Description character census by rarity
// ---------------------------------------------------------------------------

describe("description character census by rarity", () => {
  it("unique items carry the longest prose; legendary the tersest", () => {
    // §95 censuses description characters by kind, §106 words by
    // rarity. In characters: unique averages 73.4 (floor 45, the
    // highest of any rarity), rare 53.3, epic 51.8, uncommon
    // 48.6, common 45.3 — and legendary collapses to 24.8, the
    // five templated black knight lines (§58/§106).
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      const len = (DESCRIPTIONS[d.id] ?? "").length;
      const e = (census[d.rarity] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], len);
      e[2] = Math.max(e[2], len);
      e[3] += len;
    }
    assert.deepEqual(census, {
      common: [74, 11, 96, 3352],
      uncommon: [46, 18, 84, 2236],
      rare: [29, 20, 100, 1546],
      epic: [15, 26, 86, 777],
      legendary: [5, 24, 26, 124],
      unique: [15, 45, 104, 1101],
    });
    const avg = (r: string) => census[r][3] / census[r][0];
    assert.ok(avg("unique") > avg("rare"));
    assert.ok(avg("rare") > avg("epic"));
    assert.ok(avg("epic") > avg("uncommon"));
    assert.ok(avg("uncommon") > avg("common"));
    assert.ok(avg("common") > avg("legendary") * 1.8);
    assert.ok(census.unique[1] > census.epic[1]);
  });
});

// ---------------------------------------------------------------------------
// 121. Weapon heavy-stamina census by rarity
// ---------------------------------------------------------------------------

describe("weapon heavy-stamina census by rarity", () => {
  it("heavy cost is as flat as light; ratio stays near double", () => {
    // §117 censuses light stamina by rarity. Heavy is the same
    // story: averages 18.1 (common) to 20.3 (rare), uncommon and
    // rare dearest, epic barely above common. Per weapon the
    // heavy/light ratio sits in a narrow band — tongspear lowest
    // at 1.79x, fists highest at 2.33x, everything else between
    // 1.8x and 2.23x.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census: Record<string, [number, number, number, number]> = {};
    for (const d of weapons) {
      const e = (census[d.rarity] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.stamHeavy);
      e[2] = Math.max(e[2], d.stamHeavy);
      e[3] += d.stamHeavy;
    }
    assert.deepEqual(census, {
      common: [19, 14, 24, 344],
      uncommon: [12, 12, 30, 242],
      rare: [9, 16, 30, 183],
      epic: [6, 14, 24, 110],
      unique: [9, 13, 24, 180],
    });
    const avg = (r: string) => census[r][3] / census[r][0];
    assert.ok(avg("rare") > avg("uncommon"));
    assert.ok(avg("uncommon") > avg("unique"));
    assert.ok(avg("unique") > avg("epic"));
    assert.ok(avg("epic") > avg("common"));
    assert.ok(avg("rare") - avg("common") < 2.5);
    const ratios = weapons
      .map((d) => [d.id, d.stamHeavy / d.stamLight] as [string, number])
      .sort((a, b) => a[1] - b[1]);
    assert.equal(ratios[0][0], "wpn_home_tongspear");
    assert.equal(ratios[ratios.length - 1][0], "wpn_fists");
    for (const [, r] of ratios) assert.ok(r > 1.75 && r < 2.35);
  });
});

// ---------------------------------------------------------------------------
// 122. Armour defence census by tier
// ---------------------------------------------------------------------------

describe("armour defence census by tier", () => {
  it("average defence climbs every tier; tier 5 holds the most total", () => {
    // §83 censuses defence by slot, §111 by rarity, §118 value by
    // tier. Defence by tier: averages climb every step from
    // tier 3 (4.8) to tier 7 (16.2); below that they wobble —
    // tier 2's three pieces average 5.3, above tier 3, and tier
    // 0 (3.0) sits above tier 1 (2.4). Tier 5's nineteen pieces
    // hold the largest total (143 of 476). Tier-7 floor (10)
    // clears the tier-3 ceiling (9); the 26-defence chest (§83)
    // is tier 7's ceiling.
    const armour = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
    const census: Record<number, [number, number, number, number]> = {};
    for (const d of armour) {
      const e = (census[d.tier] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.defence);
      e[2] = Math.max(e[2], d.defence);
      e[3] += d.defence;
    }
    assert.deepEqual(census, {
      0: [2, 0, 6, 6],
      1: [5, 1, 5, 12],
      2: [3, 2, 8, 16],
      3: [8, 2, 9, 38],
      4: [8, 2, 14, 59],
      5: [19, 3, 15, 143],
      6: [12, 4, 17, 105],
      7: [6, 10, 26, 97],
    });
    const avg = (t: number) => census[t][3] / census[t][0];
    for (let t = 4; t <= 7; t++) assert.ok(avg(t) > avg(t - 1), `tier ${t} avg defence`);
    assert.ok(avg(2) > avg(3));
    assert.ok(avg(0) > avg(1));
    assert.equal(Object.values(census).reduce((a, e) => a + e[3], 0), 476);
    assert.ok(census[5][3] > census[6][3]);
    assert.ok(census[7][1] > census[3][2]);
  });
});

// ---------------------------------------------------------------------------
// 123. Weapon value census by tier
// ---------------------------------------------------------------------------

describe("weapon value census by tier", () => {
  it("ceilings climb every tier; soulbound zeros start at tier 4", () => {
    // §96 censuses weapon value by family, §105 by rarity, §118
    // armour value by tier. By tier: the dearest weapon climbs
    // every step (6 at tier 1 to 1600 at tier 7, the grave
    // staff), totals climb too, and tier 7 alone holds over a
    // third of all weapon value. Zero-value (soulbound) weapons
    // appear from tier 4 up — twelve of them, fists aside — so
    // every tier 4+ floor is 0 while tiers 1-3 floors climb.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census: Record<number, [number, number, number, number]> = {};
    for (const d of weapons) {
      const e = (census[d.tier] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.value);
      e[2] = Math.max(e[2], d.value);
      e[3] += d.value;
    }
    assert.deepEqual(census, {
      0: [1, 0, 0, 0],
      1: [1, 6, 6, 6],
      2: [4, 8, 40, 84],
      3: [7, 22, 120, 349],
      4: [13, 0, 160, 789],
      5: [13, 0, 480, 2738],
      6: [9, 0, 900, 4160],
      7: [7, 0, 1600, 4700],
    });
    for (let t = 2; t <= 7; t++) {
      assert.ok(census[t][2] > census[t - 1][2], `tier ${t} ceiling`);
      assert.ok(census[t][3] > census[t - 1][3], `tier ${t} total`);
    }
    const total = Object.values(census).reduce((a, e) => a + e[3], 0);
    assert.equal(total, 12826);
    assert.ok(census[7][3] * 3 > total);
    assert.equal(weapons.filter((d) => d.value === 0).length, 12);
    for (let t = 4; t <= 7; t++) assert.equal(census[t][1], 0);
    assert.ok(census[3][1] > census[2][1] && census[2][1] > census[1][1]);
  });
});

// ---------------------------------------------------------------------------
// 124. Recipe output-value census by output tier
// ---------------------------------------------------------------------------

describe("recipe output-value census by output tier", () => {
  it("tier 7 crafts mint the most; tier 5 has the most recipes", () => {
    // §88 censuses output value by station, §116 output tier by
    // station. By output tier across all 136 recipes: tier 7's
    // eleven crafts mint 8,660 — more than tiers 0-4 combined —
    // tier 5 has the most recipes (35) and the second-largest
    // total, and tier 6 nearly matches it from fifteen. Floors
    // are 0 only at tiers 4, 6 and 7 (the soulbound axes, §88);
    // tier 5's floor (26) is the highest of any tier.
    const all = [...RECIPES, ...BASE_RECIPES];
    const census: Record<number, [number, number, number, number]> = {};
    for (const r of all) {
      const out = PLAY_ITEMS[r.out];
      const v = out.value * (r.n ?? 1);
      const e = (census[out.tier] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], v);
      e[2] = Math.max(e[2], v);
      e[3] += v;
    }
    assert.deepEqual(census, {
      0: [24, 6, 160, 882],
      1: [7, 6, 24, 82],
      2: [8, 8, 40, 142],
      3: [18, 5, 120, 595],
      4: [18, 0, 160, 1418],
      5: [35, 26, 480, 6279],
      6: [15, 0, 900, 6240],
      7: [11, 0, 1600, 8660],
    });
    assert.equal(all.length, 136);
    assert.ok(census[7][3] > census[0][3] + census[1][3] + census[2][3] + census[3][3] + census[4][3]);
    assert.ok(census[5][0] > census[0][0]);
    assert.ok(census[5][3] > census[6][3] && census[6][3] > census[4][3] * 4);
    for (const t of [4, 6, 7]) assert.equal(census[t][1], 0);
    for (const t of [0, 1, 2, 3, 5]) assert.ok(census[t][1] > 0);
    assert.ok(census[5][1] > census[3][1] && census[5][1] > census[0][1]);
  });
});

// ---------------------------------------------------------------------------
// 125. Weapon damage census by tier
// ---------------------------------------------------------------------------

describe("weapon damage census by tier", () => {
  it("ceilings and floors climb from tier 2; totals peak at tier 5", () => {
    // §123 censuses weapon value by tier with the same counts.
    // Damage: ceilings climb every tier from tier 2 (12 to 52),
    // floors climb too (6 to 20), yet totals peak at tier 5
    // (327 across 13 weapons) and fall after, because higher
    // tiers hold fewer weapons. Tier 1's lone weapon (10)
    // out-damages tier 2's floor; fists (tier 0) deal 4.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const census: Record<number, [number, number, number, number]> = {};
    for (const d of weapons) {
      const e = (census[d.tier] ??= [0, Infinity, -Infinity, 0]);
      e[0] += 1;
      e[1] = Math.min(e[1], d.damage);
      e[2] = Math.max(e[2], d.damage);
      e[3] += d.damage;
    }
    assert.deepEqual(census, {
      0: [1, 4, 4, 4],
      1: [1, 10, 10, 10],
      2: [4, 6, 12, 35],
      3: [7, 9, 18, 93],
      4: [13, 12, 34, 288],
      5: [13, 12, 35, 327],
      6: [9, 16, 40, 264],
      7: [7, 20, 52, 255],
    });
    for (let t = 3; t <= 7; t++) assert.ok(census[t][2] > census[t - 1][2], `tier ${t} ceiling`);
    for (let t = 3; t <= 7; t++) assert.ok(census[t][1] >= census[t - 1][1], `tier ${t} floor`);
    assert.ok(census[7][1] > census[3][2]);
    assert.ok(census[5][3] > census[4][3] && census[5][3] > census[6][3] && census[6][3] > census[7][3]);
    assert.ok(census[1][1] > census[2][1]);
    assert.equal(Object.values(census).reduce((a, e) => a + e[3], 0), 1276);
  });
});

// ---------------------------------------------------------------------------
// 126. Small-kind census (trinket / key / coin)
// ---------------------------------------------------------------------------

describe("small-kind census", () => {
  it("five items total; only the crown coin is tradeable or stacks", () => {
    // Kinds census: 55 weapons, 63 armour, 40 mats, 21
    // consumables — and just five of everything else. The lone
    // trinket and all three keys are soulbound, value 0, stack
    // 1, statless; the crown coin is the opposite (common,
    // tier 0, value 1, stacks to 99999, not soulbound). Keys
    // are all unique rarity, two at tier 4 and the crown shard
    // at tier 7; the hound bell is rare tier 5.
    const all = Object.values(PLAY_ITEMS);
    const byKind: Record<string, number> = {};
    for (const d of all) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
    assert.deepEqual(byKind, { coin: 1, mat: 40, weapon: 55, armour: 63, trinket: 1, consumable: 21, key: 3 });
    assert.equal(all.length, 184);
    const small = all.filter((d) => ["trinket", "key", "coin"].includes(d.kind));
    assert.equal(small.length, 5);
    for (const d of small) {
      assert.equal(d.damage + d.defence + d.heal, 0, d.id);
      assert.equal(d.family, "", d.id);
      assert.equal(d.moveset, "", d.id);
    }
    const bound = small.filter((d) => d.soulbound);
    assert.deepEqual(bound.map((d) => d.id).sort(), ["key_cookie_core", "key_crown_shard", "key_red_collar", "trk_hound_bell"]);
    for (const d of bound) {
      assert.equal(d.value, 0, d.id);
      assert.equal(d.stack, 1, d.id);
    }
    const keys = all.filter((d) => d.kind === "key");
    assert.ok(keys.every((d) => d.rarity === "unique" && d.slot === "none"));
    assert.deepEqual(keys.map((d) => d.tier).sort(), [4, 4, 7]);
    const bell = PLAY_ITEMS["trk_hound_bell"];
    assert.equal(bell.rarity, "rare");
    assert.equal(bell.tier, 5);
    assert.equal(bell.slot, "trinket");
    const coin = PLAY_ITEMS["coin_crown"];
    assert.equal(coin.soulbound, false);
    assert.equal(coin.value, 1);
    assert.equal(coin.stack, 99999);
    assert.equal(coin.tier, 0);
    assert.equal(coin.rarity, "common");
  });
});

// ---------------------------------------------------------------------------
// 127. Consumable census: homestead vs field
// ---------------------------------------------------------------------------

describe("consumable homestead vs field census", () => {
  it("eight homestead consumables heal more per crown than thirteen field ones", () => {
    // §17 pins heal/value bands across all 21 consumables.
    // Split by the cons_home_ prefix: 8 homestead vs 13 field.
    // Homestead heals 18-150 (595 total) for 238 crowns of
    // value — exactly 2.5 heal per crown in aggregate — while
    // field consumables heal 25-160 (820) for 448, about 1.83
    // per crown. The only epic consumable is field; homestead
    // caps at rare but holds two of the three rares.
    const cons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable");
    const home = cons.filter((d) => d.id.startsWith("cons_home_"));
    const field = cons.filter((d) => !d.id.startsWith("cons_home_"));
    const sum = (a: typeof cons, f: (d: (typeof cons)[number]) => number) => a.reduce((s, d) => s + f(d), 0);
    assert.equal(home.length, 8);
    assert.equal(field.length, 13);
    assert.equal(Math.min(...home.map((d) => d.heal)), 18);
    assert.equal(Math.max(...home.map((d) => d.heal)), 150);
    assert.equal(sum(home, (d) => d.heal), 595);
    assert.equal(sum(home, (d) => d.value), 238);
    assert.equal(sum(home, (d) => d.heal) / sum(home, (d) => d.value), 2.5);
    assert.equal(Math.min(...field.map((d) => d.heal)), 25);
    assert.equal(Math.max(...field.map((d) => d.heal)), 160);
    assert.equal(sum(field, (d) => d.heal), 820);
    assert.equal(sum(field, (d) => d.value), 448);
    assert.ok(sum(field, (d) => d.heal) / sum(field, (d) => d.value) < 2);
    const rar = (a: typeof cons) => {
      const c: Record<string, number> = {};
      for (const d of a) c[d.rarity] = (c[d.rarity] ?? 0) + 1;
      return c;
    };
    assert.deepEqual(rar(home), { common: 3, uncommon: 3, rare: 2 });
    assert.deepEqual(rar(field), { common: 7, uncommon: 4, rare: 1, epic: 1 });
    assert.ok(home.every((d) => d.tier === 0) && field.every((d) => d.tier === 0));
  });
});

// ---------------------------------------------------------------------------
// 128. Consumable recipe-station census
// ---------------------------------------------------------------------------

describe("consumable recipe-station census", () => {
  it("23 recipes cover 21 consumables; roast and stew have homestead twins", () => {
    // Every consumable is craftable (§14). By station: town
    // cook 8, alchemist 4, hand 1 (the bandage); homestead
    // base_alchemy 4, base_campfire 4, base_furnace 2. That is
    // 23 recipes for 21 consumables — cons_roast and cons_stew
    // are the two with both a town and a homestead recipe, and
    // every cons_home_ output is made only at a base station.
    const all = [...RECIPES, ...BASE_RECIPES];
    const cr = all.filter((r) => PLAY_ITEMS[r.out].kind === "consumable");
    assert.equal(cr.length, 23);
    const byStation: Record<string, number> = {};
    for (const r of cr) byStation[r.station] = (byStation[r.station] ?? 0) + 1;
    assert.deepEqual(byStation, { alchemist: 4, hand: 1, cook: 8, base_alchemy: 4, base_furnace: 2, base_campfire: 4 });
    const outs = cr.map((r) => r.out);
    assert.equal(new Set(outs).size, 21);
    const dup = [...new Set(outs.filter((o, i) => outs.indexOf(o) !== i))].sort();
    assert.deepEqual(dup, ["cons_roast", "cons_stew"]);
    for (const r of cr) {
      if (r.out.startsWith("cons_home_")) assert.ok(r.station.startsWith("base_"), r.out);
    }
    assert.equal(cr.find((r) => r.station === "hand")?.out, "cons_bandage");
    const town = cr.filter((r) => !r.station.startsWith("base_"));
    const base = cr.filter((r) => r.station.startsWith("base_"));
    assert.equal(town.length, 13);
    assert.equal(base.length, 10);
  });
});

// ---------------------------------------------------------------------------
// 129. Armour slot-by-tier census
// ---------------------------------------------------------------------------

describe("armour slot-by-tier census", () => {
  it("tier 5 holds 19 of 63 pieces; tier 2 is hands and shields only", () => {
    // Exact matrix behind §33's coverage claims. Per tier the
    // armour counts run 2/5/3/8/8/19/12/6 (tiers 0-7): tier 5
    // alone is nearly a third of all armour and the only tier
    // with every slot present (feet 4, head/chest/hands/legs 3
    // each, off 2, trinket 1). Tier 2 is the thinnest geared
    // tier — hunter hands plus two shields, no body set — and
    // tier 0 is just cloth chest and the stump shield. Chest is
    // the deepest slot (11), trinket the shallowest (3, tiers
    // 3/5/6 only), and no slot exists at every tier.
    const arm = Object.values(PLAY_ITEMS).filter((d) => d.kind === "armour");
    assert.equal(arm.length, 63);
    const perTier: Record<number, number> = {};
    for (const d of arm) perTier[d.tier] = (perTier[d.tier] ?? 0) + 1;
    assert.deepEqual(perTier, { 0: 2, 1: 5, 2: 3, 3: 8, 4: 8, 5: 19, 6: 12, 7: 6 });
    const matrix: Record<string, Record<number, number>> = {};
    for (const d of arm) {
      matrix[d.slot] ??= {};
      matrix[d.slot][d.tier] = (matrix[d.slot][d.tier] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      off: { 0: 1, 2: 2, 3: 1, 4: 2, 5: 2, 7: 1 },
      chest: { 0: 1, 1: 1, 3: 2, 4: 1, 5: 3, 6: 2, 7: 1 },
      head: { 1: 1, 3: 1, 4: 1, 5: 3, 6: 3, 7: 1 },
      hands: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 3, 6: 2, 7: 1 },
      legs: { 1: 1, 3: 1, 4: 2, 5: 3, 6: 2, 7: 1 },
      feet: { 1: 1, 3: 1, 4: 1, 5: 4, 6: 2, 7: 1 },
      trinket: { 3: 1, 5: 1, 6: 1 },
    });
    assert.deepEqual(
      arm.filter((d) => d.tier === 2).map((d) => d.id).sort(),
      ["arm_home_buckler", "arm_hunter_hands", "arm_oak_shield"],
    );
    assert.deepEqual(
      arm.filter((d) => d.tier === 0).map((d) => d.id).sort(),
      ["arm_cloth", "arm_stump_shield"],
    );
    for (const tiers of Object.values(matrix)) assert.ok(Object.keys(tiers).length < 8);
  });
});

// ---------------------------------------------------------------------------
// 130. Tier-by-rarity census
// ---------------------------------------------------------------------------

describe("tier-by-rarity census", () => {
  it("tiers 1-2 are common-only; legendary exists only at tier 6", () => {
    // Exact matrix behind §31's rarity bands, all 184 items.
    // Tier 0 is the odd one out (37 items, every rarity bar
    // legendary/unique, because consumables and staples live
    // there — its lone epic is cons_last_rites). Tiers 1 and 2
    // are purely common; uncommon joins at tier 3, unique and
    // rare at tier 4 (sole rare: wpn_heartwood_axe). From tier
    // 5 common nearly vanishes (sole: mat_tallow), tier 6 is
    // the only legendary tier (the 5 bk pieces) with one
    // uncommon (mat_grave_dust), and tier 7 is epic/unique bar
    // one rare mat (mat_grave_iron).
    const items = Object.values(PLAY_ITEMS);
    assert.equal(items.length, 184);
    const matrix: Record<number, Record<string, number>> = {};
    for (const d of items) {
      matrix[d.tier] ??= {};
      matrix[d.tier][d.rarity] = (matrix[d.tier][d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { common: 23, uncommon: 10, rare: 3, epic: 1 },
      1: { common: 7 },
      2: { common: 10 },
      3: { common: 17, uncommon: 3 },
      4: { common: 16, uncommon: 4, rare: 1, unique: 7 },
      5: { common: 1, uncommon: 28, rare: 10, unique: 2 },
      6: { uncommon: 1, rare: 14, epic: 4, legendary: 5, unique: 1 },
      7: { rare: 1, epic: 10, unique: 5 },
    });
    const sole = (tier: number, rarity: string) =>
      items.filter((d) => d.tier === tier && d.rarity === rarity).map((d) => d.id);
    assert.deepEqual(sole(0, "epic"), ["cons_last_rites"]);
    assert.deepEqual(sole(4, "rare"), ["wpn_heartwood_axe"]);
    assert.deepEqual(sole(5, "common"), ["mat_tallow"]);
    assert.deepEqual(sole(6, "uncommon"), ["mat_grave_dust"]);
    assert.deepEqual(sole(7, "rare"), ["mat_grave_iron"]);
  });
});

// ---------------------------------------------------------------------------
// 131. Kind-by-rarity census
// ---------------------------------------------------------------------------

describe("kind-by-rarity census", () => {
  it("no legendary weapons, no unique armour, no epic materials", () => {
    // The other axis of §130's matrix. Weapons span common to
    // unique but never legendary (19/12/9/6/9); armour is the
    // mirror — legendary 5 (bk set) but never unique
    // (25/14/11/8/5). Materials stop at rare bar the 3 unique
    // boss drops; consumables reach epic exactly once
    // (cons_last_rites); keys are unique-only, the trinket
    // rare-only and the crown coin common-only. Unique is the
    // most concentrated rarity: 9 weapons + 3 keys + 3 mats.
    const items = Object.values(PLAY_ITEMS);
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of items) {
      matrix[d.kind] ??= {};
      matrix[d.kind][d.rarity] = (matrix[d.kind][d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      coin: { common: 1 },
      mat: { common: 19, uncommon: 13, rare: 5, unique: 3 },
      weapon: { common: 19, uncommon: 12, rare: 9, epic: 6, unique: 9 },
      armour: { common: 25, uncommon: 14, rare: 11, epic: 8, legendary: 5 },
      trinket: { rare: 1 },
      consumable: { common: 10, uncommon: 7, rare: 3, epic: 1 },
      key: { unique: 3 },
    });
    const byRarity: Record<string, number> = {};
    for (const d of items) byRarity[d.rarity] = (byRarity[d.rarity] ?? 0) + 1;
    assert.deepEqual(byRarity, { common: 74, uncommon: 46, rare: 29, epic: 15, legendary: 5, unique: 15 });
    assert.equal(items.filter((d) => d.rarity === "epic" && d.kind === "consumable")[0].id, "cons_last_rites");
  });
});

// ---------------------------------------------------------------------------
// 132. Recipe level census by output kind
// ---------------------------------------------------------------------------

describe("recipe level census by output kind", () => {
  it("weapons gate deepest (15); materials never gate past 9", () => {
    // §77 censused gates overall (99 gated / 37 ungated) and
    // §102 by station; by output kind: weapon recipes 46
    // (38 gated, ceiling 15 — recipe_grave_staff alone),
    // armour 57 (45 gated, ceiling 14 — the six gi pieces),
    // consumable 23 (11 gated, ceiling 14 — recipe_last_rites
    // alone, so over half of cooking is open from the start),
    // mat 10 (5 gated, ceiling 9 — recipe_home_gold_bar).
    // Eleven recipes sit at level 14: four weapons (three
    // graveiron plus crownbreaker), six gi armour pieces and
    // last rites.
    const all = [...RECIPES, ...BASE_RECIPES];
    assert.equal(all.length, 136);
    const expect: Record<string, { n: number; gated: number; max: number }> = {
      weapon: { n: 46, gated: 38, max: 15 },
      armour: { n: 57, gated: 45, max: 14 },
      consumable: { n: 23, gated: 11, max: 14 },
      mat: { n: 10, gated: 5, max: 9 },
    };
    for (const [kind, e] of Object.entries(expect)) {
      const rs = all.filter((r) => PLAY_ITEMS[r.out].kind === kind);
      assert.equal(rs.length, e.n, kind);
      assert.equal(rs.filter((r) => r.level).length, e.gated, kind);
      assert.equal(Math.max(...rs.map((r) => r.level ?? 0)), e.max, kind);
    }
    const atMax = (kind: string, lvl: number) =>
      all.filter((r) => PLAY_ITEMS[r.out].kind === kind && (r.level ?? 0) === lvl).map((r) => r.id).sort();
    assert.deepEqual(atMax("weapon", 15), ["recipe_grave_staff"]);
    assert.deepEqual(atMax("armour", 14), [
      "recipe_gi_chest", "recipe_gi_feet", "recipe_gi_hands",
      "recipe_gi_head", "recipe_gi_legs", "recipe_gi_shield",
    ]);
    assert.deepEqual(atMax("consumable", 14), ["recipe_last_rites"]);
    assert.deepEqual(atMax("mat", 9), ["recipe_home_gold_bar"]);
    assert.equal(all.filter((r) => (r.level ?? 0) === 14).length, 11);
    assert.equal(all.filter((r) => r.level).length, 99);
  });
});

// ---------------------------------------------------------------------------
// 133. Weapon family-by-tier matrix
// ---------------------------------------------------------------------------

describe("weapon family-by-tier matrix", () => {
  it("no family spans every tier; spear is the narrowest band", () => {
    // §33 checks family tier coverage loosely. The exact matrix:
    // sword is widest (tiers 3-7, 12 pieces), spear exists only at
    // tiers 4-5, mace and bow cap at tier 6, dagger is three
    // isolated pieces at tiers 1, 5 and 7. Tier 7 holds dagger,
    // pick, sword, axe, greatsword and staff — no mace, spear
    // or bow reaches the top.
    const weapons = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon");
    const matrix: Record<string, Record<number, number>> = {};
    for (const d of weapons) {
      const row = (matrix[d.family] ??= {});
      row[d.tier] = (row[d.tier] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      fists: { 0: 1 },
      dagger: { 1: 1, 5: 1, 7: 1 },
      pick: { 2: 1, 3: 2, 4: 2, 5: 1, 6: 2, 7: 1 },
      sword: { 3: 2, 4: 3, 5: 4, 6: 2, 7: 1 },
      axe: { 2: 1, 4: 2, 5: 1, 7: 2 },
      mace: { 3: 1, 4: 3, 6: 1 },
      spear: { 4: 2, 5: 3 },
      greatsword: { 5: 1, 6: 2, 7: 1 },
      staff: { 2: 1, 3: 1, 5: 1, 6: 1, 7: 1 },
      bow: { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
    });
    const tiersOf = (f: string) =>
      Object.keys((matrix as Record<string, Record<number, number>>)[f]).map(Number);
    assert.equal(Math.max(...tiersOf("mace")), 6);
    assert.equal(Math.max(...tiersOf("bow")), 6);
    assert.deepEqual(tiersOf("spear"), [4, 5]);
  });
});

// ---------------------------------------------------------------------------
// 134. Recipe gated share by station
// ---------------------------------------------------------------------------

describe("recipe gated share by station", () => {
  it("armourer, forge, enchanter and jeweller gate every recipe", () => {
    // §102 censuses recipe levels by station. The gated share:
    // four stations gate 100% of their recipes, hand and sawmill
    // gate none, and the cook is the most open town station at
    // 2 of 8. Overall 99 of 136 recipes carry a level gate.
    const all = [...RECIPES, ...BASE_RECIPES];
    const share: Record<string, [number, number]> = {};
    for (const r of all) {
      const e = (share[r.station] ??= [0, 0]);
      e[0] += 1;
      if ((r.level ?? 1) > 1) e[1] += 1;
    }
    assert.deepEqual(share, {
      blacksmith: [17, 16],
      armourer: [23, 23],
      alchemist: [4, 3],
      hand: [2, 0],
      bench: [16, 11],
      forge: [4, 4],
      enchanter: [6, 6],
      cook: [8, 2],
      base_workbench: [4, 1],
      base_forge: [2, 1],
      base_anvil: [25, 17],
      base_alchemy: [4, 3],
      base_rack: [2, 1],
      base_furnace: [9, 4],
      base_sawmill: [1, 0],
      base_jeweller: [5, 5],
      base_campfire: [4, 2],
    });
    const total = Object.values(share).reduce((s, e) => s + e[0], 0);
    const gated = Object.values(share).reduce((s, e) => s + e[1], 0);
    assert.equal(total, 136);
    assert.equal(gated, 99);
  });
});

// ---------------------------------------------------------------------------
// 135. Description character census by tier
// ---------------------------------------------------------------------------

describe("description character census by tier", () => {
  it("tier 2 descriptions run longest; tier 0 tersest", () => {
    // §112 censuses description words by tier, §120 characters by
    // rarity. By tier in characters: tier 2 averages longest
    // (57.9), tier 1 tersest (31.0); tier 0 holds both the
    // shortest (11) and a 100-character lore piece. Averages do
    // not climb with tier — tier 5 (47.0) is terser than tier 3.
    const items = Object.values(PLAY_ITEMS);
    const census: Record<number, [number, number, number, number]> = {};
    for (const d of items) {
      const e = (census[d.tier] ??= [0, Infinity, -Infinity, 0]);
      const v = DESCRIPTIONS[d.id].length;
      e[0] += 1;
      e[1] = Math.min(e[1], v);
      e[2] = Math.max(e[2], v);
      e[3] += v;
    }
    assert.deepEqual(census, {
      0: [37, 11, 100, 1701],
      1: [7, 24, 61, 217],
      2: [10, 20, 96, 579],
      3: [20, 33, 77, 1077],
      4: [28, 23, 104, 1435],
      5: [41, 18, 92, 1926],
      6: [25, 24, 86, 1313],
      7: [16, 26, 94, 888],
    });
    const avg = (t: number) => census[t][3] / census[t][0];
    assert.ok(avg(2) > avg(7));
    assert.ok(avg(7) > avg(3));
    assert.ok(avg(5) < avg(3));
    assert.ok(avg(1) < avg(0));
  });
});

// ---------------------------------------------------------------------------
// 136. Material tier-by-rarity matrix
// ---------------------------------------------------------------------------

describe("material tier-by-rarity matrix", () => {
  it("rare materials start at tier 5; unique mats sit at 4, 5 and 7", () => {
    // §131 matrices kind by rarity. Materials alone: tiers 1-2
    // are common-only, the first uncommon appears at tier 0
    // (herbs and gems), rare starts at tier 5, and the three
    // unique boss mats sit at tiers 4, 5 and 7 with no tier-6
    // unique. Tier 0 is the biggest material tier at 12.
    const mats = Object.values(PLAY_ITEMS).filter((d) => d.kind === "mat");
    const matrix: Record<number, Record<string, number>> = {};
    for (const d of mats) {
      const row = (matrix[d.tier] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { common: 9, uncommon: 3 },
      1: { common: 1 },
      2: { common: 3 },
      3: { common: 4, uncommon: 1 },
      4: { common: 1, unique: 1, uncommon: 3 },
      5: { uncommon: 5, unique: 1, common: 1, rare: 1 },
      6: { rare: 3, uncommon: 1 },
      7: { unique: 1, rare: 1 },
    });
    const rows = matrix as Record<number, Record<string, number>>;
    for (const t of [0, 1, 2, 3, 4]) assert.equal(rows[t].rare, undefined);
    assert.equal(rows[6].unique, undefined);
    assert.equal(mats.length, 40);
  });
});

// ---------------------------------------------------------------------------
// 137. Consumable tier-by-rarity matrix
// ---------------------------------------------------------------------------

describe("consumable tier-by-rarity matrix", () => {
  it("every consumable is tier 0; rarity alone carries the ladder", () => {
    // §136 matrices materials by tier and rarity. Consumables
    // collapse the tier axis entirely: all 21 sit at tier 0, so
    // progression is rarity-only (10 common, 7 uncommon, 3 rare,
    // 1 epic). The sole epic is cons_last_rites; the rares are
    // the greater draught and the two homestead top ends.
    const cons = Object.values(PLAY_ITEMS).filter(
      (d) => d.kind === "consumable",
    );
    const matrix: Record<number, Record<string, number>> = {};
    for (const d of cons) {
      const row = (matrix[d.tier] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { common: 10, uncommon: 7, rare: 3, epic: 1 },
    });
    assert.equal(cons.length, 21);
    assert.deepEqual(
      cons.filter((d) => d.rarity === "epic").map((d) => d.id),
      ["cons_last_rites"],
    );
    assert.deepEqual(
      cons
        .filter((d) => d.rarity === "rare")
        .map((d) => d.id)
        .sort(),
      ["cons_greater_draught", "cons_home_hearth_feast", "cons_home_ruby_elixir"],
    );
  });
});

// ---------------------------------------------------------------------------
// 138. Armour slot-by-rarity matrix
// ---------------------------------------------------------------------------

describe("armour slot-by-rarity matrix", () => {
  it("legendaries are the bk set; trinkets never come common", () => {
    // §129 matrices armour slot by tier, §131 kind by rarity.
    // Slot by rarity: each of chest/head/hands/legs/feet holds
    // exactly one legendary — the five tier-6 bk pieces — and
    // the epics are the tier-7 gi set (shield included) plus
    // the gold circlet and ruby amulet. Shields (off) have no
    // rare or legendary; trinkets start at uncommon.
    const armour = Object.values(PLAY_ITEMS).filter(
      (d) => d.kind === "armour",
    );
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of armour) {
      const row = (matrix[d.slot] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      off: { common: 6, uncommon: 2, epic: 1 },
      chest: { common: 5, uncommon: 2, rare: 2, legendary: 1, epic: 1 },
      head: { common: 3, uncommon: 2, rare: 2, legendary: 1, epic: 2 },
      hands: { common: 4, uncommon: 2, rare: 2, legendary: 1, epic: 1 },
      legs: { common: 4, uncommon: 2, rare: 2, legendary: 1, epic: 1 },
      feet: { common: 3, uncommon: 3, rare: 2, legendary: 1, epic: 1 },
      trinket: { uncommon: 1, rare: 1, epic: 1 },
    });
    assert.equal(armour.length, 63);
    assert.deepEqual(
      armour
        .filter((d) => d.rarity === "legendary")
        .map((d) => d.id)
        .sort(),
      ["arm_bk_chest", "arm_bk_feet", "arm_bk_hands", "arm_bk_head", "arm_bk_legs"],
    );
    const rows = matrix as Record<string, Record<string, number>>;
    assert.equal(rows.off.rare, undefined);
    assert.equal(rows.trinket.common, undefined);
  });
});

// ---------------------------------------------------------------------------
// 139. Weapon tier-by-rarity matrix
// ---------------------------------------------------------------------------

describe("weapon tier-by-rarity matrix", () => {
  it("uniques start at tier 4; tier 7 is epic and unique only", () => {
    // §136-§137 matrix materials and consumables this way.
    // Weapons: common-only through tier 2, first uncommon at
    // tier 3, and tier 4 is where the boss uniques land (four
    // of the nine). No legendary weapons exist at any tier;
    // tier 7 splits 4 epic / 3 unique with nothing tradeable
    // below epic.
    const weapons = Object.values(PLAY_ITEMS).filter(
      (d) => d.kind === "weapon",
    );
    const matrix: Record<number, Record<string, number>> = {};
    for (const d of weapons) {
      const row = (matrix[d.tier] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { common: 1 },
      1: { common: 1 },
      2: { common: 4 },
      3: { common: 6, uncommon: 1 },
      4: { common: 7, rare: 1, unique: 4, uncommon: 1 },
      5: { uncommon: 10, rare: 2, unique: 1 },
      6: { rare: 6, epic: 2, unique: 1 },
      7: { epic: 4, unique: 3 },
    });
    assert.equal(weapons.length, 55);
    const rows = matrix as Record<number, Record<string, number>>;
    for (let t = 0; t <= 7; t++) assert.equal(rows[t].legendary, undefined);
    assert.deepEqual(
      weapons
        .filter((d) => d.tier === 4 && d.rarity === "unique")
        .map((d) => d.id)
        .sort(),
      ["wpn_bram_maul", "wpn_cookie_blade", "wpn_cookie_pick", "wpn_stevie_flipper"],
    );
  });
});

// ---------------------------------------------------------------------------
// 140. Armour tier-by-rarity matrix
// ---------------------------------------------------------------------------

describe("armour tier-by-rarity matrix", () => {
  it("common through tier 4, epic-only at tier 7", () => {
    // The armour ladder is cleaner than the weapon one (§139):
    // common-only tiers 0-2 and again at 4 (the single tier-3
    // uncommon is the homestead amethyst ring), tier 5 jumps straight to
    // uncommon/rare with no commons, tier 6 holds all five
    // legendaries, and tier 7 is the six epic gi pieces alone.
    const armour = Object.values(PLAY_ITEMS).filter(
      (d) => d.kind === "armour",
    );
    const matrix: Record<number, Record<string, number>> = {};
    for (const d of armour) {
      const row = (matrix[d.tier] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { common: 2 },
      1: { common: 5 },
      2: { common: 3 },
      3: { common: 7, uncommon: 1 },
      4: { common: 8 },
      5: { uncommon: 13, rare: 6 },
      6: { legendary: 5, rare: 5, epic: 2 },
      7: { epic: 6 },
    });
    assert.equal(armour.length, 63);
    const rows = matrix as Record<number, Record<string, number>>;
    for (let t = 5; t <= 7; t++) assert.equal(rows[t].common, undefined);
    assert.deepEqual(
      armour
        .filter((d) => d.tier === 3 && d.rarity === "uncommon")
        .map((d) => d.id),
      ["trk_home_amethyst_ring"],
    );
  });
});

// ---------------------------------------------------------------------------
// 141. Weapon family-by-rarity matrix
// ---------------------------------------------------------------------------

describe("weapon family-by-rarity matrix", () => {
  it("sword spans five rarities; spear and bow cap at rare", () => {
    // §133 matrices weapon family by tier, §139 tier by rarity.
    // Family by rarity: sword is the broadest family (12 pieces,
    // common through unique, no legendary — none exist, §139),
    // while spear and bow never pass rare and greatsword never
    // drops to common. Dagger skips rare entirely on its way to
    // a lone epic; mace skips uncommon and epic.
    const weapons = Object.values(PLAY_ITEMS).filter(
      (d) => d.kind === "weapon",
    );
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of weapons) {
      const row = (matrix[d.family] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      fists: { common: 1 },
      dagger: { common: 1, uncommon: 1, epic: 1 },
      pick: { common: 4, uncommon: 1, rare: 2, unique: 2 },
      sword: { common: 4, uncommon: 2, rare: 2, epic: 2, unique: 2 },
      axe: { common: 2, uncommon: 1, rare: 1, epic: 1, unique: 1 },
      mace: { common: 2, rare: 1, unique: 2 },
      spear: { common: 2, uncommon: 3 },
      greatsword: { uncommon: 1, rare: 1, unique: 2 },
      staff: { common: 1, uncommon: 1, rare: 1, epic: 2 },
      bow: { common: 2, uncommon: 2, rare: 1 },
    });
    assert.equal(weapons.length, 55);
    const rows = matrix as Record<string, Record<string, number>>;
    for (const row of Object.values(rows)) {
      assert.equal(row.legendary, undefined);
    }
    assert.equal(rows.spear.epic, undefined);
    assert.equal(rows.bow.unique, undefined);
    assert.equal(rows.greatsword.common, undefined);
    assert.equal(rows.dagger.rare, undefined);
  });
});

// ---------------------------------------------------------------------------
// 142. Soulbound kind-by-rarity matrix
// ---------------------------------------------------------------------------

describe("soulbound kind-by-rarity matrix", () => {
  it("twenty soulbound items: eleven weapons, five bk pieces, three keys, one bell", () => {
    // §18 pins the soulbound rules (value 0, legendary/unique
    // gear bound, unique mats tradeable) but not the roster.
    // Exactly 20 of 184 items are soulbound, and none is a
    // material, consumable or coin: weapons dominate (the nine
    // uniques plus a rare axe and pick), armour contributes only the
    // five legendary bk pieces, and the sole rare trinket is
    // the hound bell.
    const bound = Object.values(PLAY_ITEMS).filter((d) => d.soulbound);
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of bound) {
      const row = (matrix[d.kind] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      weapon: { rare: 2, unique: 9 },
      armour: { legendary: 5 },
      trinket: { rare: 1 },
      key: { unique: 3 },
    });
    assert.equal(bound.length, 20);
    const rows = matrix as Record<string, Record<string, number>>;
    assert.equal(rows.mat, undefined);
    assert.equal(rows.consumable, undefined);
    assert.equal(rows.coin, undefined);
    assert.deepEqual(
      bound
        .filter((d) => d.rarity === "rare")
        .map((d) => d.id)
        .sort(),
      ["trk_hound_bell", "wpn_fangbreaker", "wpn_heartwood_axe"],
    );
  });
});

// ---------------------------------------------------------------------------
// 143. Passive kind-by-rarity matrix
// ---------------------------------------------------------------------------

describe("passive kind-by-rarity matrix", () => {
  it("thirty-two passives: thirty weapons, one bell, one tonic", () => {
    // §12 pins which kinds may carry a passive and §26 that
    // unique passives are one of a kind, but not the roster.
    // Weapons carry 30 of 32 passives across every rarity bar
    // legendary (none are weapons, §139); armour never carries
    // one, and the only non-weapon passives are the rare hound
    // bell and the uncommon rot tonic.
    const carriers = Object.values(PLAY_ITEMS).filter((d) => d.passive);
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of carriers) {
      const row = (matrix[d.kind] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      weapon: { common: 8, uncommon: 6, rare: 6, epic: 3, unique: 7 },
      trinket: { rare: 1 },
      consumable: { uncommon: 1 },
    });
    assert.equal(carriers.length, 32);
    const rows = matrix as Record<string, Record<string, number>>;
    assert.equal(rows.armour, undefined);
    assert.equal(rows.mat, undefined);
    assert.equal(rows.key, undefined);
    assert.deepEqual(
      carriers
        .filter((d) => d.kind !== "weapon")
        .map((d) => d.id)
        .sort(),
      ["cons_rot_tonic", "trk_hound_bell"],
    );
  });
});

// ---------------------------------------------------------------------------
// 144. Stack kind-by-size matrix
// ---------------------------------------------------------------------------

describe("stack kind-by-size matrix", () => {
  it("gear stacks one, bulk mats 99, consumables split 10/20", () => {
    // §12 pins equipment stack 1 and §21 the material stack
    // families, but not the full census. All 119 weapons and
    // armour pieces stack singly with the trinket and 3 keys;
    // 33 of 40 mats are bulk 99, the exceptions being 3 boss
    // drops at 5, the ruined banner at 10 and 3 gems at 50;
    // consumables split 7 at 10 against 14 at 20, and crowns
    // alone stack to 99999.
    const matrix: Record<string, Record<number, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      const row = (matrix[d.kind] ??= {});
      row[d.stack] = (row[d.stack] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      coin: { 99999: 1 },
      mat: { 5: 3, 10: 1, 50: 3, 99: 33 },
      weapon: { 1: 55 },
      armour: { 1: 63 },
      trinket: { 1: 1 },
      consumable: { 10: 7, 20: 14 },
      key: { 1: 3 },
    });
    assert.deepEqual(
      Object.values(PLAY_ITEMS)
        .filter((d) => d.kind === "mat" && d.stack === 5)
        .map((d) => d.id)
        .sort(),
      ["mat_boe_fang", "mat_bram_heartwood", "mat_king_marrow"],
    );
  });
});

// ---------------------------------------------------------------------------
// 145. Recipe output kind-by-rarity matrix
// ---------------------------------------------------------------------------

describe("recipe output kind-by-rarity matrix", () => {
  it("136 recipes make no legendary, key or coin; one unique", () => {
    // Earlier sections pin what recipes consume and where;
    // this pins what they produce. Across 80 town and 56
    // homestead recipes the outputs are 46 weapons, 57 armour,
    // 23 consumables and 10 mats — never a legendary (the five
    // bk pieces are found, §142), key, coin or trinket. The
    // sole unique output is the crownbreaker axe; homestead
    // recipes top out at epic and make no unique at all.
    const matrix = (recipes: readonly { out: string }[]) => {
      const out: Record<string, Record<string, number>> = {};
      for (const r of recipes) {
        const d = PLAY_ITEMS[r.out];
        const row = (out[d.kind] ??= {});
        row[d.rarity] = (row[d.rarity] ?? 0) + 1;
      }
      return out;
    };
    assert.deepEqual(matrix(RECIPES), {
      weapon: { common: 14, uncommon: 7, rare: 7, epic: 5, unique: 1 },
      armour: { common: 14, uncommon: 6, rare: 5, epic: 6 },
      consumable: { common: 7, uncommon: 4, rare: 1, epic: 1 },
      mat: { uncommon: 2 },
    });
    assert.deepEqual(matrix(BASE_RECIPES), {
      weapon: { common: 4, uncommon: 5, rare: 2, epic: 1 },
      armour: { common: 10, uncommon: 8, rare: 6, epic: 2 },
      consumable: { common: 4, uncommon: 4, rare: 2 },
      mat: { common: 5, uncommon: 3 },
    });
    assert.equal(RECIPES.length + BASE_RECIPES.length, 136);
    assert.deepEqual(
      [...RECIPES, ...BASE_RECIPES]
        .filter((r) => PLAY_ITEMS[r.out].rarity === "unique")
        .map((r) => r.out),
      ["wpn_crownbreaker_axe"],
    );
  });
});

// ---------------------------------------------------------------------------
// 146. Station input-slot span census
// ---------------------------------------------------------------------------

describe("station input-slot span census", () => {
  it("base_anvil runs 25 recipes; only enchanter and furnace reach 4 inputs", () => {
    // §97 censuses which inputs each station draws on; this
    // pins how wide its recipes are. Per station: recipe count
    // and min/max/total distinct input slots. Gear stations
    // never go below 2 inputs, single-input recipes live only
    // at hand/alchemist/cook and three homestead stations, and
    // the 4-input ceiling is reached by just three recipes:
    // two enchanter staves and the hearth feast.
    const span: Record<
      string,
      { n: number; min: number; max: number; total: number }
    > = {};
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      const e = (span[r.station] ??= { n: 0, min: 99, max: 0, total: 0 });
      e.n += 1;
      e.min = Math.min(e.min, r.inputs.length);
      e.max = Math.max(e.max, r.inputs.length);
      e.total += r.inputs.length;
    }
    assert.deepEqual(span, {
      blacksmith: { n: 17, min: 2, max: 3, total: 43 },
      armourer: { n: 23, min: 2, max: 3, total: 47 },
      alchemist: { n: 4, min: 1, max: 3, total: 8 },
      hand: { n: 2, min: 1, max: 2, total: 3 },
      bench: { n: 16, min: 2, max: 3, total: 37 },
      forge: { n: 4, min: 2, max: 3, total: 11 },
      enchanter: { n: 6, min: 2, max: 4, total: 17 },
      cook: { n: 8, min: 1, max: 3, total: 16 },
      base_workbench: { n: 4, min: 2, max: 3, total: 9 },
      base_forge: { n: 2, min: 3, max: 3, total: 6 },
      base_anvil: { n: 25, min: 2, max: 3, total: 59 },
      base_alchemy: { n: 4, min: 2, max: 3, total: 9 },
      base_rack: { n: 2, min: 2, max: 2, total: 4 },
      base_furnace: { n: 9, min: 1, max: 4, total: 20 },
      base_sawmill: { n: 1, min: 1, max: 1, total: 1 },
      base_jeweller: { n: 5, min: 2, max: 3, total: 12 },
      base_campfire: { n: 4, min: 1, max: 3, total: 7 },
    });
    assert.deepEqual(
      [...RECIPES, ...BASE_RECIPES]
        .filter((r) => r.inputs.length === 4)
        .map((r) => r.id)
        .sort(),
      [
        "recipe_amethyst_staff",
        "recipe_grave_staff",
        "recipe_home_hearth_feast",
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// 147. Weapon moveset-by-rarity matrix
// ---------------------------------------------------------------------------

describe("weapon moveset-by-rarity matrix", () => {
  it("sword spans four rarities; the four unique movesets are unique-only", () => {
    // §143 splits passives by rarity and §141 families by
    // rarity; this is the moveset cut. Thirteen movesets serve
    // 55 weapons: sword is widest (common-epic, 10 weapons),
    // spear matches its count but caps at epic via the staff
    // alias, bow caps at rare, and fists plus the four named
    // unique movesets (cookie_blade, cookie_pick, smacko,
    // finlay) hold exactly one weapon each. No moveset reaches
    // legendary — there are no legendary weapons (§139).
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      if (d.kind !== "weapon") continue;
      const row = (matrix[d.moveset] ??= {});
      row[d.rarity] = (row[d.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      fists: { common: 1 },
      knife: { common: 1, uncommon: 1, epic: 1 },
      pick: { common: 4, uncommon: 1, rare: 2, unique: 1 },
      sword: { common: 4, uncommon: 2, rare: 2, epic: 2 },
      axe: { common: 2, uncommon: 1, rare: 1, epic: 1, unique: 1 },
      mace: { common: 2, rare: 1, unique: 2 },
      spear: { common: 3, uncommon: 4, rare: 1, epic: 2 },
      greatsword: { uncommon: 1, rare: 1, unique: 1 },
      cookie_blade: { unique: 1 },
      cookie_pick: { unique: 1 },
      smacko: { unique: 1 },
      finlay: { unique: 1 },
      bow: { common: 2, uncommon: 2, rare: 1 },
    });
  });
});

// ---------------------------------------------------------------------------
// 148. Passive-by-tier matrix
// ---------------------------------------------------------------------------

describe("passive-by-tier matrix", () => {
  it("passives start at tier 2 for weapons; tier 1 has none at all", () => {
    // §143 counted the 32 passives by kind and rarity; by tier
    // they cluster mid-game: tier 4 holds the most (8 weapons),
    // tiers 5 and 6 hold 7 weapons each (plus the hound bell
    // trinket at tier 5), and tier 7 only 3. No tier-1 item and
    // no armour piece carries a passive; the sole sub-tier-2
    // passive is the tier-0 rot tonic.
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      if (!d.passive) continue;
      const row = (matrix[d.tier] ??= {});
      row[d.kind] = (row[d.kind] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { consumable: 1 },
      2: { weapon: 2 },
      3: { weapon: 3 },
      4: { weapon: 8 },
      5: { weapon: 7, trinket: 1 },
      6: { weapon: 7 },
      7: { weapon: 3 },
    });
    assert.deepEqual(
      Object.values(PLAY_ITEMS)
        .filter((d) => d.passive && d.tier < 2)
        .map((d) => d.id),
      ["cons_rot_tonic"],
    );
  });
});

// ---------------------------------------------------------------------------
// 149. Soulbound-by-tier matrix
// ---------------------------------------------------------------------------

describe("soulbound-by-tier matrix", () => {
  it("nothing below tier 4 is soulbound; tier 6 holds the bk set", () => {
    // §142 counted the 20 soulbound items by kind and rarity;
    // by tier none sits below tier 4. Tier 4 holds five weapons
    // and two keys, tier 5 one weapon and the hound bell, tier 6
    // two weapons plus all five legendary bk armour pieces, and
    // tier 7 three weapons and the last key. Armour is
    // soulbound only at tier 6, keys only at tiers 4 and 7.
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      if (!d.soulbound) continue;
      const row = (matrix[d.tier] ??= {});
      row[d.kind] = (row[d.kind] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      4: { weapon: 5, key: 2 },
      5: { weapon: 1, trinket: 1 },
      6: { weapon: 2, armour: 5 },
      7: { weapon: 3, key: 1 },
    });
    assert.equal(
      Object.values(PLAY_ITEMS).filter((d) => d.soulbound).length,
      20,
    );
  });
});

// ---------------------------------------------------------------------------
// 150. Modifier effect and cost census
// ---------------------------------------------------------------------------

describe("modifier effect and cost census", () => {
  it("five modifiers: three weapon, two armour, one suffix, all mat-priced", () => {
    // Earlier sections pin modifier text against its numbers
    // and cost obtainability; this pins the roster shape. Five
    // modifiers: keen/heavy/balanced on weapons, sturdy/fleet
    // on armour, fleet the sole suffix ("of the Fleet"). Heavy
    // is the only two-stat modifier (damage up, stamina up);
    // every cost is 2-5 units across exactly two mat inputs,
    // seven distinct mats in all, iron the most spent (5).
    // Priced at item value, keen is dearest (56 crowns of mats,
    // the ember shard) and fleet cheapest (21).
    const mods = Object.values(MODIFIERS);
    assert.equal(mods.length, 5);
    assert.deepEqual(
      mods.map((m) => [
        m.id,
        m.on,
        m.suffix ?? false,
        (["dmg", "stam", "def", "regen"] as const)
          .filter((k) => m[k] !== undefined)
          .join("+"),
        m.cost.reduce((a, [, n]) => a + n, 0),
        m.cost.reduce((a, [id, n]) => a + PLAY_ITEMS[id].value * n, 0),
      ]),
      [
        ["keen", "weapon", false, "dmg", 2, 56],
        ["heavy", "weapon", false, "dmg+stam", 5, 37],
        ["balanced", "weapon", false, "stam", 3, 34],
        ["sturdy", "armour", false, "def", 3, 22],
        ["fleet", "armour", true, "regen", 5, 21],
      ],
    );
    const spent: Record<string, number> = {};
    for (const m of mods) {
      assert.equal(m.cost.length, 2, m.id);
      for (const [id, n] of m.cost) {
        assert.equal(PLAY_ITEMS[id].kind, "mat", `${m.id} costs ${id}`);
        spent[id] = (spent[id] ?? 0) + n;
      }
    }
    assert.deepEqual(spent, {
      mat_ember_shard: 1,
      mat_steel: 2,
      mat_iron: 5,
      mat_coal: 2,
      mat_leather: 3,
      herb_widowsveil: 2,
      mat_fibre: 3,
    });
  });
});

// ---------------------------------------------------------------------------
// 151. Stack-by-rarity matrix
// ---------------------------------------------------------------------------

describe("stack-by-rarity matrix", () => {
  it("rarer items stack less: legendary never, unique only boss mats", () => {
    // §144 split stack sizes by kind; by rarity the ceiling
    // falls as rarity climbs. Common holds every size incl.
    // the 99999 coin and 19 mats at 99; uncommon and rare
    // still reach 99 (black/grave iron) and 50 (gems); epic
    // stacks only via cons_last_rites at 10, legendary (the
    // five bk pieces) never stacks, and unique stacks only
    // as the three boss mats at 5.
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      const row = (matrix[d.rarity] ??= {});
      row[d.stack] = (row[d.stack] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      common: { 1: 44, 10: 1, 20: 9, 99: 19, 99999: 1 },
      uncommon: { 1: 26, 10: 3, 20: 4, 50: 1, 99: 12 },
      rare: { 1: 21, 10: 3, 20: 1, 50: 2, 99: 2 },
      epic: { 1: 14, 10: 1 },
      legendary: { 1: 5 },
      unique: { 1: 12, 5: 3 },
    });
    assert.deepEqual(
      Object.values(PLAY_ITEMS)
        .filter((d) => d.rarity === "epic" && d.stack > 1)
        .map((d) => d.id),
      ["cons_last_rites"],
    );
    assert.ok(
      Object.values(PLAY_ITEMS)
        .filter((d) => d.rarity === "unique" && d.stack > 1)
        .every((d) => d.kind === "mat" && d.stack === 5),
    );
  });
});

// ---------------------------------------------------------------------------
// 152. Recipe output tier-by-rarity matrix
// ---------------------------------------------------------------------------

describe("recipe output tier-by-rarity matrix", () => {
  it("crafted rarity climbs with output tier; tier 0 is consumables", () => {
    // §145 split the 136 recipe outputs by kind and rarity;
    // by output tier, gear rarity climbs cleanly: tiers 1-2
    // common only, tier 5 uncommon/rare, tier 6 rare/epic,
    // tier 7 epic plus the sole unique (crownbreaker). The
    // tier-0 row is the exception that proves it: 24 recipes
    // whose outputs never set a tier, mostly consumables, so
    // it alone spans common to epic (cons_last_rites). Three
    // outputs are craftable two ways: steel, roast, stew.
    const all = [...RECIPES, ...BASE_RECIPES];
    const matrix: Record<string, Record<string, number>> = {};
    for (const r of all) {
      const out = PLAY_ITEMS[r.out];
      const row = (matrix[out.tier] ??= {});
      row[out.rarity] = (row[out.rarity] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      0: { common: 12, uncommon: 8, rare: 3, epic: 1 },
      1: { common: 7 },
      2: { common: 8 },
      3: { common: 16, uncommon: 2 },
      4: { common: 15, uncommon: 2, rare: 1 },
      5: { uncommon: 27, rare: 8 },
      6: { rare: 11, epic: 4 },
      7: { epic: 10, unique: 1 },
    });
    const outs: Record<string, number> = {};
    for (const r of all) outs[r.out] = (outs[r.out] ?? 0) + 1;
    assert.deepEqual(
      Object.entries(outs).filter(([, n]) => n > 1).map(([id]) => id).sort(),
      ["cons_roast", "cons_stew", "mat_steel"],
    );
    assert.equal(all.length, 136);
  });
});

// ---------------------------------------------------------------------------
// 153. Recipe batch-output census
// ---------------------------------------------------------------------------

describe("recipe batch-output census", () => {
  it("only nine recipes batch, all mats or consumables, max four", () => {
    // §152 counted recipe outputs; the batch size n is its
    // own axis. 127 of 136 recipes make one item. The nine
    // that batch make only mats or consumables, never gear:
    // six make two (bronze bar, glass, three homestead
    // consumables and miner pie), jerky and planks make
    // three, and brick alone makes four. Eight of the nine
    // are homestead recipes; town jerky is the exception.
    const all = [...RECIPES, ...BASE_RECIPES];
    const census: Record<string, number> = {};
    for (const r of all) census[r.n ?? 1] = (census[r.n ?? 1] ?? 0) + 1;
    assert.deepEqual(census, { 1: 127, 2: 6, 3: 2, 4: 1 });
    const batch = all.filter((r) => (r.n ?? 1) > 1);
    assert.deepEqual(
      batch.map((r) => r.id).sort(),
      [
        "recipe_home_amethyst_tonic",
        "recipe_home_brick",
        "recipe_home_bronze_bar",
        "recipe_home_flatbread",
        "recipe_home_glass",
        "recipe_home_miner_pie",
        "recipe_home_plank",
        "recipe_home_ruby_elixir",
        "recipe_jerky",
      ],
    );
    for (const r of batch) {
      assert.ok(
        ["mat", "consumable"].includes(PLAY_ITEMS[r.out].kind),
        `${r.id} batches ${PLAY_ITEMS[r.out].kind}`,
      );
    }
    assert.equal(RECIPES.filter((r) => (r.n ?? 1) > 1).length, 1);
    assert.equal(BASE_RECIPES.filter((r) => (r.n ?? 1) > 1).length, 8);
  });
});

// ---------------------------------------------------------------------------
// 154. Weapon moveset-by-tier matrix
// ---------------------------------------------------------------------------

describe("weapon moveset-by-tier matrix", () => {
  it("staves swing as spears; bow stops at tier 6, knife skips 2-4", () => {
    // §147 split the 13 movesets by rarity; by tier, sword
    // and spear span tiers 3-7 and 2-7 (spear's ten include
    // all five staves, which borrow the spear swing set —
    // there is no staff moveset). Bow is one per tier 2-6
    // with no tier 7, knife appears at tiers 1, 5 and 7
    // only, greatsword debuts at tier 5, and the four
    // unique movesets sit at tiers 4-6.
    const matrix: Record<string, Record<string, number>> = {};
    for (const d of Object.values(PLAY_ITEMS)) {
      if (d.kind !== "weapon") continue;
      const row = (matrix[d.moveset] ??= {});
      row[d.tier] = (row[d.tier] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      fists: { 0: 1 },
      knife: { 1: 1, 5: 1, 7: 1 },
      pick: { 2: 1, 3: 2, 4: 1, 5: 1, 6: 2, 7: 1 },
      sword: { 3: 2, 4: 2, 5: 3, 6: 2, 7: 1 },
      axe: { 2: 1, 4: 2, 5: 1, 7: 2 },
      mace: { 3: 1, 4: 3, 6: 1 },
      spear: { 2: 1, 3: 1, 4: 2, 5: 4, 6: 1, 7: 1 },
      greatsword: { 5: 1, 6: 1, 7: 1 },
      cookie_blade: { 4: 1 },
      cookie_pick: { 4: 1 },
      smacko: { 5: 1 },
      finlay: { 6: 1 },
      bow: { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
    });
    assert.ok(
      Object.values(PLAY_ITEMS)
        .filter((d) => d.family === "staff")
        .every((d) => d.moveset === "spear"),
    );
  });
});

// ---------------------------------------------------------------------------
// 155. Recipe input-count by output rarity matrix
// ---------------------------------------------------------------------------

describe("recipe input-count by output rarity matrix", () => {
  it("single-input stops at uncommon; four-input is rare-plus only", () => {
    // §32 split recipe complexity by kind and tier; by output
    // rarity, nine single-input recipes are eight common plus
    // the uncommon draught, and nothing rare or better is
    // made from one thing. Two inputs is the mode for common
    // (40 of 58) and uncommon (29 of 39); three takes over
    // for rare (13 of 23) and epic (7 of 15). The three
    // four-input recipes are the rare hearth feast and the
    // two epic staves; the sole unique recipe
    // (crownbreaker) takes three.
    const all = [...RECIPES, ...BASE_RECIPES];
    const matrix: Record<string, Record<string, number>> = {};
    for (const r of all) {
      const row = (matrix[PLAY_ITEMS[r.out].rarity] ??= {});
      row[r.inputs.length] = (row[r.inputs.length] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      common: { 1: 8, 2: 40, 3: 10 },
      uncommon: { 1: 1, 2: 29, 3: 9 },
      rare: { 2: 9, 3: 13, 4: 1 },
      epic: { 2: 6, 3: 7, 4: 2 },
      unique: { 3: 1 },
    });
    assert.deepEqual(
      all
        .filter((r) => r.inputs.length === 1 && PLAY_ITEMS[r.out].rarity !== "common")
        .map((r) => r.id),
      ["recipe_draught"],
    );
    assert.deepEqual(
      all.filter((r) => r.inputs.length === 4).map((r) => r.id).sort(),
      ["recipe_amethyst_staff", "recipe_grave_staff", "recipe_home_hearth_feast"],
    );
  });
});

// ---------------------------------------------------------------------------
// 156. Recipe unlock-level by output rarity census
// ---------------------------------------------------------------------------

describe("recipe unlock-level by output rarity census", () => {
  it("rare and epic always gate; ceilings climb 5/9/11/15", () => {
    // §132 censused gates by output kind; by output rarity
    // the ladder is clean: common ceilings at level 5 (the
    // iron set plus ironband) with 36 of 58 ungated, uncommon
    // ceilings at 9 with the draught the sole ungated recipe,
    // and every rare (floor 5, ceiling 11) and epic (floor
    // 11, ceiling 15) recipe is gated. The unique
    // crownbreaker gates at 14, inside the epic band. No
    // legendary output is craftable at all.
    const all = [...RECIPES, ...BASE_RECIPES];
    const expect: Record<string, { n: number; gated: number; min: number; max: number }> = {
      common: { n: 58, gated: 22, min: 0, max: 5 },
      uncommon: { n: 39, gated: 38, min: 0, max: 9 },
      rare: { n: 23, gated: 23, min: 5, max: 11 },
      epic: { n: 15, gated: 15, min: 11, max: 15 },
      unique: { n: 1, gated: 1, min: 14, max: 14 },
    };
    for (const [rarity, e] of Object.entries(expect)) {
      const rs = all.filter((r) => PLAY_ITEMS[r.out].rarity === rarity);
      assert.equal(rs.length, e.n, rarity);
      assert.equal(rs.filter((r) => r.level).length, e.gated, rarity);
      assert.equal(Math.min(...rs.map((r) => r.level ?? 0)), e.min, rarity);
      assert.equal(Math.max(...rs.map((r) => r.level ?? 0)), e.max, rarity);
    }
    assert.equal(
      all.filter((r) => PLAY_ITEMS[r.out].rarity === "legendary").length,
      0,
    );
    assert.deepEqual(
      all
        .filter((r) => PLAY_ITEMS[r.out].rarity === "uncommon" && !r.level)
        .map((r) => r.id),
      ["recipe_draught"],
    );
    assert.deepEqual(
      all
        .filter((r) => PLAY_ITEMS[r.out].rarity === "epic" && r.level === 11)
        .map((r) => r.id),
      ["recipe_home_ruby_amulet"],
    );
  });
});

// ---------------------------------------------------------------------------
// 157. Recipe total input units by output rarity census
// ---------------------------------------------------------------------------

describe("recipe total input units by output rarity census", () => {
  it("epic baskets are heaviest on average; the two 10-unit baskets are uncommon", () => {
    // §155 counted distinct inputs; counting units instead,
    // 653 input items go into 136 recipes. Average basket
    // climbs common 4.4 < uncommon 4.7 < rare 5.1 < epic 6.1,
    // and the floor climbs too: only common can be made from
    // a single unit, epic needs at least three. The ceiling
    // is not monotonic — the two 10-unit baskets are the
    // uncommon homestead axe and ember spear, beaten only by
    // the epic grave staff at 11. The unique crownbreaker
    // sits mid-band at 6.
    const all = [...RECIPES, ...BASE_RECIPES];
    const expect: Record<string, { n: number; units: number; min: number; max: number }> = {
      common: { n: 58, units: 254, min: 1, max: 8 },
      uncommon: { n: 39, units: 185, min: 2, max: 10 },
      rare: { n: 23, units: 117, min: 2, max: 8 },
      epic: { n: 15, units: 91, min: 3, max: 11 },
      unique: { n: 1, units: 6, min: 6, max: 6 },
    };
    const units = (r: (typeof all)[number]) =>
      r.inputs.reduce((s, i) => s + i.n, 0);
    for (const [rarity, e] of Object.entries(expect)) {
      const rs = all.filter((r) => PLAY_ITEMS[r.out].rarity === rarity);
      assert.equal(rs.length, e.n, rarity);
      assert.equal(rs.reduce((s, r) => s + units(r), 0), e.units, rarity);
      assert.equal(Math.min(...rs.map(units)), e.min, rarity);
      assert.equal(Math.max(...rs.map(units)), e.max, rarity);
    }
    const avg = (rarity: string) =>
      expect[rarity].units / expect[rarity].n;
    assert.ok(avg("common") < avg("uncommon"));
    assert.ok(avg("uncommon") < avg("rare"));
    assert.ok(avg("rare") < avg("epic"));
    assert.deepEqual(
      all.filter((r) => units(r) >= 10).map((r) => r.id).sort(),
      ["recipe_grave_staff", "recipe_home_axe", "recipe_home_ember_spear"],
    );
  });
});

// ---------------------------------------------------------------------------
// 158. Recipe value in/out by output rarity census
// ---------------------------------------------------------------------------

describe("recipe value in/out by output rarity census", () => {
  it("epic mints the most value; rare and unique carry the soulbound zero", () => {
    // §90 censused input value overall and §124 output value
    // by tier; by output rarity, the 15 epic recipes mint
    // 10,900 crowns of output from 3,972 of inputs — more
    // output than common and uncommon combined. Every
    // tradeable rarity mints more than it consumes in
    // aggregate. The zero-output rows are the soulbound
    // crafts: rare carries two of the three soulbound axes
    // (min output 0) and the sole unique recipe, the
    // crownbreaker, turns 536 crowns of inputs into a
    // priceless output.
    const all = [...RECIPES, ...BASE_RECIPES];
    const expect: Record<
      string,
      { n: number; outVal: number; inVal: number; minOut: number; maxOut: number }
    > = {
      common: { n: 58, outVal: 2021, inVal: 1294, minOut: 5, maxOut: 143 },
      uncommon: { n: 39, outVal: 4767, inVal: 2953, minOut: 18, maxOut: 333 },
      rare: { n: 23, outVal: 6610, inVal: 4213, minOut: 0, maxOut: 720 },
      epic: { n: 15, outVal: 10900, inVal: 3972, minOut: 140, maxOut: 1600 },
      unique: { n: 1, outVal: 0, inVal: 536, minOut: 0, maxOut: 0 },
    };
    for (const [rarity, e] of Object.entries(expect)) {
      const rs = all.filter((r) => PLAY_ITEMS[r.out].rarity === rarity);
      const outs = rs.map((r) => PLAY_ITEMS[r.out].value * (r.n ?? 1));
      assert.equal(rs.length, e.n, rarity);
      assert.equal(outs.reduce((s, v) => s + v, 0), e.outVal, rarity);
      assert.equal(
        rs.reduce(
          (s, r) =>
            s + r.inputs.reduce((t, i) => t + PLAY_ITEMS[i.id].value * i.n, 0),
          0,
        ),
        e.inVal,
        rarity,
      );
      assert.equal(Math.min(...outs), e.minOut, rarity);
      assert.equal(Math.max(...outs), e.maxOut, rarity);
    }
    for (const rarity of ["common", "uncommon", "rare", "epic"]) {
      assert.ok(expect[rarity].outVal > expect[rarity].inVal, rarity);
    }
    assert.ok(
      expect.epic.outVal > expect.common.outVal + expect.uncommon.outVal,
    );
  });
});

// ---------------------------------------------------------------------------
// 159. Craftable kind-by-tier matrix
// ---------------------------------------------------------------------------

describe("craftable kind-by-tier matrix", () => {
  it("armour is craftable at every tier but 0 and 6; mats stop at tier 5", () => {
    // §14 pinned which items are uncraftable; as a matrix,
    // 136 recipes cover 133 distinct outputs. Armour is the
    // most craftable kind: every piece at tiers 1-5 and 7
    // has a recipe, the gaps being cloth at tier 0 and the
    // five legendary bk pieces at tier 6 (7 of 12). Weapons
    // peak at tiers 4-5 (9 and 12 recipes) with the unique
    // drops missing. Consumables are all tier 0, 23 recipes
    // for 21 items (roast/stew twins). Craftable mats stop
    // at tier 5 — every tier 6-7 material is gathered or
    // dropped, never made. No key, coin or trinket recipe
    // exists at any tier.
    const all = [...RECIPES, ...BASE_RECIPES];
    const matrix: Record<string, Record<string, number>> = {};
    for (const r of all) {
      const d = PLAY_ITEMS[r.out];
      const row = (matrix[d.kind] ??= {});
      row[d.tier] = (row[d.tier] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      weapon: { 1: 1, 2: 4, 3: 7, 4: 9, 5: 12, 6: 8, 7: 5 },
      armour: { 0: 1, 1: 5, 2: 3, 3: 8, 4: 8, 5: 19, 6: 7, 7: 6 },
      consumable: { 0: 23 },
      mat: { 1: 1, 2: 1, 3: 3, 4: 1, 5: 4 },
    });
    assert.equal(new Set(all.map((r) => r.out)).size, 133);
    const outs = new Set(all.map((r) => r.out));
    for (const d of Object.values(PLAY_ITEMS)) {
      if (d.kind === "armour" && d.tier !== 0 && d.tier !== 6) {
        assert.ok(outs.has(d.id), `armour ${d.id} tier ${d.tier} uncraftable`);
      }
      if (d.kind === "mat" && d.tier >= 6) {
        assert.ok(!outs.has(d.id), `mat ${d.id} tier ${d.tier} craftable`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 160. Recipe station by top-input-tier matrix
// ---------------------------------------------------------------------------

describe("recipe station by top-input-tier matrix", () => {
  it("armourer, forge, cook and jeweller never out-tier their inputs", () => {
    // §29 pinned input tiers overall and §48 the low-tier
    // binders; by station, the top input tier tells where
    // high-tier work lives. Only blacksmith, armourer and
    // enchanter consume tier-7 inputs in town, and only
    // base_jeweller and base_anvil reach tier 6 at home.
    // Armourer (23), forge (4), cook (8) and base_jeweller
    // (5) always produce exactly their top input tier.
    // Just five recipes consume above their output tier —
    // three gem tonics/elixirs, the horn recurve and the
    // stone brick — and just two jump three tiers above
    // their inputs: the hide vest and charcoal.
    const all = [...RECIPES, ...BASE_RECIPES];
    const matrix: Record<string, Record<string, number>> = {};
    const delta: Record<string, Record<string, number>> = {};
    for (const r of all) {
      const top = Math.max(...r.inputs.map((i) => PLAY_ITEMS[i.id].tier));
      const row = (matrix[r.station] ??= {});
      row[top] = (row[top] ?? 0) + 1;
      const drow = (delta[r.station] ??= {});
      const d = PLAY_ITEMS[r.out].tier - top;
      drow[d] = (drow[d] ?? 0) + 1;
    }
    assert.deepEqual(matrix, {
      blacksmith: { 4: 6, 5: 5, 6: 2, 7: 4 },
      armourer: { 4: 6, 5: 11, 7: 6 },
      alchemist: { 0: 3, 6: 1 },
      hand: { 0: 2 },
      bench: { 0: 11, 2: 2, 3: 1, 5: 2 },
      forge: { 3: 2, 4: 2 },
      enchanter: { 3: 1, 5: 4, 7: 1 },
      cook: { 0: 8 },
      base_workbench: { 0: 1, 3: 2, 4: 1 },
      base_forge: { 3: 1, 4: 1 },
      base_anvil: { 3: 7, 4: 9, 5: 8, 6: 1 },
      base_alchemy: { 0: 2, 3: 1, 6: 1 },
      base_rack: { 0: 1, 5: 1 },
      base_furnace: { 0: 3, 3: 3, 4: 2, 5: 1 },
      base_sawmill: { 0: 1 },
      base_jeweller: { 3: 1, 5: 1, 6: 3 },
      base_campfire: { 0: 4 },
    });
    for (const station of ["armourer", "forge", "cook", "base_jeweller"]) {
      assert.deepEqual(Object.keys(delta[station]), ["0"], station);
    }
    const top = (r: (typeof all)[number]) =>
      Math.max(...r.inputs.map((i) => PLAY_ITEMS[i.id].tier));
    assert.deepEqual(
      all.filter((r) => top(r) > PLAY_ITEMS[r.out].tier).map((r) => r.id).sort(),
      [
        "recipe_home_amethyst_tonic",
        "recipe_home_brick",
        "recipe_home_ruby_elixir",
        "recipe_horn_recurve",
        "recipe_last_rites",
      ],
    );
    assert.deepEqual(
      all
        .filter((r) => PLAY_ITEMS[r.out].tier - top(r) >= 3)
        .map((r) => r.id)
        .sort(),
      ["recipe_home_charcoal", "recipe_home_vest"],
    );
  });
});

// ---------------------------------------------------------------------------
// 161. Description length by source and kind census
// ---------------------------------------------------------------------------

describe("description length by source and kind census", () => {
  it("homestead items carry longer descriptions than town items", () => {
    // §36 pinned every description at 10-120 finished
    // chars; split by source, the 52 homestead items
    // average 59.8 chars against 45.7 for the 132 town
    // items, and no homestead description is terse — the
    // shortest is 41 chars, where town mats go down to
    // 11. The longest text in the game belongs to the
    // stevie flipper (104), then the hearth feast (100).
    // By kind, weapons carry the most prose in total and
    // the sole coin and trinket sit mid-pack.
    const census = (items: { id: string }[]) => {
      const lens = items.map((d) => DESCRIPTIONS[d.id].length);
      return {
        n: items.length,
        min: Math.min(...lens),
        max: Math.max(...lens),
        sum: lens.reduce((s, v) => s + v, 0),
      };
    };
    assert.deepEqual(census(Object.values(ITEMS)), {
      n: 132, min: 11, max: 104, sum: 6026,
    });
    assert.deepEqual(census(BASE_ITEMS), {
      n: 52, min: 41, max: 100, sum: 3110,
    });
    const byKind: Record<string, ReturnType<typeof census>> = {};
    for (const kind of new Set(Object.values(PLAY_ITEMS).map((d) => d.kind))) {
      byKind[kind] = census(
        Object.values(PLAY_ITEMS).filter((d) => d.kind === kind),
      );
    }
    assert.deepEqual(byKind, {
      coin: { n: 1, min: 69, max: 69, sum: 69 },
      mat: { n: 40, min: 11, max: 94, sum: 2126 },
      weapon: { n: 55, min: 18, max: 104, sum: 3034 },
      armour: { n: 63, min: 13, max: 82, sum: 2593 },
      trinket: { n: 1, min: 77, max: 77, sum: 77 },
      consumable: { n: 21, min: 19, max: 100, sum: 1042 },
      key: { n: 3, min: 58, max: 78, sum: 195 },
    });
    const longest = Object.entries(DESCRIPTIONS)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 2)
      .map(([id]) => id);
    assert.deepEqual(longest, ["wpn_stevie_flipper", "cons_home_hearth_feast"]);
  });
});
