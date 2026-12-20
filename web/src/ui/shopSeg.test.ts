import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Shop rows announced bare "Buy"/"Sell"/"All"; the item, price and
// stack count beside them were visual-only. App.tsx is JSX, so pin
// the labels in source.
test("shop buy/sell buttons name item, price and count", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-label={`Buy ${it.name} for ${countLabel(it.price, \"crown\")}"), "buy label hides item/price");
  assert.ok(src.includes("aria-label={`Sell one ${it.name} for ${countLabel(it.price, \"crown\")}`}"), "sell label hides item/price");
  assert.ok(src.includes("aria-label={`Sell all ${it.count} ${it.name} for ${countLabel(it.price * it.count, \"crown\")}`}"), "sell-all label hides count/total");
});

test("buy button says when crowns are short", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("it.price > hud.crowns ? \", not enough crowns\""), "buy label hides shortfall");
});

test("empty buy stock says so instead of a blank panel", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("sh.stock.length === 0"), "buy tab has no empty-stock branch");
  assert.ok(src.includes("Nothing for sale here."), "buy tab empty message missing");
});
