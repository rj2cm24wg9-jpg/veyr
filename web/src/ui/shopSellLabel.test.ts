import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shopSellLabel } from "./shopSellLabel.ts";

// Sell and All said only those words on hover. The item and the price
// sat in the row, and speech used a separate sentence. Hover and the
// accessible name share one: the item, what that sale pays, and a
// reason when a caller has one. The shop rows are not disabled.

test("one sale names the item and the price", () => {
  assert.equal(shopSellLabel({ name: "Bandage", count: 1 }, "2 crowns"), "Sell one Bandage for 2 crowns");
  assert.equal(shopSellLabel({ name: "Torch", count: 1 }, "1 crown"), "Sell one Torch for 1 crown");
  assert.equal(shopSellLabel({ name: "Map for Crowns", count: 1 }, "3 crowns"), "Sell one Map for Crowns for 3 crowns");
});

test("a stack names the count and the total, and one or fewer stays a single sale", () => {
  assert.equal(shopSellLabel({ name: "Bandage", count: 3 }, "6 crowns"), "Sell all 3 Bandage for 6 crowns");
  assert.equal(shopSellLabel({ name: "Torch", count: 2 }, "2 crowns"), "Sell all 2 Torch for 2 crowns");
  assert.equal(shopSellLabel({ name: "Torch", count: 0 }, "1 crown"), "Sell one Torch for 1 crown");
  assert.equal(shopSellLabel({ name: "Torch", count: -1 }, "1 crown"), "Sell one Torch for 1 crown");
});

test("a reason is said once, and a blank reason is left off", () => {
  assert.equal(
    shopSellLabel({ name: "Bandage", count: 1, reason: "not for sale" }, "2 crowns"),
    "Sell one Bandage for 2 crowns, not for sale",
  );
  assert.equal(
    shopSellLabel({ name: "Bandage", count: 4, reason: "soulbound" }, "8 crowns"),
    "Sell all 4 Bandage for 8 crowns, soulbound",
  );
  assert.equal(shopSellLabel({ name: "Torch", count: 1, reason: "" }, "1 crown"), "Sell one Torch for 1 crown");
  assert.equal(shopSellLabel({ name: "Torch", count: 1, reason: "   " }, "1 crown"), "Sell one Torch for 1 crown");
  assert.equal(shopSellLabel({ name: "Torch", count: 2 }, "2 crowns"), "Sell all 2 Torch for 2 crowns");
});

test("the shop sell buttons speak and hover the helper, and the row text stays", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { shopSellLabel } from "./ui/shopSellLabel"'), "shop does not use the sell label");
  assert.equal(src.split("shopSellLabel(").length - 1, 2, "sell label computed more than once per button");
  assert.ok(
    src.includes("const sellOne = shopSellLabel({ name: it.name, count: 1 }, price);"),
    "one sale does not read the shared price",
  );
  assert.ok(
    src.includes('shopSellLabel({ name: it.name, count: it.count }, countLabel(it.price * it.count, "crown"))'),
    "stack sale hides the count and total",
  );
  assert.ok(src.includes("aria-label={sellOne} title={sellOne}"), "sell button does not share one name for speech and hover");
  assert.ok(src.includes("aria-label={sellAll} title={sellAll}"), "all button does not share one name for speech and hover");
  assert.ok(src.includes("<span>{price} each</span>"), "visible unit price left the row");
  assert.ok(src.includes("onClick={() => api.sell(it.uid, 1)}>\n                      Sell\n"), "visible sell text changed");
  assert.ok(src.includes("onClick={() => api.sell(it.uid, it.count)}>\n                        All\n"), "visible all text changed");
  assert.ok(src.includes("{it.count > 1 && ("), "all button shows for a stack of one");
});
