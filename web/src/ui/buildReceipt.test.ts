import test from "node:test";
import assert from "node:assert/strict";
import { heldWhileBusy, receiptLine, type Seen } from "./buildReceipt.ts";
import { BUILD, price } from "../game/systems/homestead.ts";

const seen = (over: Partial<Seen> = {}): Seen => ({ building: true, count: 3, busy: false, removing: false, piece: "Flower planter", cost: [{ name: "Plank", n: 2 }, { name: "Marigold", n: 2 }], ...over });

test("a placed piece tells what it took and a salvaged one what it gave back", () => {
  assert.equal(receiptLine(seen(), 4), "Flower planter placed: −2 Plank, −2 Marigold");
  assert.equal(receiptLine(seen({ removing: true, cost: [{ name: "Plank", n: 1 }, { name: "Marigold", n: 1 }] }), 2), "Salvaged: +1 Plank, +1 Marigold");
  assert.equal(receiptLine(seen({ removing: true, cost: [{ name: "Wood", n: 0 }] }), 2), "Salvaged: nothing back");
  assert.equal(receiptLine(seen(), 3), "");
  assert.equal(receiptLine(seen({ building: false, count: 0, cost: [] }), 3), "", "a homestead loading in");
});

test("aiming at another piece while the first is being removed does not change its refund", () => {
  const asked = seen({ removing: true, cost: [{ name: "Plank", n: 1 }] });
  const held = heldWhileBusy(asked, seen({ removing: true, busy: true, cost: [{ name: "Stone", n: 5 }] }));
  assert.equal(receiptLine(held, 2), "Salvaged: +1 Plank");
  assert.equal(heldWhileBusy(asked, seen({ count: 2 })).count, 2);
});

test("the planter still costs what it did, and gives half back", () => {
  assert.deepEqual(BUILD.planter.cost, [["mat_plank", 2], ["herb_marigold", 2]]);
  assert.deepEqual(price("planter", true), [{ id: "mat_plank", n: 1 }, { id: "herb_marigold", n: 1 }]);
  const g = BUILD.planter.geometry!();
  g.computeBoundingBox();
  assert.ok(g.boundingBox!.min.y > -0.05 && g.boundingBox!.max.x < 1 && g.boundingBox!.max.z < 1, "it stands on the ground, inside its cell");
  assert.ok((g.index ? g.index.count : g.getAttribute("position").count) / 3 < 1500);
});
