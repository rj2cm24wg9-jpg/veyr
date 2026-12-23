/**
 * E02 – Quest integrity tests.
 *
 * Validates referential integrity and data quality for every exported
 * structure in quests.ts against PLAY_ITEMS from items.ts and ZONES from zones.ts.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { QUESTS, QUEST_BY_ID, EDGE_ITEMS } from "./quests.ts";
import type { StepKind } from "./quests.ts";
import { PLAY_ITEMS } from "./items.ts";
import { ZONES } from "./zones.ts";

const VALID_STEP_KINDS: StepKind[] = ["talk", "cflag", "have", "give", "kill", "reach", "flag", "boss", "level"];

// ---------------------------------------------------------------------------
// 1. Quest id uniqueness
// ---------------------------------------------------------------------------

describe("QUESTS id uniqueness", () => {
  it("no duplicate quest ids", () => {
    const seen = new Set<string>();
    for (const q of QUESTS) {
      assert.ok(!seen.has(q.id), `duplicate quest id "${q.id}"`);
      seen.add(q.id);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. QUEST_BY_ID covers exactly QUESTS
// ---------------------------------------------------------------------------

describe("QUEST_BY_ID completeness", () => {
  it("has the same number of entries as QUESTS", () => {
    assert.equal(Object.keys(QUEST_BY_ID).length, QUESTS.length);
  });

  it("every QUESTS entry is in QUEST_BY_ID", () => {
    for (const q of QUESTS) {
      assert.ok(q.id in QUEST_BY_ID, `quest "${q.id}" missing from QUEST_BY_ID`);
      assert.strictEqual(QUEST_BY_ID[q.id], q);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. Non-empty name and giver
// ---------------------------------------------------------------------------

describe("QUESTS name/giver non-empty", () => {
  it("every quest has a non-empty name", () => {
    for (const q of QUESTS) {
      assert.ok(q.name.length > 0, `quest "${q.id}" has empty name`);
    }
  });

  it("every quest has a non-empty giver", () => {
    for (const q of QUESTS) {
      assert.ok(q.giver.length > 0, `quest "${q.id}" has empty giver`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. Level is a non-negative integer
// ---------------------------------------------------------------------------

describe("QUESTS level", () => {
  it("level is a non-negative integer", () => {
    for (const q of QUESTS) {
      assert.ok(
        Number.isInteger(q.level) && q.level >= 0,
        `quest "${q.id}" level ${q.level} is not a non-negative integer`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 5. Requires and excludes reference real quest ids
// ---------------------------------------------------------------------------

describe("QUESTS requires/excludes references", () => {
  it("every requires entry is a real quest id", () => {
    for (const q of QUESTS) {
      for (const req of q.requires) {
        assert.ok(req in QUEST_BY_ID, `quest "${q.id}" requires unknown quest "${req}"`);
      }
    }
  });

  it("no quest requires itself", () => {
    for (const q of QUESTS) {
      assert.ok(!q.requires.includes(q.id), `quest "${q.id}" requires itself`);
    }
  });

  it("every excludes entry is a real quest id", () => {
    for (const q of QUESTS) {
      if (!q.excludes) continue;
      for (const ex of q.excludes) {
        assert.ok(ex in QUEST_BY_ID, `quest "${q.id}" excludes unknown quest "${ex}"`);
      }
    }
  });

  it("no quest both requires and excludes the same id", () => {
    for (const q of QUESTS) {
      if (!q.excludes) continue;
      const reqSet = new Set(q.requires);
      for (const ex of q.excludes) {
        assert.ok(!reqSet.has(ex), `quest "${q.id}" both requires and excludes "${ex}"`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 6. Rewards: xp/crowns non-negative, item ids exist with positive integer counts
// ---------------------------------------------------------------------------

describe("QUESTS rewards", () => {
  it("xp is non-negative", () => {
    for (const q of QUESTS) {
      assert.ok(q.rewards.xp >= 0, `quest "${q.id}" has negative xp ${q.rewards.xp}`);
    }
  });

  it("crowns is non-negative", () => {
    for (const q of QUESTS) {
      assert.ok(q.rewards.crowns >= 0, `quest "${q.id}" has negative crowns ${q.rewards.crowns}`);
    }
  });

  it("every reward item id exists in PLAY_ITEMS with a positive integer count", () => {
    for (const q of QUESTS) {
      for (const [itemId, count] of q.rewards.items) {
        assert.ok(itemId in PLAY_ITEMS, `quest "${q.id}" reward item "${itemId}" not in PLAY_ITEMS`);
        assert.ok(
          Number.isInteger(count) && count > 0,
          `quest "${q.id}" reward item "${itemId}" count ${count} is not a positive integer`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 7. Every quest has at least one step
// ---------------------------------------------------------------------------

describe("QUESTS steps non-empty", () => {
  it("every quest has at least one step", () => {
    for (const q of QUESTS) {
      assert.ok(q.steps.length > 0, `quest "${q.id}" has no steps`);
    }
  });
});

// ---------------------------------------------------------------------------
// 8. Step kinds are valid, text/sub non-empty
// ---------------------------------------------------------------------------

describe("QUESTS step basics", () => {
  it("every step has a valid kind", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        const s = q.steps[i];
        assert.ok(
          VALID_STEP_KINDS.includes(s.k),
          `quest "${q.id}" step ${i} has invalid kind "${s.k}"`,
        );
      }
    }
  });

  it("every step has non-empty text", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        assert.ok(
          q.steps[i].text.length > 0,
          `quest "${q.id}" step ${i} has empty text`,
        );
      }
    }
  });

  it("every step has non-empty sub", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        assert.ok(
          q.steps[i].sub.length > 0,
          `quest "${q.id}" step ${i} has empty sub`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 9. Steps with item reference a real PLAY_ITEMS id (pipe-separated alternatives)
// ---------------------------------------------------------------------------

describe("QUESTS step item references", () => {
  it("every step item (including pipe-separated alternatives) exists in PLAY_ITEMS", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        const s = q.steps[i];
        if (!s.item) continue;
        const ids = s.item.split("|");
        for (const id of ids) {
          assert.ok(
            id in PLAY_ITEMS,
            `quest "${q.id}" step ${i} item "${id}" not in PLAY_ITEMS`,
          );
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 10. Steps with zone reference a real ZoneId
// ---------------------------------------------------------------------------

describe("QUESTS step zone references", () => {
  it("every step zone exists in ZONES", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        const s = q.steps[i];
        if (!s.zone) continue;
        assert.ok(
          s.zone in ZONES,
          `quest "${q.id}" step ${i} zone "${s.zone}" not in ZONES`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 11. Reach steps: finite x/z and positive r when present
// ---------------------------------------------------------------------------

describe("QUESTS reach step coordinates", () => {
  it("reach steps with x/z have finite values", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        const s = q.steps[i];
        if (s.k !== "reach") continue;
        if (s.x !== undefined) {
          assert.ok(Number.isFinite(s.x), `quest "${q.id}" step ${i} x is not finite`);
        }
        if (s.z !== undefined) {
          assert.ok(Number.isFinite(s.z), `quest "${q.id}" step ${i} z is not finite`);
        }
      }
    }
  });

  it("reach steps with r have a positive value", () => {
    for (const q of QUESTS) {
      for (let i = 0; i < q.steps.length; i++) {
        const s = q.steps[i];
        if (s.k !== "reach" || s.r === undefined) continue;
        assert.ok(
          Number.isFinite(s.r) && s.r > 0,
          `quest "${q.id}" step ${i} r ${s.r} is not positive`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 12. EDGE_ITEMS all exist in PLAY_ITEMS and are unique
// ---------------------------------------------------------------------------

describe("EDGE_ITEMS", () => {
  it("every EDGE_ITEMS entry exists in PLAY_ITEMS", () => {
    for (const id of EDGE_ITEMS) {
      assert.ok(id in PLAY_ITEMS, `EDGE_ITEMS entry "${id}" not in PLAY_ITEMS`);
    }
  });

  it("no duplicate EDGE_ITEMS entries", () => {
    const seen = new Set<string>();
    for (const id of EDGE_ITEMS) {
      assert.ok(!seen.has(id), `duplicate EDGE_ITEMS entry "${id}"`);
      seen.add(id);
    }
  });
});

// ---------------------------------------------------------------------------
// 13. Shared quests have no give/have/cflag steps and are not main
// ---------------------------------------------------------------------------

describe("QUESTS shared constraints", () => {
  it("shared quests are not main", () => {
    for (const q of QUESTS) {
      if (!q.shared) continue;
      assert.ok(!q.main, `shared quest "${q.id}" is marked main`);
    }
  });

  it("shared quests have no give, have or cflag steps", () => {
    const forbidden = new Set<string>(["give", "have", "cflag"]);
    for (const q of QUESTS) {
      if (!q.shared) continue;
      for (let i = 0; i < q.steps.length; i++) {
        assert.ok(
          !forbidden.has(q.steps[i].k),
          `shared quest "${q.id}" step ${i} has forbidden kind "${q.steps[i].k}"`,
        );
      }
    }
  });
});
