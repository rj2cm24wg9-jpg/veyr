import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Shop rows announced bare "Buy"/"Sell"/"All"; the item, price and
// stack count beside them were visual-only. App.tsx is JSX, so pin
// the labels in source.
test("shop buy/sell buttons name item, price and count", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-label={`Buy ${itemName} for ${price}"), "buy label hides item/price");
  assert.ok(src.includes("aria-label={`Sell one ${itemName} for ${price}`}"), "sell label hides item/price");
  assert.ok(src.includes("aria-label={`Sell all ${count} ${itemName} for ${countLabel(cost * count, \"crown\")}`}"), "sell-all label hides count/total");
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
  assert.equal(src.split('countLabel(cost, "crown")').length - 1, 2, "price label computed more than once per row");
  assert.ok(src.includes("aria-label={`Buy ${itemName} for ${price}"), "buy label does not read the shared price");
  assert.ok(src.includes("aria-label={`Sell one ${itemName} for ${price}`}"), "sell label does not read the shared price");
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

// Sell rows walked it.count five times, it.name/it.uid three times
// and it.price three times (heading, labels, total, sell calls).
test("sell rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  const sell = shop.slice(shop.indexOf("sell.map"));
  assert.ok(sell.includes("const { uid, id, name: itemName, count, price: cost } = it;"), "sell fields not resolved once");
  for (const field of ["it.uid", "it.id", "it.name", "it.count", "it.price"]) {
    assert.equal(sell.split(field).length - 1, 0, `${field} still walked in sell rows`);
  }
});

// Sell rows compared count > 1 twice (heading stack, All gate).
test("sell rows resolve the many gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  const sell = shop.slice(shop.indexOf("sell.map"));
  assert.ok(sell.includes("const many = count > 1;"), "sell many gate not resolved once");
  assert.equal(sell.split("count > 1").length - 1, 1, "count > 1 still compared per use");
  assert.ok(sell.includes("{itemName}{many ?"), "sell heading does not read many");
  assert.ok(sell.includes("{many && ("), "sell-all gate does not read many");
});

// Buy rows built their ok class inline in JSX while price was resolved
// once; resolve the row class once.
test("buy rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  const buy = shop.slice(shop.indexOf("stock.map"), shop.indexOf("sell.map"));
  assert.ok(buy.includes('const rowClass = ["vm-craft", ok && "ok"].filter(Boolean).join(" ");'), "buy row class not resolved once");
  assert.ok(buy.includes("className={rowClass}"), "buy class does not read rowClass");
  assert.equal(buy.split('ok ? "ok"').length - 1, 0, "ok still branched in buy class");
});

// Shop tabs built their on class inline in JSX.
test("shop tabs resolve tab classes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function Journal"));
  assert.ok(shop.includes('const buyClass = onBuy ? "on" : "";'), "buy tab class not resolved once");
  assert.ok(shop.includes('const sellClass = onSell ? "on" : "";'), "sell tab class not resolved once");
  assert.ok(shop.includes("className={buyClass}"), "buy tab does not read buyClass");
  assert.ok(shop.includes("className={sellClass}"), "sell tab does not read sellClass");
  assert.equal(shop.split('onBuy ? "on"').length - 1, 1, "onBuy still branched outside its const");
  assert.equal(shop.split('onSell ? "on"').length - 1, 1, "onSell still branched outside its const");
});
