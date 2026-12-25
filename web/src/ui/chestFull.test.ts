import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHEST_FULL_TEXT, CHEST_STACK_MAX, chestFull, depositBlocked, depositLabelSuffix } from "./chestFull.ts";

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

test("the deposit name gains a chest-full suffix only when that deposit is blocked", () => {
  assert.equal(CHEST_FULL_TEXT, "Chest full");
  assert.equal(CHEST_STACK_MAX, 99);
  assert.equal(depositLabelSuffix(true), ", chest full");
  assert.equal(depositLabelSuffix(false), "");
  assert.equal(depositLabelSuffix(true).includes("busy"), false);
});

// A full chest still stacks a kind it already holds, up to 99. The slot
// count alone must not disable that Store button. It disables a kind that
// is not in the chest, and a stack already at 99.
test("a full chest still takes a kind already stacked below 99", () => {
  for (const n of [1, 2, 50, 98, 98.9]) {
    assert.equal(depositBlocked(true, n), false, `stacked ${n} was blocked`);
    assert.equal(depositLabelSuffix(depositBlocked(true, n)), "");
  }
});

test("a full chest refuses a kind that is absent or already stacked to 99", () => {
  assert.equal(depositBlocked(true, undefined), true);
  assert.equal(depositBlocked(true), true);
  assert.equal(depositBlocked(true, 0), true);
  assert.equal(depositBlocked(true, -1), true);
  assert.equal(depositBlocked(true, 99), true);
  assert.equal(depositBlocked(true, 99.0), true);
  assert.equal(depositBlocked(true, 100), true);
  assert.equal(depositBlocked(true, 120), true);
  assert.equal(depositLabelSuffix(depositBlocked(true, undefined)), ", chest full");
  assert.equal(depositLabelSuffix(depositBlocked(true, 99)), ", chest full");
  assert.equal(depositLabelSuffix(depositBlocked(true)), ", chest full");
});

test("a chest with a free slot does not block a deposit here", () => {
  assert.equal(depositBlocked(false, undefined), false);
  assert.equal(depositBlocked(false), false);
  assert.equal(depositBlocked(false, 0), false);
  assert.equal(depositBlocked(false, 1), false);
  assert.equal(depositBlocked(false, 98), false);
  assert.equal(depositBlocked(false, 99), false);
  assert.equal(depositBlocked(false, 100), false);
  assert.equal(depositLabelSuffix(depositBlocked(false, 99)), "");
  assert.equal(depositLabelSuffix(depositBlocked(false, undefined)), "");
});

test("a non-finite stored count is not a stack that can take more", () => {
  assert.equal(depositBlocked(true, Number.NaN), true);
  assert.equal(depositBlocked(true, Number.POSITIVE_INFINITY), true);
  assert.equal(depositBlocked(true, Number.NEGATIVE_INFINITY), true);
  assert.equal(depositBlocked(false, Number.NaN), false);
  assert.equal(depositBlocked(false, Number.POSITIVE_INFINITY), false);
  assert.equal(depositBlocked(false, Number.NEGATIVE_INFINITY), false);
});

test("the chest panel shows Chest full and stops a deposit that cannot stack, and withdraw stays as it was", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  const title = readFileSync(new URL("./chestTransferTitle.ts", import.meta.url), "utf8");
  assert.ok(src.includes('import { CHEST_FULL_TEXT, chestFull, depositBlocked, depositLabelSuffix } from "./chestFull";'), "panel does not use the chest-full helper");
  assert.ok(src.includes("const full = chestFull(stock.length, chest.slots);"), "full is not the stored count against the slot limit");
  assert.equal(src.split("chestFull(").length - 1, 1, "chestFull is called more than once");
  assert.ok(src.includes("const blocked = depositBlocked(full, stock.find((s) => s.id === id)?.n);"), "deposit does not ask whether this kind can still stack");
  assert.equal(src.split("depositBlocked(").length - 1, 1, "depositBlocked is called more than once");
  assert.ok(src.includes("const depositSuffix = depositLabelSuffix(blocked);"), "deposit suffix does not follow the per-kind decision");
  assert.equal(src.split("depositLabelSuffix(").length - 1, 1, "depositLabelSuffix is called more than once");
  assert.equal(src.split("{full && <p>{CHEST_FULL_TEXT}</p>}").length - 1, 2, "Chest full is not shown by the header and the bag");
  assert.ok(src.includes("<h2>{chest.name} <Capacity count={stock.length} limit={chest.slots} unit=\"slots used\" /></h2>{full && <p>{CHEST_FULL_TEXT}</p>}"), "Chest full is not next to the header");
  assert.ok(src.includes('<section aria-label="Bag contents"><h3>In your bag</h3>{full && <p>{CHEST_FULL_TEXT}</p>}'), "Chest full is not in the bag section");
  assert.ok(!src.includes("disabled={busy || full}"), "a full chest still disables every deposit");
  assert.ok(src.includes('disabled={busy || blocked} onClick={() => api.chest("deposit", id)}'), "deposit is not disabled from the per-kind decision");
  // Busy wording lives in the shared title. Chest full is still appended, and that same string is the tooltip.
  assert.ok(title.includes('`Store ${name}${busy ? ", busy" : ""}`'), "deposit name drops the busy wording");
  assert.ok(src.includes('const label = `${chestTransferTitle({ action: "deposit", name, busy })}${depositSuffix}`;'), "deposit name drops the chest-full suffix");
  assert.ok(src.includes('disabled={busy || blocked} onClick={() => api.chest("deposit", id)} aria-label={label} title={label}'), "deposit tooltip drops the chest-full name");
  assert.ok(title.includes('`Take ${name}, ${n} stored${busy ? ", busy" : ""}`'), "withdraw label dropped the stored count or busy wording");
  assert.ok(src.includes('const label = chestTransferTitle({ action: "withdraw", name, n, busy });'), "withdraw does not use the shared title");
  assert.ok(src.includes('disabled={busy} onClick={() => api.chest("withdraw", id)} aria-label={label} title={label}'), "withdraw changed");
});
