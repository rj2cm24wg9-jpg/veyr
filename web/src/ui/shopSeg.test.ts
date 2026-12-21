import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Shop rows announced bare "Buy"/"Sell"/"All"; the item, price and
// stack count beside them were visual-only. App.tsx is JSX, so pin
// the labels in source.
test("shop buy/sell buttons name item, price and count", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const buyLabel = `Buy ${itemName} for ${price}"), "buy label hides item/price");
  assert.ok(src.includes("aria-label={buyLabel}"), "buy button does not read buyLabel");
  assert.ok(src.includes("const sellLabel = `Sell one ${itemName} for ${price}`;"), "sell label hides item/price");
  assert.ok(src.includes("aria-label={sellLabel}"), "sell button does not read sellLabel");
  assert.ok(src.includes("const sellAllLabel = `Sell all ${count} ${itemName} for ${countLabel(cost * count, \"crown\")}`;"), "sell-all label hides count/total");
  assert.ok(src.includes("aria-label={sellAllLabel}"), "sell-all button does not read sellAllLabel");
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
  assert.ok(src.includes("const buyLabel = `Buy ${itemName} for ${price}"), "buy label does not read the shared price");
  assert.ok(src.includes("const sellLabel = `Sell one ${itemName} for ${price}`;"), "sell label does not read the shared price");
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
  assert.ok(sell.includes('const countNote = many ? ` ×${count}` : "";'), "sell heading does not read many");
  assert.ok(sell.includes("<b>{itemName}{countNote}</b>"), "sell heading does not read countNote");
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

// Buy/sell rows built their accessible labels inline in JSX beside
// resolved itemName/price/count/cost; resolve them once.
test("shop rows resolve buy and sell labels once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  assert.ok(shop.includes("const buyLabel = `Buy ${itemName} for ${price}${cost > crowns ? \", not enough crowns\" : \"\"}`;"), "buy label not resolved once");
  assert.ok(shop.includes("aria-label={buyLabel}"), "buy button does not read buyLabel");
  assert.ok(shop.includes("const sellLabel = `Sell one ${itemName} for ${price}`;"), "sell label not resolved once");
  assert.ok(shop.includes("aria-label={sellLabel}"), "sell button does not read sellLabel");
  assert.ok(shop.includes("const sellAllLabel = `Sell all ${count} ${itemName} for ${countLabel(cost * count, \"crown\")}`;"), "sell-all label not resolved once");
  assert.ok(shop.includes("aria-label={sellAllLabel}"), "sell-all button does not read sellAllLabel");
  assert.equal(shop.split("Buy ${itemName}").length - 1, 1, "buy label still built in JSX");
  assert.equal(shop.split("Sell one ${itemName}").length - 1, 1, "sell label still built in JSX");
  assert.equal(shop.split("Sell all ${count}").length - 1, 1, "sell-all label still built in JSX");
});

// Sell rows built the count suffix inline in JSX beside resolved
// many/count; resolve the note once.
test("sell rows resolve count note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  assert.ok(shop.includes('const countNote = many ? ` ×${count}` : "";'), "count note not resolved once");
  assert.ok(shop.includes("<b>{itemName}{countNote}</b>"), "sell row does not read countNote");
  assert.equal(shop.split("{many ? ` ×").length - 1, 0, "count note still branched in JSX");
});

// Sell rows built the price-each line inline in JSX beside resolved
// price; resolve the line once.
test("sell rows resolve price each note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  assert.ok(shop.includes('const priceNote = `${price} each`;'), "price note not resolved once");
  assert.ok(shop.includes("<span>{priceNote}</span>"), "sell row does not read priceNote");
  assert.equal(shop.split("<span>{price} each</span>").length - 1, 0, "price note still built in JSX");
});
