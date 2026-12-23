import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { REALM_API } from "./api.ts";

describe("REALM_API", () => {
  // --- Basic structure ---

  it("is an array", () => {
    assert.ok(Array.isArray(REALM_API));
  });

  it("is non-empty", () => {
    assert.ok(REALM_API.length > 0);
  });

  it("has the exact expected length", () => {
    assert.equal(REALM_API.length, 61);
  });

  it("contains only strings", () => {
    for (const entry of REALM_API) {
      assert.equal(typeof entry, "string");
    }
  });

  // --- Naming conventions ---

  it("every entry starts with vm_ prefix", () => {
    for (const entry of REALM_API) {
      assert.ok(entry.startsWith("vm_"), `"${entry}" does not start with vm_`);
    }
  });

  it("every entry matches lowercase snake_case pattern", () => {
    const pattern = /^vm_[a-z][a-z0-9]*(?:_[a-z][a-z0-9]*)*$/;
    for (const entry of REALM_API) {
      assert.match(entry, pattern, `"${entry}" does not match snake_case`);
    }
  });

  it("no entry contains uppercase letters", () => {
    for (const entry of REALM_API) {
      assert.equal(entry, entry.toLowerCase(), `"${entry}" has uppercase`);
    }
  });

  // --- Whitespace / formatting ---

  it("no entry has leading whitespace", () => {
    for (const entry of REALM_API) {
      assert.equal(entry, entry.trimStart(), `"${entry}" has leading whitespace`);
    }
  });

  it("no entry has trailing whitespace", () => {
    for (const entry of REALM_API) {
      assert.equal(entry, entry.trimEnd(), `"${entry}" has trailing whitespace`);
    }
  });

  it("no entry contains internal whitespace", () => {
    for (const entry of REALM_API) {
      assert.ok(!/\s/.test(entry), `"${entry}" contains whitespace`);
    }
  });

  it("no entry is an empty string", () => {
    for (const entry of REALM_API) {
      assert.ok(entry.length > 0);
    }
  });

  // --- Uniqueness ---

  it("has no duplicate entries", () => {
    const seen = new Set<string>();
    for (const entry of REALM_API) {
      assert.ok(!seen.has(entry), `duplicate entry: "${entry}"`);
      seen.add(entry);
    }
  });

  it("Set size equals array length", () => {
    assert.equal(new Set(REALM_API).size, REALM_API.length);
  });

  // --- Known core entries present ---

  const coreEntries = [
    "vm_register",
    "vm_profile",
    "vm_create_character",
    "vm_delete_character",
    "vm_character",
    "vm_create_world",
    "vm_join",
    "vm_enter",
    "vm_heartbeat",
    "vm_leave",
    "vm_gather",
    "vm_craft",
    "vm_equip",
    "vm_use",
    "vm_trade",
    "vm_loot",
    "vm_died",
    "vm_rest",
    "vm_delete_world",
    "vm_quest",
    "vm_buy",
    "vm_sell",
    "vm_travel",
    "vm_content",
    "vm_drop",
    "vm_pickup",
    "vm_talent",
  ];

  for (const name of coreEntries) {
    it(`includes core entry "${name}"`, () => {
      assert.ok(REALM_API.includes(name), `missing core entry: "${name}"`);
    });
  }

  // --- Exchange subsystem entries ---

  it("includes all vm_xchg_ entries", () => {
    const expected = ["vm_xchg_open", "vm_xchg_offer", "vm_xchg_accept", "vm_xchg_cancel", "vm_xchg_status"];
    for (const name of expected) {
      assert.ok(REALM_API.includes(name), `missing exchange entry: "${name}"`);
    }
  });

  // --- Boss subsystem entries ---

  it("includes boss-related entries", () => {
    const expected = ["vm_boss_hit", "vm_boss_reset", "vm_boss_rules"];
    for (const name of expected) {
      assert.ok(REALM_API.includes(name), `missing boss entry: "${name}"`);
    }
  });

  // --- Mob/encounter subsystem entries ---

  it("includes mob-related entries", () => {
    const expected = ["vm_mob_engage", "vm_mob_killed", "vm_mob_reward", "vm_encounter_join"];
    for (const name of expected) {
      assert.ok(REALM_API.includes(name), `missing mob entry: "${name}"`);
    }
  });

  // --- Revive subsystem entries ---

  it("includes revive-related entries", () => {
    const expected = ["vm_down", "vm_revive_start", "vm_revive_finish", "vm_revive_cancel", "vm_down_status"];
    for (const name of expected) {
      assert.ok(REALM_API.includes(name), `missing revive entry: "${name}"`);
    }
  });

  // --- Flag entries ---

  it("includes all flag entries", () => {
    const expected = ["vm_world_flag", "vm_char_flag", "vm_member_flag"];
    for (const name of expected) {
      assert.ok(REALM_API.includes(name), `missing flag entry: "${name}"`);
    }
  });

  // --- Misc specific entries ---

  it("includes import_character", () => {
    assert.ok(REALM_API.includes("vm_import_character"));
  });

  it("includes vm_kick", () => {
    assert.ok(REALM_API.includes("vm_kick"));
  });

  it("includes vm_leave_world", () => {
    assert.ok(REALM_API.includes("vm_leave_world"));
  });

  it("includes vm_peer_sessions", () => {
    assert.ok(REALM_API.includes("vm_peer_sessions"));
  });

  it("includes vm_parry", () => {
    assert.ok(REALM_API.includes("vm_parry"));
  });

  it("includes vm_ground_near", () => {
    assert.ok(REALM_API.includes("vm_ground_near"));
  });

  it("includes vm_mark_note", () => {
    assert.ok(REALM_API.includes("vm_mark_note"));
  });

  it("includes vm_progress_sync", () => {
    assert.ok(REALM_API.includes("vm_progress_sync"));
  });

  it("includes vm_quest_sync", () => {
    assert.ok(REALM_API.includes("vm_quest_sync"));
  });

  it("includes vm_shrine_rest", () => {
    assert.ok(REALM_API.includes("vm_shrine_rest"));
  });

  it("includes vm_enchant", () => {
    assert.ok(REALM_API.includes("vm_enchant"));
  });

  it("includes vm_mine", () => {
    assert.ok(REALM_API.includes("vm_mine"));
  });

  it("includes vm_claim_runner", () => {
    assert.ok(REALM_API.includes("vm_claim_runner"));
  });

  // --- Minimum length per entry ---

  it("every entry is at least 4 characters (vm_X)", () => {
    for (const entry of REALM_API) {
      assert.ok(entry.length >= 4, `"${entry}" is too short`);
    }
  });

  // --- Frozen / immutable shape ---

  it("is exported as a plain array (not frozen at module level)", () => {
    // Pin actual behaviour: the source exports a mutable array literal
    assert.equal(Object.isFrozen(REALM_API), false);
  });
});
