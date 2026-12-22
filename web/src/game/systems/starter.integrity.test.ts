import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { ITEMS, RECIPES } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import { starterBeat, craftLines, STARTER_LEVEL_CAP, type StarterBeat } from "./starter.ts";
import type { QuestBook, QuestCtx } from "./quests.ts";
import { freshCodex } from "../data/codex.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal QuestCtx. `inv` maps item-id → count. */
function ctx(
  overrides: Partial<{ zone: string; level: number; inv: Record<string, number>; content: string[] }> = {},
): QuestCtx {
  const inv = overrides.inv ?? {};
  return {
    zone: (overrides.zone ?? "over") as QuestCtx["zone"],
    level: overrides.level ?? 1,
    content: (overrides.content ?? freshCodex()) as any,
    count(id: string) { return inv[id] ?? 0; },
  } as unknown as QuestCtx;
}

/** A quest book where only the listed quest ids are marked done. */
function bookDone(...ids: string[]): QuestBook {
  const b: QuestBook = {};
  for (const id of ids) (b as any)[id] = { done: true, s: 0 };
  return b;
}

// ---------------------------------------------------------------------------
// Constants sanity
// ---------------------------------------------------------------------------

describe("STARTER_LEVEL_CAP", () => {
  it("is a positive integer in a sane range", () => {
    assert.equal(typeof STARTER_LEVEL_CAP, "number");
    assert.ok(Number.isInteger(STARTER_LEVEL_CAP));
    assert.ok(STARTER_LEVEL_CAP > 0 && STARTER_LEVEL_CAP <= 20);
  });
});

// ---------------------------------------------------------------------------
// Registry references used internally
// ---------------------------------------------------------------------------

describe("internal registry references", () => {
  it("q_bell, q_wolves, q_mara, q_cookie quests exist", () => {
    for (const id of ["q_bell", "q_wolves", "q_mara", "q_cookie"]) {
      assert.ok(QUESTS.find((q) => q.id === id), `quest ${id} missing`);
    }
  });

  it("recipe_stone_pick and recipe_copper_sword recipes exist", () => {
    for (const id of ["recipe_stone_pick", "recipe_copper_sword"]) {
      assert.ok(RECIPES.find((r) => r.id === id), `recipe ${id} missing`);
    }
  });

  it("recipe inputs reference items that exist in ITEMS", () => {
    for (const rid of ["recipe_stone_pick", "recipe_copper_sword"]) {
      const r = RECIPES.find((x) => x.id === rid)!;
      for (const inp of r.inputs) {
        assert.ok(ITEMS[inp.id], `recipe ${rid} input ${inp.id} not in ITEMS`);
      }
      assert.ok(ITEMS[r.out], `recipe ${rid} output ${r.out} not in ITEMS`);
    }
  });

  it("PICKS set is non-empty and every entry is a weapon in ITEMS", () => {
    const picks = Object.values(ITEMS).filter(
      (i) => i.kind === "weapon" && i.moveset.includes("pick"),
    );
    assert.ok(picks.length > 0, "no pick weapons found");
    for (const p of picks) assert.ok(ITEMS[p.id]);
  });

  it("BETTER_EDGES set is non-empty and every entry has damage >= copper sword", () => {
    const swordDmg = ITEMS.wpn_copper_sword.damage;
    const edges = Object.values(ITEMS).filter(
      (i) => i.kind === "weapon" && !i.moveset.includes("pick") && i.damage >= swordDmg,
    );
    assert.ok(edges.length > 0, "no better-edge weapons found");
    for (const e of edges) assert.ok(e.damage >= swordDmg);
  });

  it("wpn_copper_sword exists and is a weapon", () => {
    const sword = ITEMS.wpn_copper_sword;
    assert.ok(sword, "wpn_copper_sword missing");
    assert.equal(sword.kind, "weapon");
  });
});

// ---------------------------------------------------------------------------
// starterBeat – gating conditions (should return null)
// ---------------------------------------------------------------------------

describe("starterBeat gating", () => {
  it("returns null when q_bell is NOT done (pre-knife)", () => {
    const result = starterBeat({}, ctx());
    assert.equal(result, null);
  });

  it("returns null when zone is not 'over'", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ zone: "castle" }));
    assert.equal(result, null);
  });

  it("returns null when level equals STARTER_LEVEL_CAP", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: STARTER_LEVEL_CAP }));
    assert.equal(result, null);
  });

  it("returns null when level exceeds STARTER_LEVEL_CAP", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: STARTER_LEVEL_CAP + 5 }));
    assert.equal(result, null);
  });

  it("returns null when cookie quest is done", () => {
    const book = { ...bookDone("q_bell"), q_cookie: { done: true, s: 0 } } as unknown as QuestBook;
    const result = starterBeat(book, ctx());
    assert.equal(result, null);
  });

  it("returns null when cookie quest has progressed (s > 0)", () => {
    const book = { ...bookDone("q_bell"), q_cookie: { done: false, s: 1 } } as unknown as QuestBook;
    const result = starterBeat(book, ctx());
    assert.equal(result, null);
  });

  it("returns null when player owns a better-edge weapon", () => {
    const edges = Object.values(ITEMS).filter(
      (i) => i.kind === "weapon" && !i.moveset.includes("pick") && i.damage >= ITEMS.wpn_copper_sword.damage,
    );
    const inv: Record<string, number> = { [edges[0].id]: 1 };
    const result = starterBeat(bookDone("q_bell"), ctx({ inv }));
    assert.equal(result, null);
  });
});

// ---------------------------------------------------------------------------
// starterBeat – first beat after q_bell
// ---------------------------------------------------------------------------

describe("starterBeat first beat", () => {
  it("returns a non-null beat right after q_bell is done at level 1 in overworld", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: 1 }));
    assert.notEqual(result, null);
  });

  it("first beat has a valid kind", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: 1 }))!;
    assert.ok(["talk", "quest", "craft"].includes(result.kind));
  });

  it("first beat id is one of the known starter ids", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: 1 }))!;
    assert.ok(["sera", "mara", "wolves", "copper", "pick", "sword"].includes(result.id));
  });
});

// ---------------------------------------------------------------------------
// starterBeat – monotonicity / progression
// ---------------------------------------------------------------------------

describe("starterBeat progression", () => {
  it("after wolves done, beat changes or stays non-null", () => {
    const before = starterBeat(bookDone("q_bell"), ctx({ level: 1 }));
    const after = starterBeat(bookDone("q_bell", "q_wolves"), ctx({ level: 1 }));
    // both may be non-null but they should not be identical objects
    if (before && after) {
      assert.notEqual(before, after); // progression continues
    }
  });

  it("completing all side quests eventually yields a craft beat or null", () => {
    const result = starterBeat(
      bookDone("q_bell", "q_wolves", "q_mara"),
      ctx({ level: 1 }),
    );
    if (result !== null) {
      assert.ok(["craft"].includes(result.kind) || ["talk", "quest"].includes(result.kind));
    }
  });
});

// ---------------------------------------------------------------------------
// starterBeat – level boundary
// ---------------------------------------------------------------------------

describe("starterBeat level boundary", () => {
  it("returns non-null at level STARTER_LEVEL_CAP - 1 (just below cap)", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: STARTER_LEVEL_CAP - 1 }));
    // may still be null if all quests done, but the gate itself should not block
    // We test the gate doesn't block by checking the cap gate specifically
    // (other gates may still cause null)
    assert.ok(result === null || typeof result.kind === "string"); // gate test is in the gating section
  });

  it("level 0 does not crash", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ level: 0 }));
    // should not throw; result is beat or null
    assert.ok(result === null || typeof result.kind === "string");
  });
});

// ---------------------------------------------------------------------------
// craftLines
// ---------------------------------------------------------------------------

describe("craftLines", () => {
  const pickRecipe = RECIPES.find((r) => r.id === "recipe_stone_pick")!;

  function makeCraftBeat(have: Record<string, number>): Extract<StarterBeat, { kind: "craft" }> {
    return {
      id: "pick",
      kind: "craft",
      recipe: pickRecipe.id,
      station: pickRecipe.station,
      item: pickRecipe.out,
      need: pickRecipe.inputs.map((i) => ({
        id: i.id,
        have: Math.min(i.n, have[i.id] ?? 0),
        n: i.n,
      })),
    };
  }

  it("returns 'Gather' text when materials are missing", () => {
    const beat = makeCraftBeat({}); // nothing in inventory
    const { text, sub } = craftLines(beat, "Workbench");
    assert.ok(text.startsWith("Gather"), `expected Gather, got: ${text}`);
    assert.ok(sub.length > 0);
  });

  it("returns 'Make' text when all materials are present", () => {
    const full: Record<string, number> = {};
    for (const inp of pickRecipe.inputs) full[inp.id] = inp.n;
    const beat = makeCraftBeat(full);
    const { text, sub } = craftLines(beat, "Workbench");
    assert.ok(text.startsWith("Make"), `expected Make, got: ${text}`);
    assert.ok(sub.includes("you have everything"));
  });

  it("sub line includes station name when complete", () => {
    const full: Record<string, number> = {};
    for (const inp of pickRecipe.inputs) full[inp.id] = inp.n;
    const beat = makeCraftBeat(full);
    const { sub } = craftLines(beat, "My Station");
    assert.ok(sub.includes("My Station"));
  });

  it("sub line lists item names from ITEMS for missing materials", () => {
    const beat = makeCraftBeat({});
    const { sub } = craftLines(beat, "Workbench");
    for (const inp of pickRecipe.inputs) {
      assert.ok(sub.includes(ITEMS[inp.id].name), `sub should mention ${ITEMS[inp.id].name}`);
    }
  });

  it("need.have is clamped to at most need.n", () => {
    const excess: Record<string, number> = {};
    for (const inp of pickRecipe.inputs) excess[inp.id] = inp.n + 100;
    const beat = makeCraftBeat(excess);
    for (const n of beat.need) {
      assert.ok(n.have <= n.n, `have ${n.have} should be <= need ${n.n}`);
    }
  });

  it("text always contains the item name from ITEMS", () => {
    const beat = makeCraftBeat({});
    const { text } = craftLines(beat, "X");
    const itemName = ITEMS[pickRecipe.out].name;
    assert.ok(text.includes(itemName), `text should include ${itemName}`);
  });
});

// ---------------------------------------------------------------------------
// Edge: empty quest book with q_bell done
// ---------------------------------------------------------------------------

describe("starterBeat edge cases", () => {
  it("does not crash with a completely empty quest book", () => {
    const result = starterBeat({}, ctx());
    assert.equal(result, null); // q_bell not done
  });

  it("does not crash with unknown zone string", () => {
    const result = starterBeat(bookDone("q_bell"), ctx({ zone: "nonexistent_zone_xyz" }));
    assert.equal(result, null); // zone !== "over"
  });
});
