import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { clockLabel } from "./hudClock.ts";

describe("clockLabel", () => {
  // ── Midnight ──────────────────────────────────────────────
  it("midnight (hour 0) formats as 00:00", () => {
    assert.equal(clockLabel(0), "00:00");
  });

  it("hour 24 wraps to 00:00", () => {
    assert.equal(clockLabel(24), "00:00");
  });

  // ── Noon ──────────────────────────────────────────────────
  it("noon (hour 12) formats as 12:00", () => {
    assert.equal(clockLabel(12), "12:00");
  });

  // ── Zero-padding ──────────────────────────────────────────
  it("hour 1 pads to 01:00", () => {
    assert.equal(clockLabel(1), "01:00");
  });

  it("hour 9.5 pads hours and shows 09:30", () => {
    assert.equal(clockLabel(9.5), "09:30");
  });

  it("hour 0.15 pads both fields → 00:08", () => {
    // ((0.15 % 24) + 24) % 24 is fractionally under 0.15 in float, so minutes floor to 8
    assert.equal(clockLabel(0.15), "00:08");
  });

  // ── Fractional hours / minute flooring ────────────────────
  it("fractional hour 6.999 floors minutes to 59", () => {
    // (6.999 % 24 + 24) % 24 = 6.999 → 6.999 * 60 = 419.94 → floor = 419
    // 419 / 60 = 6, 419 % 60 = 59
    assert.equal(clockLabel(6.999), "06:59");
  });

  it("fractional hour 23.999 floors to 23:59", () => {
    // 23.999 * 60 = 1439.94 → floor = 1439 → 23:59
    assert.equal(clockLabel(23.999), "23:59");
  });

  it("fractional hour 12.25 gives 12:15", () => {
    assert.equal(clockLabel(12.25), "12:15");
  });

  it("fractional hour 12.5 gives 12:30", () => {
    assert.equal(clockLabel(12.5), "12:30");
  });

  it("fractional hour 12.75 gives 12:45", () => {
    assert.equal(clockLabel(12.75), "12:45");
  });

  // ── Hour wraparound beyond 24 ────────────────────────────
  it("hour 25 wraps to 01:00", () => {
    assert.equal(clockLabel(25), "01:00");
  });

  it("hour 48 wraps to 00:00", () => {
    assert.equal(clockLabel(48), "00:00");
  });

  it("hour 30.5 wraps to 06:30", () => {
    // (30.5 % 24 + 24) % 24 = 6.5 → 6.5 * 60 = 390 → 06:30
    assert.equal(clockLabel(30.5), "06:30");
  });

  // ── Negative hours ────────────────────────────────────────
  it("hour -1 wraps to 23:00", () => {
    // (-1 % 24 + 24) % 24 = (-1 + 24) % 24 = 23
    assert.equal(clockLabel(-1), "23:00");
  });

  it("hour -0.5 wraps to 23:30", () => {
    // (-0.5 % 24 + 24) % 24 = 23.5 → 23.5 * 60 = 1410 → 23:30
    assert.equal(clockLabel(-0.5), "23:30");
  });

  it("hour -24 wraps to 00:00", () => {
    assert.equal(clockLabel(-24), "00:00");
  });

  it("hour -25 wraps to 23:00", () => {
    // (-25 % 24 + 24) % 24 = (-1 + 24) % 24 = 23
    assert.equal(clockLabel(-25), "23:00");
  });

  // ── Day label present ─────────────────────────────────────
  it("includes day label when day > 0", () => {
    assert.equal(clockLabel(8, 1), "Day 1 \u2013 08:00");
  });

  it("includes day label for large day number", () => {
    assert.equal(clockLabel(15.5, 42), "Day 42 \u2013 15:30");
  });

  // ── Day label absent (undefined) ──────────────────────────
  it("omits day label when day is undefined", () => {
    assert.equal(clockLabel(5), "05:00");
  });

  // ── Day zero → no label ───────────────────────────────────
  it("omits day label when day is 0 (falsy)", () => {
    assert.equal(clockLabel(14, 0), "14:00");
  });

  // ── Negative day → no label ───────────────────────────────
  it("omits day label when day is negative", () => {
    assert.equal(clockLabel(7, -1), "07:00");
  });

  // ── En-dash format ────────────────────────────────────────
  it("uses an en-dash (U+2013), not a hyphen", () => {
    const result = clockLabel(0, 1);
    assert.ok(result.includes("\u2013"), "expected en-dash U+2013");
    assert.ok(!result.includes(" - "), "should not contain spaced hyphen");
  });

  it("en-dash is surrounded by spaces: ' – '", () => {
    const result = clockLabel(12, 3);
    assert.ok(result.includes(" \u2013 "), "expected space-endash-space");
  });

  // ── Full format snapshot ──────────────────────────────────
  it("matches exact format 'Day N – HH:MM'", () => {
    assert.equal(clockLabel(17.7, 3), "Day 3 \u2013 17:42");
  });

  // ── Day 1 boundary with midnight ─────────────────────────
  it("day 1 at midnight gives 'Day 1 – 00:00'", () => {
    assert.equal(clockLabel(0, 1), "Day 1 \u2013 00:00");
  });
});
