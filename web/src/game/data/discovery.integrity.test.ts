import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  SURVEY_SIZE,
  decodeSurvey,
  encodeSurvey,
  cellRevealed,
  exploredPercent,
  pointRevealed,
  revealSurvey,
  type Discovery,
} from "./discovery.ts";
import { ZONES, type ZoneId } from "./zones.ts";

const BYTE_COUNT = (SURVEY_SIZE ** 2) / 8;
const HEX_LEN = BYTE_COUNT * 2;
const zoneIds = Object.keys(ZONES) as ZoneId[];
const ZONE = zoneIds[0];
const BOUNDS = ZONES[ZONE].bounds;

describe("SURVEY_SIZE", () => {
  test("is a sane positive integer", () => {
    assert.equal(typeof SURVEY_SIZE, "number");
    assert.ok(Number.isInteger(SURVEY_SIZE));
    assert.ok(SURVEY_SIZE > 0);
    assert.ok(SURVEY_SIZE <= 256);
  });
});

describe("decodeSurvey", () => {
  test("returns correct byte length", () => {
    assert.equal(decodeSurvey(undefined).length, BYTE_COUNT);
    assert.equal(decodeSurvey("").length, BYTE_COUNT);
  });

  test("returns zeros for undefined", () => {
    const b = decodeSurvey(undefined);
    assert.ok(b.every((v) => v === 0));
  });

  test("returns zeros for empty string", () => {
    assert.ok(decodeSurvey("").every((v) => v === 0));
  });

  test("returns zeros for wrong-length hex", () => {
    assert.ok(decodeSurvey("ab").every((v) => v === 0));
    assert.ok(decodeSurvey("a".repeat(HEX_LEN + 2)).every((v) => v === 0));
  });

  test("returns zeros for non-hex of correct length", () => {
    const bad = "g".repeat(HEX_LEN);
    assert.ok(decodeSurvey(bad).every((v) => v === 0));
  });
});

describe("encode/decode round-trip", () => {
  test("preserves arbitrary bytes", () => {
    const src = new Uint8Array(BYTE_COUNT);
    for (let i = 0; i < BYTE_COUNT; i++) src[i] = i & 0xff;
    const hex = encodeSurvey(src);
    assert.equal(typeof hex, "string");
    assert.equal(hex.length, HEX_LEN);
    assert.equal(hex, hex.toLowerCase());
    assert.ok(/^[0-9a-f]+$/.test(hex));
    const decoded = decodeSurvey(hex);
    assert.deepEqual(decoded, src);
  });

  test("round-trips all-zero and all-ones", () => {
    const zeros = new Uint8Array(BYTE_COUNT);
    assert.deepEqual(decodeSurvey(encodeSurvey(zeros)), zeros);
    const ones = new Uint8Array(BYTE_COUNT).fill(0xff);
    assert.deepEqual(decodeSurvey(encodeSurvey(ones)), ones);
  });
});

describe("cellRevealed", () => {
  test("respects set bits", () => {
    const bytes = new Uint8Array(BYTE_COUNT);
    assert.equal(cellRevealed(bytes, 0, 0), false);
    bytes[0] = 1; // bit 0 → col 0, row 0
    assert.equal(cellRevealed(bytes, 0, 0), true);
    assert.equal(cellRevealed(bytes, 1, 0), false);
  });

  test("returns false out of bounds on all sides", () => {
    const bytes = new Uint8Array(BYTE_COUNT).fill(0xff);
    assert.equal(cellRevealed(bytes, -1, 0), false);
    assert.equal(cellRevealed(bytes, 0, -1), false);
    assert.equal(cellRevealed(bytes, SURVEY_SIZE, 0), false);
    assert.equal(cellRevealed(bytes, 0, SURVEY_SIZE), false);
  });
});

describe("exploredPercent", () => {
  test("is 0 for empty", () => {
    assert.equal(exploredPercent(new Uint8Array(BYTE_COUNT)), 0);
  });

  test("is 100 for all-ones", () => {
    assert.equal(exploredPercent(new Uint8Array(BYTE_COUNT).fill(0xff)), 100);
  });

  test("is sane and in range for partial", () => {
    const bytes = new Uint8Array(BYTE_COUNT);
    bytes.fill(0xff, 0, BYTE_COUNT / 2); // half the cells; a single byte floors to 0%
    const pct = exploredPercent(bytes);
    assert.ok(pct >= 0 && pct <= 100);
    assert.ok(pct > 0);
    assert.ok(pct < 100);
  });

  test("is monotonic-ish as bits increase", () => {
    const bytes = new Uint8Array(BYTE_COUNT);
    let prev = 0;
    for (let i = 0; i < BYTE_COUNT; i++) {
      bytes[i] = 0xff;
      const cur = exploredPercent(bytes);
      assert.ok(cur >= prev);
      prev = cur;
    }
  });
});

describe("pointRevealed", () => {
  const b = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };

  test("returns false outside bounds", () => {
    const bytes = new Uint8Array(BYTE_COUNT).fill(0xff);
    assert.equal(pointRevealed(bytes, b, -1, 50), false);
    assert.equal(pointRevealed(bytes, b, 101, 50), false);
    assert.equal(pointRevealed(bytes, b, 50, -1), false);
    assert.equal(pointRevealed(bytes, b, 50, 101), false);
  });

  test("returns true inside when all revealed", () => {
    const bytes = new Uint8Array(BYTE_COUNT).fill(0xff);
    assert.equal(pointRevealed(bytes, b, 50, 50), true);
  });

  test("returns false inside when none revealed", () => {
    const bytes = new Uint8Array(BYTE_COUNT);
    assert.equal(pointRevealed(bytes, b, 50, 50), false);
  });
});

describe("revealSurvey", () => {
  test("reveals at least the own cell and returns true", () => {
    const survey: Discovery = {};
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    const result = revealSurvey(survey, ZONE, cx, cz, 26);
    assert.equal(result, true);
    assert.ok(survey[ZONE] !== undefined);
    const bytes = decodeSurvey(survey[ZONE]);
    assert.ok(exploredPercent(bytes) > 0);
  });

  test("returns false on identical repeat without changing encoded string", () => {
    const survey: Discovery = {};
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    revealSurvey(survey, ZONE, cx, cz, 26);
    const snap = survey[ZONE];
    const again = revealSurvey(survey, ZONE, cx, cz, 26);
    assert.equal(again, false);
    assert.equal(survey[ZONE], snap);
  });

  test("encoded value is valid hex of expected length", () => {
    const survey: Discovery = {};
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    revealSurvey(survey, ZONE, cx, cz, 26);
    const hex = survey[ZONE]!;
    assert.equal(hex.length, HEX_LEN);
    assert.ok(/^[0-9a-f]+$/.test(hex));
  });

  test("NaN position returns false and does not mutate", () => {
    const survey: Discovery = {};
    assert.equal(revealSurvey(survey, ZONE, NaN, 0, 26), false);
    assert.equal(survey[ZONE], undefined);
    assert.equal(revealSurvey(survey, ZONE, 0, NaN, 26), false);
    assert.equal(survey[ZONE], undefined);
  });

  test("negative radius returns false and does not mutate", () => {
    const survey: Discovery = {};
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    assert.equal(revealSurvey(survey, ZONE, cx, cz, -1), false);
    assert.equal(survey[ZONE], undefined);
  });
});
