import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  TALENTS,
  TREES,
  TALENT_LEVEL_CAP,
  talentPoints,
  talentSpent,
  talentFree,
  learnTalent,
  cleanTalents,
  talentMods,
  BASE_CRIT,
  CRIT_MUL,
  type Tree,
  type TalentBook,
} from "./talents.ts";

const TREE_KEYS = Object.keys(TREES) as Tree[];

describe("TREES registry", () => {
  it("has at least one tree", () => {
    assert.ok(TREE_KEYS.length > 0);
  });

  it("every tree has non-empty name and sub", () => {
    for (const k of TREE_KEYS) {
      const t = TREES[k];
      assert.ok(t.name.trim().length > 0, `tree ${k} name empty`);
      assert.ok(t.sub.trim().length > 0, `tree ${k} sub empty`);
    }
  });
});

describe("TALENTS registry", () => {
  it("has at least one talent", () => {
    assert.ok(TALENTS.length > 0);
  });

  it("every id is unique", () => {
    const ids = TALENTS.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length, "duplicate talent ids");
  });

  it("every id is a non-empty lowercase string without spaces", () => {
    for (const t of TALENTS) {
      assert.ok(t.id.length > 0, "empty id");
      assert.equal(t.id, t.id.toLowerCase(), `id ${t.id} not lowercase`);
      assert.ok(!/\s/.test(t.id), `id ${t.id} contains whitespace`);
    }
  });

  it("every name is non-empty", () => {
    for (const t of TALENTS) {
      assert.ok(t.name.trim().length > 0, `talent ${t.id} has empty name`);
    }
  });

  it("every tree reference is a valid TREES key", () => {
    for (const t of TALENTS) {
      assert.ok(TREE_KEYS.includes(t.tree), `talent ${t.id} has unknown tree '${t.tree}'`);
    }
  });

  it("every tree has at least one talent", () => {
    for (const k of TREE_KEYS) {
      assert.ok(TALENTS.some((t) => t.tree === k), `tree ${k} has no talents`);
    }
  });

  it("max is a positive finite integer for every talent", () => {
    for (const t of TALENTS) {
      assert.ok(Number.isFinite(t.max) && Number.isInteger(t.max) && t.max > 0, `talent ${t.id} max=${t.max}`);
    }
  });

  it("text returns a non-empty string for every rank 1..max", () => {
    for (const t of TALENTS) {
      for (let r = 1; r <= t.max; r++) {
        const s = t.text(r);
        assert.equal(typeof s, "string", `talent ${t.id} text(${r}) not string`);
        assert.ok(s.trim().length > 0, `talent ${t.id} text(${r}) empty`);
      }
    }
  });

  it("total available ranks exceed TALENT_LEVEL_CAP-1 (more ranks than points)", () => {
    const totalRanks = TALENTS.reduce((s, t) => s + t.max, 0);
    assert.ok(totalRanks > TALENT_LEVEL_CAP - 1, "should have more ranks than max points");
  });
});

describe("constants", () => {
  it("TALENT_LEVEL_CAP is a positive integer", () => {
    assert.ok(Number.isInteger(TALENT_LEVEL_CAP) && TALENT_LEVEL_CAP > 1);
  });

  it("BASE_CRIT is in (0,1)", () => {
    assert.ok(BASE_CRIT > 0 && BASE_CRIT < 1);
  });

  it("CRIT_MUL is greater than 1", () => {
    assert.ok(CRIT_MUL > 1);
  });
});

describe("talentPoints", () => {
  it("returns 0 for level 0 and 1", () => {
    assert.equal(talentPoints(0), 0);
    assert.equal(talentPoints(1), 0);
  });

  it("returns level-1 for levels 2..CAP", () => {
    for (let l = 2; l <= TALENT_LEVEL_CAP; l++) {
      assert.equal(talentPoints(l), l - 1, `level ${l}`);
    }
  });

  it("clamps at CAP-1 for levels above CAP", () => {
    assert.equal(talentPoints(TALENT_LEVEL_CAP + 1), TALENT_LEVEL_CAP - 1);
    assert.equal(talentPoints(TALENT_LEVEL_CAP + 100), TALENT_LEVEL_CAP - 1);
  });

  it("is monotonically non-decreasing from 0 to CAP+5", () => {
    let prev = talentPoints(0);
    for (let l = 1; l <= TALENT_LEVEL_CAP + 5; l++) {
      const cur = talentPoints(l);
      assert.ok(cur >= prev, `decreased at level ${l}`);
      prev = cur;
    }
  });

  it("returns 0 for negative levels", () => {
    assert.equal(talentPoints(-1), 0);
    assert.equal(talentPoints(-100), 0);
  });
});

describe("talentSpent / talentFree", () => {
  it("empty book has 0 spent", () => {
    assert.equal(talentSpent({}), 0);
  });

  it("unknown keys are ignored in spent", () => {
    assert.equal(talentSpent({ bogus: 5 }), 0);
  });

  it("spent clamps each talent to [0, max]", () => {
    const overloaded: TalentBook = {};
    for (const t of TALENTS) overloaded[t.id] = t.max + 10;
    const totalMax = TALENTS.reduce((s, t) => s + t.max, 0);
    assert.equal(talentSpent(overloaded), totalMax);
  });

  it("free equals points minus spent for a valid book", () => {
    const book: TalentBook = { [TALENTS[0].id]: 1 };
    const level = 10;
    assert.equal(talentFree(level, book), talentPoints(level) - talentSpent(book));
  });

  it("free is never negative", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    assert.ok(talentFree(1, full) >= 0);
    assert.ok(talentFree(0, full) >= 0);
  });
});

describe("learnTalent", () => {
  it("adds a rank to a valid talent with free points", () => {
    const book = learnTalent({}, TALENTS[0].id, 5);
    assert.equal(book[TALENTS[0].id], 1);
  });

  it("returns same reference when no free points", () => {
    const book: TalentBook = {};
    const same = learnTalent(book, TALENTS[0].id, 1); // level 1 → 0 points
    assert.equal(same, book);
  });

  it("returns same reference for unknown talent id", () => {
    const book: TalentBook = {};
    const same = learnTalent(book, "nonexistent", 10);
    assert.equal(same, book);
  });

  it("returns same reference when talent already at max", () => {
    const t = TALENTS[0];
    const book: TalentBook = { [t.id]: t.max };
    const same = learnTalent(book, t.id, TALENT_LEVEL_CAP);
    assert.equal(same, book);
  });

  it("does not mutate the original book", () => {
    const book: TalentBook = {};
    learnTalent(book, TALENTS[0].id, 5);
    assert.deepEqual(book, {});
  });
});

describe("cleanTalents", () => {
  it("returns empty book for undefined input", () => {
    assert.deepEqual(cleanTalents(undefined, 10), {});
    // well, it should have no keys with value > 0 at level 10 only if undefined
    // actually undefined means no ranks → empty
  });

  it("returns empty book at level 0 or 1 (no points)", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    assert.deepEqual(cleanTalents(full, 0), {});
    assert.deepEqual(cleanTalents(full, 1), {});
  });

  it("clamps total spent to available points", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    const cleaned = cleanTalents(full, 5);
    assert.ok(talentSpent(cleaned) <= talentPoints(5));
  });

  it("clamps individual ranks to max", () => {
    const over: TalentBook = { [TALENTS[0].id]: TALENTS[0].max + 5 };
    const cleaned = cleanTalents(over, TALENT_LEVEL_CAP);
    assert.ok((cleaned[TALENTS[0].id] ?? 0) <= TALENTS[0].max);
  });

  it("omits zero-rank entries from result", () => {
    const cleaned = cleanTalents({ [TALENTS[0].id]: 0 }, 10);
    assert.equal(cleaned[TALENTS[0].id], undefined);
  });

  it("preserves a valid book unchanged in value", () => {
    const book: TalentBook = { [TALENTS[0].id]: 1 };
    const cleaned = cleanTalents(book, 10);
    assert.equal(cleaned[TALENTS[0].id], 1);
  });
});

describe("talentMods", () => {
  it("returns finite numbers for every field with empty book", () => {
    const m = talentMods({});
    for (const [k, v] of Object.entries(m)) {
      assert.ok(Number.isFinite(v), `mod ${k} not finite`);
    }
  });

  it("returns finite numbers for every field with full book", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    const m = talentMods(full);
    for (const [k, v] of Object.entries(m)) {
      assert.ok(Number.isFinite(v), `mod ${k} not finite`);
    }
  });

  it("base mods (empty book) have expected neutral values", () => {
    const m = talentMods({});
    assert.equal(m.dmg, 1);
    assert.equal(m.crit, BASE_CRIT);
    assert.equal(m.opening, 1);
    assert.equal(m.hp, 0);
    assert.equal(m.blockCost, 1);
    assert.equal(m.riposte, 0);
    assert.equal(m.ember, 1);
    assert.equal(m.mana, 0);
    assert.equal(m.wildfire, 0);
    assert.equal(m.stam, 0);
    assert.equal(m.stamRegen, 1);
    assert.equal(m.rollCost, 1);
    assert.equal(m.killHeal, 0);
  });

  it("multiplier mods stay positive at max ranks", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    const m = talentMods(full);
    assert.ok(m.dmg > 0, "dmg");
    assert.ok(m.blockCost > 0, "blockCost");
    assert.ok(m.ember > 0, "ember");
    assert.ok(m.stamRegen > 0, "stamRegen");
    assert.ok(m.rollCost > 0, "rollCost");
  });

  it("cost-reduction mods stay in (0,1] at max ranks", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    const m = talentMods(full);
    assert.ok(m.blockCost > 0 && m.blockCost <= 1, `blockCost=${m.blockCost}`);
    assert.ok(m.rollCost > 0 && m.rollCost <= 1, `rollCost=${m.rollCost}`);
  });

  it("crit stays in (0,1) at max ranks", () => {
    const full: TalentBook = {};
    for (const t of TALENTS) full[t.id] = t.max;
    const m = talentMods(full);
    assert.ok(m.crit > 0 && m.crit < 1, `crit=${m.crit}`);
  });
});
