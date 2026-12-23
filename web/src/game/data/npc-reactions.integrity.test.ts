import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BOSS_ORDER,
  BOSS_NEWS,
  ROAD_NEWS,
  TROPHY_REMARKS,
  latestBossNews,
  type BossFlag,
} from "./npc-reactions.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BOSS_SET = new Set<string>(BOSS_ORDER);
const MAX_LINE_LEN = 200;
const ID_RE = /^[a-z][a-z0-9_]*$/;

function allDialogueLines(): string[] {
  const lines: string[] = [];
  for (const table of [BOSS_NEWS, ROAD_NEWS]) {
    for (const speaker of Object.keys(table)) {
      for (const line of Object.values(table[speaker])) {
        if (typeof line === "string") lines.push(line);
      }
    }
  }
  return lines;
}

// ---------------------------------------------------------------------------
// BOSS_ORDER
// ---------------------------------------------------------------------------

describe("BOSS_ORDER", () => {
  it("has at least one entry", () => {
    assert.ok(BOSS_ORDER.length > 0);
  });

  it("entries are unique", () => {
    assert.equal(new Set(BOSS_ORDER).size, BOSS_ORDER.length);
  });

  it("every entry is a non-empty string", () => {
    for (const flag of BOSS_ORDER) {
      assert.equal(typeof flag, "string");
      assert.ok(flag.length > 0);
    }
  });
});

// ---------------------------------------------------------------------------
// BOSS_NEWS
// ---------------------------------------------------------------------------

describe("BOSS_NEWS", () => {
  it("every speaker id is a sane non-empty identifier", () => {
    for (const id of Object.keys(BOSS_NEWS)) {
      assert.match(id, ID_RE, `bad speaker id: ${id}`);
    }
  });

  it("every key inside a speaker table is a valid BossFlag", () => {
    for (const [id, table] of Object.entries(BOSS_NEWS)) {
      for (const key of Object.keys(table)) {
        assert.ok(BOSS_SET.has(key), `${id} has unknown flag "${key}"`);
      }
    }
  });

  it("every speaker has a line for every boss flag (full coverage)", () => {
    for (const [id, table] of Object.entries(BOSS_NEWS)) {
      for (const flag of BOSS_ORDER) {
        assert.ok(
          flag in table,
          `${id} is missing a line for "${flag}"`,
        );
      }
    }
  });

  it("all dialogue lines are non-empty trimmed strings of sane length", () => {
    for (const [id, table] of Object.entries(BOSS_NEWS)) {
      for (const [flag, line] of Object.entries(table)) {
        assert.equal(typeof line, "string", `${id}.${flag} is not a string`);
        assert.ok(line!.length > 0, `${id}.${flag} is empty`);
        assert.equal(line, line!.trim(), `${id}.${flag} is not trimmed`);
        assert.ok(line!.length <= MAX_LINE_LEN, `${id}.${flag} exceeds max length`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// ROAD_NEWS
// ---------------------------------------------------------------------------

describe("ROAD_NEWS", () => {
  it("every speaker id is a sane non-empty identifier", () => {
    for (const id of Object.keys(ROAD_NEWS)) {
      assert.match(id, ID_RE, `bad speaker id: ${id}`);
    }
  });

  it("every key inside a speaker table is a valid BossFlag", () => {
    for (const [id, table] of Object.entries(ROAD_NEWS)) {
      for (const key of Object.keys(table)) {
        assert.ok(BOSS_SET.has(key), `${id} has unknown flag "${key}"`);
      }
    }
  });

  it("all dialogue lines are non-empty trimmed strings of sane length", () => {
    for (const [id, table] of Object.entries(ROAD_NEWS)) {
      for (const [flag, line] of Object.entries(table)) {
        assert.equal(typeof line, "string", `${id}.${flag} is not a string`);
        assert.ok(line!.length > 0, `${id}.${flag} is empty`);
        assert.equal(line, line!.trim(), `${id}.${flag} is not trimmed`);
        assert.ok(line!.length <= MAX_LINE_LEN, `${id}.${flag} exceeds max length`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Cross-table checks
// ---------------------------------------------------------------------------

describe("BOSS_NEWS / ROAD_NEWS cross-checks", () => {
  it("speaker ids do not overlap between the two tables", () => {
    const bossIds = new Set(Object.keys(BOSS_NEWS));
    for (const id of Object.keys(ROAD_NEWS)) {
      assert.ok(!bossIds.has(id), `"${id}" appears in both BOSS_NEWS and ROAD_NEWS`);
    }
  });

  it("no duplicate dialogue lines across both tables", () => {
    const lines = allDialogueLines();
    const seen = new Set<string>();
    for (const line of lines) {
      assert.ok(!seen.has(line), `duplicate line: "${line}"`);
      seen.add(line);
    }
  });
});

// ---------------------------------------------------------------------------
// TROPHY_REMARKS
// ---------------------------------------------------------------------------

describe("TROPHY_REMARKS", () => {
  it("every key has the wpn_ prefix and is a sane identifier", () => {
    for (const key of Object.keys(TROPHY_REMARKS)) {
      assert.ok(key.startsWith("wpn_"), `key "${key}" missing wpn_ prefix`);
      assert.match(key, ID_RE, `bad weapon id: ${key}`);
    }
  });

  it("keys are unique (object keys are inherently unique, but verify count)", () => {
    const keys = Object.keys(TROPHY_REMARKS);
    assert.equal(new Set(keys).size, keys.length);
  });

  it("each weapon has at least one non-empty trimmed remark", () => {
    for (const [key, remarks] of Object.entries(TROPHY_REMARKS)) {
      assert.ok(Array.isArray(remarks), `${key} remarks is not an array`);
      assert.ok(remarks.length >= 1, `${key} has no remarks`);
      for (const r of remarks) {
        assert.equal(typeof r, "string");
        assert.ok(r.length > 0, `${key} has an empty remark`);
        assert.equal(r, r.trim(), `${key} has an untrimmed remark`);
      }
    }
  });

  it("no remark is duplicated anywhere across all weapons", () => {
    const seen = new Set<string>();
    for (const [key, remarks] of Object.entries(TROPHY_REMARKS)) {
      for (const r of remarks) {
        assert.ok(!seen.has(r), `duplicate remark in ${key}: "${r}"`);
        seen.add(r);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// latestBossNews behaviour
// ---------------------------------------------------------------------------

describe("latestBossNews", () => {
  const noDone = () => false;
  const allDone = () => true;

  it("returns null when no boss is done", () => {
    assert.equal(latestBossNews("mara", noDone), null);
    assert.equal(latestBossNews("voss", noDone), null);
  });

  it("returns the line for the latest done boss in BOSS_ORDER order", () => {
    // Only cookie done → mara should return cookie line
    const cookieOnly = (f: BossFlag) => f === "cookie";
    const r1 = latestBossNews("mara", cookieOnly);
    assert.ok(r1 !== null);
    assert.equal(r1.flag, "cookie");
    assert.equal(r1.line, BOSS_NEWS.mara.cookie);

    // cookie + bram done → mara should return bram line (later in order)
    const upToBram = (f: BossFlag) => f === "cookie" || f === "bram";
    const r2 = latestBossNews("mara", upToBram);
    assert.ok(r2 !== null);
    assert.equal(r2.flag, "bram");
    assert.equal(r2.line, BOSS_NEWS.mara.bram);

    // all done → mara should return grave_king line
    const r3 = latestBossNews("mara", allDone);
    assert.ok(r3 !== null);
    assert.equal(r3.flag, "grave_king");
    assert.equal(r3.line, BOSS_NEWS.mara.grave_king);
  });

  it("returns null (not an older line) when the speaker has no line for the latest done boss", () => {
    // voss only has boe and grave_king lines; if only cookie is done, no line exists → null
    const cookieOnly = (f: BossFlag) => f === "cookie";
    assert.equal(latestBossNews("voss", cookieOnly), null);

    // voss has boe but not finlay; if finlay is the latest done → null
    const upToFinlay = (f: BossFlag) =>
      f === "cookie" || f === "bram" || f === "boe" || f === "finlay";
    const r = latestBossNews("voss", upToFinlay);
    assert.equal(r, null);
  });

  it("falls back to the villager table for ids matching v followed by digits", () => {
    const r = latestBossNews("v42", allDone);
    assert.ok(r !== null);
    assert.equal(r.flag, "grave_king");
    assert.equal(r.line, BOSS_NEWS.villager.grave_king);

    // v0 should also work
    const r2 = latestBossNews("v0", (f: BossFlag) => f === "cookie");
    assert.ok(r2 !== null);
    assert.equal(r2.flag, "cookie");
    assert.equal(r2.line, BOSS_NEWS.villager.cookie);
  });

  it("works for ROAD_NEWS speakers", () => {
    // phem only has grave_king
    const r = latestBossNews("phem", allDone);
    assert.ok(r !== null);
    assert.equal(r.flag, "grave_king");
    assert.equal(r.line, ROAD_NEWS.phem.grave_king);

    // elspeth has finlay and grave_king; if only finlay done → finlay line
    const upToFinlay = (f: BossFlag) =>
      f === "cookie" || f === "bram" || f === "boe" || f === "finlay";
    const r2 = latestBossNews("elspeth", upToFinlay);
    assert.ok(r2 !== null);
    assert.equal(r2.flag, "finlay");
    assert.equal(r2.line, ROAD_NEWS.elspeth.finlay);
  });

  it("returns null for an unknown speaker id", () => {
    assert.equal(latestBossNews("nobody", allDone), null);
    assert.equal(latestBossNews("", allDone), null);
    assert.equal(latestBossNews("vABC", allDone), null);
  });
});
