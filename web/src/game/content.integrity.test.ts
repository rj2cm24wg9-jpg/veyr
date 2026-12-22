/**
 * Integrity tests for web/src/game/content.ts
 *
 * Uses node:test + node:assert/strict. No DOM, network, timers, or three.js.
 * All assertions pin actual behaviour read from the source code.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SPEEDS,
  LINES,
  MORE_LINES,
  TRADES,
  ITEMS,
  COOKIE_REWARDS,
  WORLD_CODE_ALPHABET,
  BOE_HP,
} from "./content.ts";

// ---------------------------------------------------------------------------
// SPEEDS
// ---------------------------------------------------------------------------
describe("SPEEDS", () => {
  it("has exactly three keys: walk, sprint, cap", () => {
    assert.deepStrictEqual(Object.keys(SPEEDS).sort(), ["cap", "sprint", "walk"]);
  });

  it("walk < sprint (slower pace first)", () => {
    assert.ok(SPEEDS.walk < SPEEDS.sprint, `walk (${SPEEDS.walk}) should be < sprint (${SPEEDS.sprint})`);
  });

  it("sprint < cap", () => {
    assert.ok(SPEEDS.sprint < SPEEDS.cap, `sprint (${SPEEDS.sprint}) should be < cap (${SPEEDS.cap})`);
  });

  it("all values are positive finite numbers", () => {
    for (const [k, v] of Object.entries(SPEEDS)) {
      assert.equal(typeof v, "number", `${k} should be a number`);
      assert.ok(Number.isFinite(v), `${k} should be finite`);
      assert.ok(v > 0, `${k} should be positive`);
    }
  });

  it("pins concrete values: walk=4.2, sprint=6.4, cap=7", () => {
    assert.equal(SPEEDS.walk, 4.2);
    assert.equal(SPEEDS.sprint, 6.4);
    assert.equal(SPEEDS.cap, 7);
  });
});

// ---------------------------------------------------------------------------
// LINES
// ---------------------------------------------------------------------------
describe("LINES", () => {
  it("is a non-empty object", () => {
    assert.ok(Object.keys(LINES).length > 0);
  });

  it("every value is a non-empty string", () => {
    for (const [k, v] of Object.entries(LINES)) {
      assert.equal(typeof v, "string", `LINES.${k} should be a string`);
      assert.ok(v.trim().length > 0, `LINES.${k} should be non-empty`);
    }
  });

  it("every key is a non-empty string", () => {
    for (const k of Object.keys(LINES)) {
      assert.ok(k.trim().length > 0, "key should be non-empty");
    }
  });

  it("contains expected keys (spot-check)", () => {
    const expected = [
      "tanic1", "tanic2", "tanic3", "rhyme", "mara", "penn",
      "vossClosed", "vossOpen", "bramble", "noEdge", "gateShut",
      "gateOpen", "cookieDead", "boeLick", "learned",
    ];
    for (const k of expected) {
      assert.ok(k in LINES, `LINES should contain key "${k}"`);
    }
  });

  it("has exactly 15 entries", () => {
    assert.equal(Object.keys(LINES).length, 15);
  });
});

// ---------------------------------------------------------------------------
// MORE_LINES
// ---------------------------------------------------------------------------
describe("MORE_LINES", () => {
  it("is a non-empty object", () => {
    assert.ok(Object.keys(MORE_LINES).length > 0);
  });

  it("every value is a non-empty array of non-empty strings", () => {
    for (const [k, arr] of Object.entries(MORE_LINES)) {
      assert.ok(Array.isArray(arr), `MORE_LINES.${k} should be an array`);
      assert.ok(arr.length > 0, `MORE_LINES.${k} should be non-empty`);
      for (let i = 0; i < arr.length; i++) {
        assert.equal(typeof arr[i], "string", `MORE_LINES.${k}[${i}] should be a string`);
        assert.ok(arr[i].trim().length > 0, `MORE_LINES.${k}[${i}] should be non-empty`);
      }
    }
  });

  it("every key is a non-empty string", () => {
    for (const k of Object.keys(MORE_LINES)) {
      assert.ok(k.trim().length > 0);
    }
  });

  it("contains expected keys (spot-check)", () => {
    const expected = [
      "tanicHello", "tanicKnife", "tanicAfter", "tanicCookie",
      "mara", "penn", "bramble", "sera", "corrin", "child",
      "childAfter", "villager", "voss", "guard", "guardOpen",
      "haleShut", "haleOpen", "shrine", "gateShut", "gateOpen",
      "noEdge", "horseDoor", "weight",
    ];
    for (const k of expected) {
      assert.ok(k in MORE_LINES, `MORE_LINES should contain key "${k}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// TRADES – referential integrity
// ---------------------------------------------------------------------------
describe("TRADES", () => {
  // Build a Set of known item ids for look-ups
  const itemIds = new Set(Object.keys(ITEMS));

  it("is a non-empty array", () => {
    assert.ok(Array.isArray(TRADES));
    assert.ok(TRADES.length > 0);
  });

  it("every trade has a non-empty string id", () => {
    for (const t of TRADES) {
      assert.equal(typeof t.id, "string");
      assert.ok(t.id.trim().length > 0);
    }
  });

  it("trade ids are unique", () => {
    const ids = TRADES.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length, "duplicate trade ids found");
  });

  it("trade labels are unique", () => {
    const labels = TRADES.map((t) => t.label);
    assert.equal(new Set(labels).size, labels.length, "duplicate trade labels found");
  });

  it("every trade label is a non-empty string", () => {
    for (const t of TRADES) {
      assert.equal(typeof t.label, "string");
      assert.ok(t.label.trim().length > 0, `trade ${t.id} label should be non-empty`);
    }
  });

  it("every trade.give item id exists in ITEMS", () => {
    for (const t of TRADES) {
      assert.ok(Array.isArray(t.give), `trade ${t.id} give should be an array`);
      assert.ok(t.give.length > 0, `trade ${t.id} give should be non-empty`);
      for (const g of t.give) {
        assert.ok(itemIds.has(g.id), `trade ${t.id} give id "${g.id}" not found in ITEMS`);
      }
    }
  });

  it("every trade.get item id exists in ITEMS", () => {
    for (const t of TRADES) {
      assert.ok(itemIds.has(t.get.id), `trade ${t.id} get id "${t.get.id}" not found in ITEMS`);
    }
  });

  it("every trade.give quantity is a positive integer", () => {
    for (const t of TRADES) {
      for (const g of t.give) {
        assert.ok(Number.isInteger(g.n) && g.n > 0, `trade ${t.id} give "${g.id}" n=${g.n} should be positive int`);
      }
    }
  });

  it("every trade.get quantity is a positive integer", () => {
    for (const t of TRADES) {
      assert.ok(
        Number.isInteger(t.get.n) && t.get.n > 0,
        `trade ${t.id} get "${t.get.id}" n=${t.get.n} should be positive int`,
      );
    }
  });

  it("pins the number of trades at 4", () => {
    assert.equal(TRADES.length, 4);
  });
});

// ---------------------------------------------------------------------------
// COOKIE_REWARDS
// ---------------------------------------------------------------------------
describe("COOKIE_REWARDS", () => {
  const itemIds = new Set(Object.keys(ITEMS));

  it("is a non-empty array", () => {
    assert.ok(Array.isArray(COOKIE_REWARDS));
    assert.ok(COOKIE_REWARDS.length > 0);
  });

  it("every reward id exists in ITEMS", () => {
    for (const id of COOKIE_REWARDS) {
      assert.ok(itemIds.has(id), `COOKIE_REWARDS id "${id}" not found in ITEMS`);
    }
  });

  it("every entry is a non-empty string", () => {
    for (const id of COOKIE_REWARDS) {
      assert.equal(typeof id, "string");
      assert.ok(id.trim().length > 0);
    }
  });

  it("reward ids are unique", () => {
    assert.equal(new Set(COOKIE_REWARDS).size, COOKIE_REWARDS.length);
  });

  it("pins exactly 3 rewards", () => {
    assert.equal(COOKIE_REWARDS.length, 3);
  });

  it("pins expected reward ids", () => {
    assert.deepStrictEqual(COOKIE_REWARDS, [
      "wpn_cookie_blade",
      "wpn_cookie_pick",
      "key_cookie_core",
    ]);
  });
});

// ---------------------------------------------------------------------------
// WORLD_CODE_ALPHABET
// ---------------------------------------------------------------------------
describe("WORLD_CODE_ALPHABET", () => {
  it("is a non-empty string", () => {
    assert.equal(typeof WORLD_CODE_ALPHABET, "string");
    assert.ok(WORLD_CODE_ALPHABET.length > 0);
  });

  it("contains only uppercase letters and digits", () => {
    assert.match(WORLD_CODE_ALPHABET, /^[A-Z0-9]+$/);
  });

  it("has no duplicate characters", () => {
    const chars = [...WORLD_CODE_ALPHABET];
    assert.equal(new Set(chars).size, chars.length, "duplicate characters in WORLD_CODE_ALPHABET");
  });

  it("excludes ambiguous characters: 0, O, 1, I", () => {
    for (const ch of ["0", "O", "1", "I"]) {
      assert.ok(
        !WORLD_CODE_ALPHABET.includes(ch),
        `WORLD_CODE_ALPHABET should not contain ambiguous char "${ch}"`,
      );
    }
  });

  it("pins the alphabet string", () => {
    assert.equal(WORLD_CODE_ALPHABET, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
  });

  it("has length 32", () => {
    assert.equal(WORLD_CODE_ALPHABET.length, 32);
  });
});

// ---------------------------------------------------------------------------
// BOE_HP
// ---------------------------------------------------------------------------
describe("BOE_HP", () => {
  it("is a positive finite number", () => {
    assert.equal(typeof BOE_HP, "number");
    assert.ok(Number.isFinite(BOE_HP));
    assert.ok(BOE_HP > 0);
  });

  it("is an integer", () => {
    assert.ok(Number.isInteger(BOE_HP));
  });

  it("pins value at 120", () => {
    assert.equal(BOE_HP, 120);
  });
});
