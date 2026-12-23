import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HOTBAR_SIZE,
  hotbarUsable,
  deriveHotbar,
  resolveHotbarSlot,
  stowedWeaponId,
  reconcileHotbar,
  readHotbarAssignment,
  encodeHotbarAssignment,
  decodeHotbarAssignment,
  assignHotbarSlot,
  clearHotbarSlot,
  type HotbarStack,
  type HotbarAssignment,
} from "./hotbar.ts";
import { ITEMS } from "../data/items.ts";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Build a minimal HotbarStack for testing. */
function stack(def: string, count = 1, equipped = false, uid?: string): HotbarStack {
  return { uid: uid ?? `uid_${def}_${Math.random().toString(36).slice(2, 6)}`, def, count, equipped };
}

/** Find a weapon def id in the registry (kind === "weapon", slot === "main"). */
function findWeaponDef(): string | undefined {
  return Object.values(ITEMS).find((d) => d.kind === "weapon" && d.slot === "main")?.id;
}

/** Find a consumable def id in the registry. */
function findConsumableDef(): string | undefined {
  return Object.values(ITEMS).find((d) => d.kind === "consumable")?.id;
}

/** Find an armour def id (not hotbar-usable). */
function findArmourDef(): string | undefined {
  return Object.values(ITEMS).find((d) => (d.kind as string) === "armor" || d.kind === "armour")?.id;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

describe("HOTBAR_SIZE", () => {
  it("is a positive integer", () => {
    assert.equal(typeof HOTBAR_SIZE, "number");
    assert.ok(Number.isInteger(HOTBAR_SIZE));
    assert.ok(HOTBAR_SIZE > 0);
  });

  // the approved seven-slot hotbar (it was 10 before the backpack and storage work)
  it("is 7", () => {
    assert.equal(HOTBAR_SIZE, 7);
  });
});

/* ------------------------------------------------------------------ */
/*  hotbarUsable                                                       */
/* ------------------------------------------------------------------ */

describe("hotbarUsable", () => {
  it("returns false for undefined", () => {
    assert.equal(hotbarUsable(undefined), false);
  });

  it("accepts weapons from the registry", () => {
    const id = findWeaponDef();
    if (!id) return; // skip if registry empty
    assert.equal(hotbarUsable(ITEMS[id]), true);
  });

  it("accepts consumables from the registry", () => {
    const id = findConsumableDef();
    if (!id) return;
    assert.equal(hotbarUsable(ITEMS[id]), true);
  });

  it("rejects armour from the registry", () => {
    const id = findArmourDef();
    if (!id) return;
    assert.equal(hotbarUsable(ITEMS[id]), false);
  });

  it("rejects a completely unknown def id", () => {
    assert.equal(hotbarUsable(ITEMS["__nonexistent_item__"]), false);
  });
});

/* ------------------------------------------------------------------ */
/*  deriveHotbar                                                       */
/* ------------------------------------------------------------------ */

describe("deriveHotbar", () => {
  it("returns exactly HOTBAR_SIZE entries for empty input", () => {
    const result = deriveHotbar([]);
    assert.equal(result.length, HOTBAR_SIZE);
    assert.ok(result.every((s) => s === ""));
  });

  it("returns exactly HOTBAR_SIZE entries for non-empty input", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const result = deriveHotbar([stack(wep)]);
    assert.equal(result.length, HOTBAR_SIZE);
  });

  it("contains no duplicate non-empty entries", () => {
    const wep = findWeaponDef();
    const con = findConsumableDef();
    const stacks: HotbarStack[] = [];
    if (wep) stacks.push(stack(wep, 1, true), stack(wep, 3));
    if (con) stacks.push(stack(con, 5));
    const result = deriveHotbar(stacks);
    const nonEmpty = result.filter(Boolean);
    assert.equal(nonEmpty.length, new Set(nonEmpty).size, "no duplicates");
  });

  it("excludes stacks with count <= 0", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const result = deriveHotbar([stack(wep, 0), stack(wep, -1)]);
    assert.ok(result.every((s) => s === ""));
  });

  it("excludes non-usable items (armour, materials)", () => {
    const arm = findArmourDef();
    if (!arm) return;
    const result = deriveHotbar([stack(arm, 3)]);
    assert.ok(!result.includes(arm));
  });

  it("every non-empty entry references a hotbarUsable def", () => {
    // Build stacks from all items in the registry
    const all = Object.values(ITEMS).map((d) => stack(d.id, 1));
    const result = deriveHotbar(all);
    for (const id of result) {
      if (id) assert.ok(hotbarUsable(ITEMS[id]), `${id} should be hotbarUsable`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  resolveHotbarSlot                                                  */
/* ------------------------------------------------------------------ */

describe("resolveHotbarSlot", () => {
  it("returns null for an empty stacks array", () => {
    assert.equal(resolveHotbarSlot([], "anything"), null);
  });

  it("returns null when no stack matches the defId", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    assert.equal(resolveHotbarSlot([stack(wep)], "__other__"), null);
  });

  it("returns null when matching stacks have count <= 0", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    assert.equal(resolveHotbarSlot([stack(wep, 0)], wep), null);
  });

  it("prefers an equipped stack over a larger unequipped one", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const eq = stack(wep, 1, true, "eq_uid");
    const big = stack(wep, 99, false, "big_uid");
    assert.equal(resolveHotbarSlot([big, eq], wep), "eq_uid");
  });

  it("returns the biggest unequipped stack when none are equipped", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const small = stack(wep, 1, false, "small");
    const big = stack(wep, 10, false, "big");
    assert.equal(resolveHotbarSlot([small, big], wep), "big");
  });
});

/* ------------------------------------------------------------------ */
/*  stowedWeaponId                                                     */
/* ------------------------------------------------------------------ */

describe("stowedWeaponId", () => {
  it("returns null for an empty hotbar", () => {
    assert.equal(stowedWeaponId([], "anything"), null);
  });

  it("returns null for an all-empty-string hotbar", () => {
    const empty = Array(HOTBAR_SIZE).fill("");
    assert.equal(stowedWeaponId(empty, ""), null);
  });

  it("skips the currently held weapon", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const bar = [wep, ...Array(HOTBAR_SIZE - 1).fill("")];
    assert.equal(stowedWeaponId(bar, wep), null);
  });

  it("never returns wpn_fists", () => {
    const bar = ["wpn_fists", ...Array(HOTBAR_SIZE - 1).fill("")];
    assert.equal(stowedWeaponId(bar, "__none__"), null);
  });
});

/* ------------------------------------------------------------------ */
/*  readHotbarAssignment                                               */
/* ------------------------------------------------------------------ */

describe("readHotbarAssignment", () => {
  it("returns null for non-array inputs", () => {
    assert.equal(readHotbarAssignment(null), null);
    assert.equal(readHotbarAssignment(undefined), null);
    assert.equal(readHotbarAssignment(42), null);
    assert.equal(readHotbarAssignment("hello"), null);
    assert.equal(readHotbarAssignment({}), null);
  });

  it("returns an array of HOTBAR_SIZE for an empty array", () => {
    const result = readHotbarAssignment([]);
    assert.ok(Array.isArray(result));
    assert.equal(result!.length, HOTBAR_SIZE);
    assert.ok(result!.every((s) => s === ""));
  });

  it("sanitises unknown def ids to empty strings", () => {
    const input = ["__bogus__", "__also_bogus__"];
    const result = readHotbarAssignment(input)!;
    assert.equal(result[0], "");
    assert.equal(result[1], "");
  });

  it("deduplicates: second occurrence becomes empty", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const input = Array(HOTBAR_SIZE).fill(wep);
    const result = readHotbarAssignment(input)!;
    const nonEmpty = result.filter((s) => s === wep);
    assert.equal(nonEmpty.length, 1);
  });

  it("sanitises non-string elements to empty strings", () => {
    const result = readHotbarAssignment([123, null, undefined, true, {}, []])!;
    assert.ok(result.every((s) => s === ""));
  });

  it("preserves valid usable defs in order", () => {
    const wep = findWeaponDef();
    const con = findConsumableDef();
    if (!wep || !con || wep === con) return;
    const result = readHotbarAssignment([wep, con])!;
    assert.equal(result[0], wep);
    assert.equal(result[1], con);
  });
});

/* ------------------------------------------------------------------ */
/*  encode / decode round-trip                                         */
/* ------------------------------------------------------------------ */

describe("encodeHotbarAssignment / decodeHotbarAssignment", () => {
  it("round-trips an all-empty assignment", () => {
    const empty: HotbarAssignment = Array(HOTBAR_SIZE).fill("");
    const decoded = decodeHotbarAssignment(encodeHotbarAssignment(empty));
    assert.deepEqual(decoded, empty);
  });

  it("round-trips a populated assignment", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const assignment: HotbarAssignment = Array(HOTBAR_SIZE).fill("");
    assignment[0] = wep;
    const decoded = decodeHotbarAssignment(encodeHotbarAssignment(assignment));
    assert.deepEqual(decoded, assignment);
  });

  it("decodeHotbarAssignment returns null for null / empty string", () => {
    assert.equal(decodeHotbarAssignment(null), null);
    assert.equal(decodeHotbarAssignment(""), null);
  });

  it("decodeHotbarAssignment returns null for invalid JSON", () => {
    assert.equal(decodeHotbarAssignment("{{{"), null);
  });

  it("encodeHotbarAssignment clamps to HOTBAR_SIZE entries", () => {
    const long = Array(HOTBAR_SIZE + 5).fill("");
    const encoded = JSON.parse(encodeHotbarAssignment(long));
    assert.equal(encoded.length, HOTBAR_SIZE);
  });
});

/* ------------------------------------------------------------------ */
/*  reconcileHotbar                                                    */
/* ------------------------------------------------------------------ */

describe("reconcileHotbar", () => {
  it("returns HOTBAR_SIZE entries even with empty inputs", () => {
    const result = reconcileHotbar([], []);
    assert.equal(result.length, HOTBAR_SIZE);
  });

  it("keeps owned items in their saved slots", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const saved = Array(HOTBAR_SIZE).fill("") as string[];
    saved[3] = wep;
    const result = reconcileHotbar(saved, [stack(wep)]);
    assert.equal(result[3], wep);
  });

  it("drops items the player no longer owns", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const saved = Array(HOTBAR_SIZE).fill("") as string[];
    saved[0] = wep;
    const result = reconcileHotbar(saved, []); // no stacks
    assert.equal(result[0], "");
  });

  it("preserves intentionally empty slots (does not fill them)", () => {
    // A slot that was "" in the saved assignment should stay ""
    const saved = Array(HOTBAR_SIZE).fill("") as string[];
    const wep = findWeaponDef();
    if (!wep) return;
    // Even though we own a weapon, empty slots stay empty
    const result = reconcileHotbar(saved, [stack(wep)]);
    // The saved assignment was all-empty, so none should be filled
    // (vacated is false for already-empty slots)
    const filledFromNothing = result.filter(Boolean);
    // All slots were "" in saved → vacated[i] = false → kept as ""
    assert.equal(filledFromNothing.length, 0);
  });

  it("contains no duplicate non-empty entries", () => {
    const wep = findWeaponDef();
    const con = findConsumableDef();
    const stacks: HotbarStack[] = [];
    if (wep) stacks.push(stack(wep, 1, true));
    if (con) stacks.push(stack(con, 5));
    const saved = Array(HOTBAR_SIZE).fill("") as string[];
    if (wep) saved[0] = wep;
    if (con) saved[5] = con;
    const result = reconcileHotbar(saved, stacks);
    const nonEmpty = result.filter(Boolean);
    assert.equal(nonEmpty.length, new Set(nonEmpty).size);
  });
});

/* ------------------------------------------------------------------ */
/*  assignHotbarSlot                                                   */
/* ------------------------------------------------------------------ */

describe("assignHotbarSlot", () => {
  it("returns same reference for out-of-range slot (negative)", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    const wep = findWeaponDef();
    if (!wep) return;
    const result = assignHotbarSlot(base, -1, wep, [stack(wep)]);
    assert.equal(result, base);
  });

  it("returns same reference for slot >= HOTBAR_SIZE", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    const wep = findWeaponDef();
    if (!wep) return;
    const result = assignHotbarSlot(base, HOTBAR_SIZE, wep, [stack(wep)]);
    assert.equal(result, base);
  });

  it("returns same reference for non-integer slot", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    const wep = findWeaponDef();
    if (!wep) return;
    const result = assignHotbarSlot(base, 1.5, wep, [stack(wep)]);
    assert.equal(result, base);
  });

  it("returns same reference for unknown/unusable def", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    const result = assignHotbarSlot(base, 0, "__bogus__", []);
    assert.equal(result, base);
  });

  it("returns same reference when item not owned", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    const wep = findWeaponDef();
    if (!wep) return;
    const result = assignHotbarSlot(base, 0, wep, []); // no stacks
    assert.equal(result, base);
  });

  it("returns same reference when item already in that slot", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    base[2] = wep;
    const result = assignHotbarSlot(base, 2, wep, [stack(wep)]);
    assert.equal(result, base);
  });

  it("moves an item from one slot to another, clearing the old slot", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    base[0] = wep;
    const result = assignHotbarSlot(base, 5, wep, [stack(wep)]);
    assert.notEqual(result, base);
    assert.equal(result[5], wep);
    assert.equal(result[0], "");
  });

  it("result always has HOTBAR_SIZE entries", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const short: string[] = [];
    const result = assignHotbarSlot(short, 0, wep, [stack(wep)]);
    assert.equal(result.length, HOTBAR_SIZE);
  });
});

/* ------------------------------------------------------------------ */
/*  clearHotbarSlot                                                    */
/* ------------------------------------------------------------------ */

describe("clearHotbarSlot", () => {
  it("returns same reference for out-of-range slot", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    assert.equal(clearHotbarSlot(base, -1), base);
    assert.equal(clearHotbarSlot(base, HOTBAR_SIZE), base);
    assert.equal(clearHotbarSlot(base, 0.5), base);
  });

  it("returns same reference when slot is already empty", () => {
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    assert.equal(clearHotbarSlot(base, 0), base);
  });

  it("clears a populated slot", () => {
    const wep = findWeaponDef();
    if (!wep) return;
    const base = Array(HOTBAR_SIZE).fill("") as HotbarAssignment;
    base[3] = wep;
    const result = clearHotbarSlot(base, 3);
    assert.notEqual(result, base);
    assert.equal(result[3], "");
    assert.equal(result.length, HOTBAR_SIZE);
  });
});
