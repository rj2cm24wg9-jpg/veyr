import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shopBuyLabel } from "./shopBuyLabel.ts";

// The Buy button said only "Buy". The row's price was visual, and a grey
// button you could still afford never said why. Speech and hover share
// one name: the item, that price, and the reason it is grey.

test("a buy button names the item and the price when it can be bought", () => {
  assert.equal(shopBuyLabel({ name: "Bandage", price: 4, ok: true }, 10, "4 crowns"), "Buy Bandage for 4 crowns");
  assert.equal(shopBuyLabel({ name: "Torch", price: 1, ok: true }, 1, "1 crown"), "Buy Torch for 1 crown");
  // enabled wins: a contradictory purse does not invent a shortfall
  assert.equal(shopBuyLabel({ name: "Torch", price: 5, ok: true }, 0, "5 crowns"), "Buy Torch for 5 crowns");
});

test("a grey buy button says when crowns are short", () => {
  assert.equal(shopBuyLabel({ name: "Bandage", price: 4, ok: false }, 3, "4 crowns"), "Buy Bandage for 4 crowns, not enough crowns");
  assert.equal(shopBuyLabel({ name: "Torch", price: 1, ok: false }, 0, "1 crown"), "Buy Torch for 1 crown, not enough crowns");
  // short crowns is the reason even when the name already says the counter is empty
  assert.equal(
    shopBuyLabel({ name: "Hunting Bow · sold\u00a0out", price: 12, ok: false }, 0, "12 crowns"),
    "Buy Hunting Bow · sold\u00a0out for 12 crowns, not enough crowns",
  );
});

test("a grey buy button the purse can afford says sold out, once", () => {
  assert.equal(
    shopBuyLabel({ name: "Stone Pick · 1\u00a0left", price: 8, ok: false }, 8, "8 crowns"),
    "Buy Stone Pick · 1\u00a0left for 8 crowns, sold out",
  );
  assert.equal(
    shopBuyLabel({ name: "Hunting Bow · sold\u00a0out", price: 12, ok: false }, 40, "12 crowns"),
    "Buy Hunting Bow · sold\u00a0out for 12 crowns",
  );
  assert.equal(
    shopBuyLabel({ name: "Hunting Bow · sold out", price: 12, ok: false }, 12, "12 crowns"),
    "Buy Hunting Bow · sold out for 12 crowns",
  );
});

test("the shop buy button speaks and hovers the helper, and the price text stays", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { shopBuyLabel } from "./ui/shopBuyLabel"'), "shop does not use the buy label");
  assert.equal(src.split("shopBuyLabel(").length - 1, 1, "buy label computed more than once");
  assert.ok(
    src.includes("const buyLabel = shopBuyLabel({ name: it.name, price: it.price, ok: it.ok }, crowns, price);"),
    "buy label does not read the shared price",
  );
  assert.ok(
    src.includes("disabled={!it.ok} aria-label={buyLabel} title={buyLabel}"),
    "buy button does not share one name for speech and hover",
  );
  assert.ok(src.includes("<span>{price}</span>"), "visible price text left the row");
  assert.ok(src.includes("onClick={() => api.buy(it.id, 1)}>\n                    Buy\n"), "visible buy text changed");
});
