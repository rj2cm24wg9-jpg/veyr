/**
 * E01 – Shop integrity tests.
 *
 * Validates referential integrity and data quality for every exported
 * structure in shops.ts against PLAY_ITEMS from items.ts.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { SHOPS, SELL_RATE } from "./shops.ts";
import { PLAY_ITEMS } from "./items.ts";

// ---------------------------------------------------------------------------
// 1. SELL_RATE sanity
// ---------------------------------------------------------------------------

describe("SELL_RATE", () => {
  it("is between 0 and 1 exclusive", () => {
    assert.ok(SELL_RATE > 0 && SELL_RATE < 1, `SELL_RATE ${SELL_RATE} not in (0,1)`);
  });
});

// ---------------------------------------------------------------------------
// 2. Shop id uniqueness
// ---------------------------------------------------------------------------

describe("SHOPS id uniqueness", () => {
  it("no duplicate shop ids", () => {
    const seen = new Set<string>();
    for (const shop of SHOPS) {
      assert.ok(!seen.has(shop.id), `duplicate shop id "${shop.id}"`);
      seen.add(shop.id);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. Keeper and name non-empty
// ---------------------------------------------------------------------------

describe("SHOPS keeper/name non-empty", () => {
  it("every shop has a non-empty keeper", () => {
    for (const shop of SHOPS) {
      assert.ok(shop.keeper.length > 0, `shop "${shop.id}" has empty keeper`);
    }
  });

  it("every shop has a non-empty name", () => {
    for (const shop of SHOPS) {
      assert.ok(shop.name.length > 0, `shop "${shop.id}" has empty name`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. Coordinates are finite numbers
// ---------------------------------------------------------------------------

describe("SHOPS coordinates", () => {
  it("x and z are finite numbers", () => {
    for (const shop of SHOPS) {
      assert.ok(Number.isFinite(shop.x), `shop "${shop.id}" x is not finite`);
      assert.ok(Number.isFinite(shop.z), `shop "${shop.id}" z is not finite`);
    }
  });
});

// ---------------------------------------------------------------------------
// 5. Stock non-empty
// ---------------------------------------------------------------------------

describe("SHOPS stock non-empty", () => {
  it("every shop has at least one stock entry", () => {
    for (const shop of SHOPS) {
      assert.ok(shop.stock.length > 0, `shop "${shop.id}" has empty stock`);
    }
  });
});

// ---------------------------------------------------------------------------
// 6. Every stock item exists in PLAY_ITEMS
// ---------------------------------------------------------------------------

describe("SHOPS stock item references", () => {
  it("every stock item id exists in PLAY_ITEMS", () => {
    for (const shop of SHOPS) {
      for (const [itemId] of shop.stock) {
        assert.ok(itemId in PLAY_ITEMS, `shop "${shop.id}" stock item "${itemId}" not in PLAY_ITEMS`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 7. No duplicate stock items within a single shop
// ---------------------------------------------------------------------------

describe("SHOPS stock uniqueness per shop", () => {
  it("no duplicate item ids within a shop", () => {
    for (const shop of SHOPS) {
      const seen = new Set<string>();
      for (const [itemId] of shop.stock) {
        assert.ok(!seen.has(itemId), `shop "${shop.id}" has duplicate stock item "${itemId}"`);
        seen.add(itemId);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 8. Explicit stock prices are positive finite numbers
// ---------------------------------------------------------------------------

describe("SHOPS explicit stock prices", () => {
  it("every explicit price is a positive finite number", () => {
    for (const shop of SHOPS) {
      for (const [itemId, price] of shop.stock) {
        if (price !== undefined) {
          assert.ok(
            typeof price === "number" && Number.isFinite(price) && price > 0,
            `shop "${shop.id}" stock item "${itemId}" has invalid price ${price}`,
          );
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 9. No explicit stock price below SELL_RATE * item value (no buy-sell arbitrage)
// ---------------------------------------------------------------------------

describe("SHOPS no arbitrage pricing", () => {
  it("explicit price is not below SELL_RATE * item value", () => {
    for (const shop of SHOPS) {
      for (const [itemId, price] of shop.stock) {
        if (price === undefined) continue;
        const def = PLAY_ITEMS[itemId];
        if (!def) continue;
        const floor = SELL_RATE * def.value;
        assert.ok(
          price >= floor,
          `shop "${shop.id}" stock item "${itemId}" price ${price} < SELL_RATE * value (${floor})`,
        );
      }
    }
  });
});
