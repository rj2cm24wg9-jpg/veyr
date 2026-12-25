import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chestTransferTitle } from "./chestTransferTitle.ts";

// Chest rows show the item and a stored count, but the buttons had a
// name and no title, so a mouse hover said nothing about the transfer.

test("withdraw names the item and how many are stored", () => {
  assert.equal(chestTransferTitle({ action: "withdraw", name: "Oak", n: 3, busy: false }), "Take Oak, 3 stored");
  assert.equal(chestTransferTitle({ action: "withdraw", name: "Bandage", n: 1, busy: false }), "Take Bandage, 1 stored");
  assert.equal(chestTransferTitle({ action: "withdraw", name: "Iron Sword", n: 12, busy: false }), "Take Iron Sword, 12 stored");
});

test("deposit names the item to store", () => {
  assert.equal(chestTransferTitle({ action: "deposit", name: "Oak", busy: false }), "Store Oak");
  assert.equal(chestTransferTitle({ action: "deposit", name: "Iron Sword", busy: false }), "Store Iron Sword");
});

test("a busy chest says so on withdraw and deposit", () => {
  assert.equal(chestTransferTitle({ action: "withdraw", name: "Oak", n: 3, busy: true }), "Take Oak, 3 stored, busy");
  assert.equal(chestTransferTitle({ action: "withdraw", name: "Bandage", n: 1, busy: true }), "Take Bandage, 1 stored, busy");
  assert.equal(chestTransferTitle({ action: "deposit", name: "Oak", busy: true }), "Store Oak, busy");
  assert.equal(chestTransferTitle({ action: "deposit", name: "Iron Sword", busy: true }), "Store Iron Sword, busy");
});

test("withdraw and deposit buttons share one title for the tooltip and the name", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { chestTransferTitle } from "./chestTransferTitle";'), "chest does not use the title helper");
  assert.equal(src.split('const label = chestTransferTitle({ action: "withdraw", name, n, busy });').length - 1, 1, "withdraw title is not computed once");
  // A full chest appends ", chest full" on that same string, so the tooltip still matches the name.
  assert.equal(src.split('const label = `${chestTransferTitle({ action: "deposit", name, busy })}${depositSuffix}`;').length - 1, 1, "deposit title is not computed once");
  assert.ok(
    src.includes('onClick={() => api.chest("withdraw", id)} aria-label={label} title={label}'),
    "withdraw tooltip does not match its name",
  );
  assert.ok(
    src.includes('onClick={() => api.chest("deposit", id)} aria-label={label} title={label}'),
    "deposit tooltip does not match its name",
  );
  assert.ok(src.includes("{name} <span>×{n} ↗</span>"), "withdraw button no longer shows the stored count");
  assert.ok(src.includes("{name}<span>↙</span>"), "deposit button text changed");
});
