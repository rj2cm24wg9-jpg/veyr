import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHEST_FULL_TEXT, chestFull, depositLabelSuffix } from "./chestFull.ts";

// The capacity line already said "n / limit". At the limit the bag
// still offered Store, with no reason. Full is count >= limit.

test("a chest is full only once the stored count reaches the slot limit", () => {
  assert.equal(chestFull(0, 16), false);
  assert.equal(chestFull(15, 16), false);
  assert.equal(chestFull(16, 16), true);
  assert.equal(chestFull(17, 16), true);
  assert.equal(chestFull(11, 12), false);
  assert.equal(chestFull(12, 12), true);
  assert.equal(chestFull(32, 32), true);
  assert.equal(chestFull(0, 1), false);
  assert.equal(chestFull(1, 1), true);
});

test("a chest with no positive room is full, and one past the limit stays full", () => {
  assert.equal(chestFull(0, 0), true);
  assert.equal(chestFull(1, 0), true);
  assert.equal(chestFull(0, -1), true);
  assert.equal(chestFull(4, 3), true);
  assert.equal(chestFull(3.0, 3), true);
  assert.equal(chestFull(2.9, 3), false);
});

test("a non-finite count or limit is not full", () => {
  assert.equal(chestFull(Number.NaN, 16), false);
  assert.equal(chestFull(16, Number.NaN), false);
  assert.equal(chestFull(Number.NaN, Number.NaN), false);
  assert.equal(chestFull(Number.POSITIVE_INFINITY, 16), false);
  assert.equal(chestFull(16, Number.POSITIVE_INFINITY), false);
  assert.equal(chestFull(Number.NEGATIVE_INFINITY, 16), false);
  assert.equal(chestFull(16, Number.NEGATIVE_INFINITY), false);
  assert.equal(chestFull(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY), false);
});

test("the deposit name gains a chest-full suffix only when the chest is full", () => {
  assert.equal(CHEST_FULL_TEXT, "Chest full");
  assert.equal(depositLabelSuffix(true), ", chest full");
  assert.equal(depositLabelSuffix(false), "");
  assert.equal(depositLabelSuffix(true).includes("busy"), false);
});

test("the chest panel shows Chest full and stops deposits, and withdraw stays as it was", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { CHEST_FULL_TEXT, chestFull, depositLabelSuffix } from "./chestFull";'), "panel does not use the chest-full helper");
  assert.ok(src.includes("const full = chestFull(stock.length, chest.slots);"), "full is not the stored count against the slot limit");
  assert.ok(src.includes("const depositSuffix = depositLabelSuffix(full);"), "deposit suffix is not computed once");
  assert.equal(src.split("chestFull(").length - 1, 1, "chestFull is called more than once");
  assert.equal(src.split("depositLabelSuffix(").length - 1, 1, "depositLabelSuffix is called more than once");
  assert.equal(src.split("{full && <p>{CHEST_FULL_TEXT}</p>}").length - 1, 2, "Chest full is not shown by the header and the bag");
  assert.ok(src.includes("<h2>{chest.name} <Capacity count={stock.length} limit={chest.slots} unit=\"slots used\" /></h2>{full && <p>{CHEST_FULL_TEXT}</p>}"), "Chest full is not next to the header");
  assert.ok(src.includes('<section aria-label="Bag contents"><h3>In your bag</h3>{full && <p>{CHEST_FULL_TEXT}</p>}'), "Chest full is not in the bag section");
  assert.ok(src.includes('disabled={busy || full} onClick={() => api.chest("deposit", id)}'), "deposit stays enabled when the chest is full");
  assert.ok(src.includes('aria-label={`Store ${name}${busy ? ", busy" : ""}${depositSuffix}`}'), "deposit name drops the busy wording or the chest-full suffix");
  assert.ok(src.includes('disabled={busy} onClick={() => api.chest("withdraw", id)} aria-label={`Take ${name}, ${n} stored${busy ? ", busy" : ""}`}'), "withdraw changed");
});
