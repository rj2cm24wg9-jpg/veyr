import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shopQtyTitle } from "./shopQtyTitle.ts";

// The shop has no +/- stepper. Buy, Sell and All change how many you
// hold, and the row beside them was the only place that said so. Hover
// names the item, the step, and how many you will have. The spoken
// price labels stay on the buttons.

test("buy one names the item and how many you will have", () => {
  assert.equal(shopQtyTitle("Bandage", "buy", 0), "Buy one Bandage, you will have 1");
  assert.equal(shopQtyTitle("Bandage", "buy", 2), "Buy one Bandage, you will have 3");
  assert.equal(shopQtyTitle("Torch", "buy", 1), "Buy one Torch, you will have 2");
  assert.equal(shopQtyTitle("Salt, coarse", "buy", 12), "Buy one Salt, coarse, you will have 13");
  assert.equal(shopQtyTitle("Bandage", "buy", 1.9), "Buy one Bandage, you will have 2");
});

test("sell one names the item and what the stack keeps", () => {
  assert.equal(shopQtyTitle("Bandage", "sell", 5), "Sell one Bandage, you will have 4");
  assert.equal(shopQtyTitle("Bandage", "sell", 1), "Sell one Bandage, you will have 0");
  assert.equal(shopQtyTitle("Torch", "sell", 2.9), "Sell one Torch, you will have 1");
  assert.equal(shopQtyTitle("Hunting Bow · 1 left", "sell", 1), "Sell one Hunting Bow · 1 left, you will have 0");
});

test("sell all clears the stack", () => {
  assert.equal(shopQtyTitle("Bandage", "all", 5), "Sell all Bandage, you will have 0");
  assert.equal(shopQtyTitle("Bandage", "all", 1), "Sell all Bandage, you will have 0");
  assert.equal(shopQtyTitle("Torch", "all", 0), "Sell all Torch, you will have 0");
});

test("a count that is not a whole number does not invent a holding", () => {
  assert.equal(shopQtyTitle("Bandage", "buy", -1), "Buy one Bandage, you will have 1");
  assert.equal(shopQtyTitle("Bandage", "sell", -4), "Sell one Bandage, you will have 0");
  assert.equal(shopQtyTitle("Bandage", "all", -2), "Sell all Bandage, you will have 0");
  assert.equal(shopQtyTitle("Bandage", "buy", Number.NaN), "Buy one Bandage, you will have 1");
  assert.equal(shopQtyTitle("Bandage", "sell", Number.POSITIVE_INFINITY), "Sell one Bandage, you will have 0");
  assert.equal(shopQtyTitle("Bandage", "all", Number.NEGATIVE_INFINITY), "Sell all Bandage, you will have 0");
});

test("shop quantity buttons hover the helper and keep their spoken price labels", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  assert.ok(src.includes('import { shopQtyTitle } from "./ui/shopQtyTitle";'), "shop does not use the quantity title");
  assert.equal(shop.split("shopQtyTitle(").length - 1, 3, "buy, sell and all do not each title once");
  assert.ok(shop.includes("const have = carried.reduce((n, row) => n + (row.id === it.id ? row.count : 0), 0);"), "buy title does not count what you already carry");
  assert.ok(shop.includes('title={shopQtyTitle(it.name, "buy", have)}'), "buy button has no hover title");
  assert.ok(shop.includes('title={shopQtyTitle(it.name, "sell", it.count)}'), "sell button has no hover title");
  assert.ok(shop.includes('title={shopQtyTitle(it.name, "all", it.count)}'), "sell-all button has no hover title");
  assert.ok(shop.includes("aria-label={`Buy ${it.name} for ${price}"), "buy spoken name no longer says the price");
  assert.ok(shop.includes("aria-label={`Sell one ${it.name} for ${price}`}"), "sell spoken name no longer says the price");
  assert.ok(shop.includes("aria-label={`Sell all ${it.count} ${it.name} for ${countLabel(it.price * it.count, \"crown\")}`}"), "sell-all spoken name no longer says the total");
  assert.ok(shop.includes('it.price > crowns ? ", not enough crowns"'), "buy spoken name no longer says a short purse");
  assert.ok(shop.includes("onClick={() => api.buy(it.id, 1)}"), "buy still does not buy one");
  assert.ok(shop.includes("onClick={() => api.sell(it.uid, 1)}"), "sell still does not sell one");
  assert.ok(shop.includes("onClick={() => api.sell(it.uid, it.count)}"), "sell-all still does not sell the stack");
  assert.equal(shop.split(">\n                    Buy\n").length - 1, 1, "visible buy text changed");
  assert.equal(shop.split(">\n                      Sell\n").length - 1, 1, "visible sell text changed");
  assert.equal(shop.split(">\n                        All\n").length - 1, 1, "visible all text changed");
});
