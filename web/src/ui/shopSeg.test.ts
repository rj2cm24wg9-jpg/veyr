import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Shop rows announced bare "Buy"/"Sell"/"All"; the item, price and
// stack count beside them were visual-only. App.tsx is JSX, so pin
// the labels in source.
test("shop buy/sell buttons name item, price and count", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-label={`Buy ${itemName} for ${price}"), "buy label hides item/price");
  assert.ok(src.includes("aria-label={`Sell one ${it.name} for ${price}`}"), "sell label hides item/price");
  assert.ok(src.includes("aria-label={`Sell all ${it.count} ${it.name} for ${countLabel(it.price * it.count, \"crown\")}`}"), "sell-all label hides count/total");
});

test("buy button says when crowns are short", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("cost > crowns ? \", not enough crowns\""), "buy label hides shortfall");
});

test("empty buy stock says so instead of a blank panel", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("stock.length === 0"), "buy tab has no empty-stock branch");
  assert.ok(src.includes("Nothing for sale here."), "buy tab empty message missing");
});

test("shop rows compute the price label once, not per span and button", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split('countLabel(it.price, "crown")').length - 1, 1, "sell price label computed more than once per row");
  assert.equal(src.split('countLabel(cost, "crown")').length - 1, 1, "buy price label computed more than once per row");
  assert.ok(src.includes("aria-label={`Buy ${itemName} for ${price}"), "buy label does not read the shared price");
  assert.ok(src.includes("aria-label={`Sell one ${it.name} for ${price}`}"), "sell label does not read the shared price");
});

// Shop walked sh.name/buys/stock/sell and hud.crowns on every render
// (crowns again per buy row); one destructure resolves them.
test("shop resolves shop fields and crowns once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("sh.").length - 1, 0, "shop still walks sh fields");
  assert.ok(src.includes("const { name, buys, stock, sell } = hud.shop!;"), "shop does not destructure hud.shop once");
  assert.ok(src.includes("const { crowns } = hud;"), "shop does not resolve crowns once");
});

// Buy rows walked it.id/it.name/it.ok/it.price repeatedly
// (key, icon, heading, class, disabled, label, shortfall, buy call).
test("buy rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  const buy = shop.slice(shop.indexOf("stock.map"), shop.indexOf("sell.length"));
  assert.ok(buy.includes("const { id, name: itemName, ok, price: cost } = it;"), "buy fields not resolved once");
  for (const field of ["it.id", "it.name", "it.ok", "it.price"]) {
    assert.equal(buy.split(field).length - 1, 0, `${field} still walked in buy rows`);
  }
});
