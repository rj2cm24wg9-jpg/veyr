import { test } from "node:test";
import assert from "node:assert/strict";
import { Exchange, OFFER_SLOTS, canAccept, offerWith, type TradeJson } from "./exchange.ts";

const pack = [
  { uid: "i1", def: "wood", count: 10, equipped: false, mod: null },
  { uid: "i2", def: "wpn_iron_sword", count: 1, equipped: true, mod: null },
  ...Array.from({ length: 9 }, (_, i) => ({ uid: "m" + i, def: "flint", count: 1, equipped: false, mod: null })),
];

test("MP-60 offerWith adds, tops up, trims to the stack and removes", () => {
  let o = offerWith([], pack, "i1", 3);
  assert.deepEqual(o, [{ uid: "i1", n: 3 }]);
  o = offerWith(o, pack, "i1", 99);
  assert.deepEqual(o, [{ uid: "i1", n: 10 }]);
  o = offerWith(o, pack, "i1", -4);
  assert.deepEqual(o, [{ uid: "i1", n: 6 }]);
  assert.deepEqual(offerWith(o, pack, "i1", -6), []);
});

test("MP-60 offerWith never offers a worn stack, an unknown stack, or more than the slots", () => {
  assert.deepEqual(offerWith([], pack, "i2", 1), []);
  assert.deepEqual(offerWith([], pack, "nope", 1), []);
  let o: { uid: string; n: number }[] = [];
  for (let i = 0; i < 9; i++) o = offerWith(o, pack, "m" + i, 1);
  assert.equal(o.length, OFFER_SLOTS);
});

test("MP-60 canAccept only for an open trade at the version on screen", () => {
  const t = { state: "open", version: 4, my_ok: false } as TradeJson;
  assert.equal(canAccept(t, 4), true);
  assert.equal(canAccept(t, 3), false);
  assert.equal(canAccept({ ...t, my_ok: true }, 4), false);
  assert.equal(canAccept({ ...t, state: "done" }, 4), false);
  assert.equal(canAccept(null, 4), false);
});

test("MP-60 Exchange sends the world, the character and only uid and n of each line", async () => {
  const sent: [string, Record<string, unknown>][] = [];
  const x = new Exchange({ call: async <T>(fn: string, args: Record<string, unknown> = {}) => { sent.push([fn, args]); return {} as T; } }, "w", "c");
  await x.offer("t", [{ uid: "i1", n: 2, def: "wood", mod: null }]);
  await x.accept("t", 7);
  await x.drop("i1", 1);
  assert.deepEqual(sent, [
    ["vm_xchg_offer", { p_world: "w", p_char: "c", p_xchg: "t", p_offer: [{ uid: "i1", n: 2 }] }],
    ["vm_xchg_accept", { p_world: "w", p_char: "c", p_xchg: "t", p_version: 7 }],
    ["vm_drop", { p_world: "w", p_char: "c", p_uid: "i1", p_n: 1 }],
  ]);
});
