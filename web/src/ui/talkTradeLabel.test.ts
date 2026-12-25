import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { talkTradeLabel } from "./talkTradeLabel.ts";

// Barter buttons in a conversation all show the exchange. A short one
// is only disabled, and "not enough materials" was only in the accessible
// name. The button now says it is short, in different words, so the
// accessible name does not repeat itself.

test("a short barter keeps the exchange and says it is short", () => {
  assert.equal(talkTradeLabel("2 Bone → Bandage", false), "2 Bone → Bandage, short on materials");
  assert.equal(talkTradeLabel("3 Wood → 2 Flint", false), "3 Wood → 2 Flint, short on materials");
  assert.equal(talkTradeLabel("  2 Leather → 2 Copper  ", false), "2 Leather → 2 Copper, short on materials");
});

test("a barter the player can make is left exactly as written", () => {
  assert.equal(talkTradeLabel("2 Bone → Bandage", true), "2 Bone → Bandage");
  assert.equal(talkTradeLabel("  2 Stone → 3 Fibre  ", true), "  2 Stone → 3 Fibre  ");
  assert.equal(talkTradeLabel("", true), "");
});

test("a blank short label still says materials are short", () => {
  assert.equal(talkTradeLabel("", false), "Short on materials");
  assert.equal(talkTradeLabel("   ", false), "Short on materials");
  assert.equal(talkTradeLabel("\n", false), "Short on materials");
});

test("only a strict shortfall counts, so a missing flag does not invent one", () => {
  assert.equal(talkTradeLabel("2 Bone → Bandage", undefined as unknown as boolean), "2 Bone → Bandage");
  assert.equal(talkTradeLabel("2 Bone → Bandage", true), "2 Bone → Bandage");
});

test("CapTalk puts that label on the trades the player is shown", () => {
  const src = readFileSync(new URL("./CapTalk.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { talkTradeLabel } from "./talkTradeLabel";'), "talk does not use the trade label");
  assert.equal(src.split("talkTradeLabel(").length - 1, 1, "the label is computed more than once per trade map");
  assert.ok(
    src.includes("trades: next.talk.trades.map((t) => ({ ...t, label: talkTradeLabel(t.label, t.ok) }))"),
    "the shown trades do not use the visible shortfall",
  );
  assert.ok(src.includes("{children(shown)}"), "the player is not shown the labelled trades");
  assert.ok(
    src.includes('<div className="vm-prompt-announcement" aria-live="polite" aria-atomic="true">{capTalkLabel(next.talk)}</div>'),
    "the spoken line was retitled",
  );
  assert.equal(src.includes("aria-label={talkTradeLabel"), false);
  assert.equal(src.includes("title={talkTradeLabel"), false);
});
