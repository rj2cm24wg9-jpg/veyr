import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { AWAY_MS, STOCK, Stock } from "./hearthfen-stock.ts";
import { Windfall } from "./hearthfen-windfall.ts";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
const as = (char: string) => store.set("veyrmarch.char", char);
const act = (w: Windfall, i: number) => w.uses(() => {})[i].act();
const round = () => { const w = new Windfall("apples"); w.load(); return w; };
const stall = () => { const s = new Stock("stall"); s.load(); return s; };
const age = (ms: number) => {
  for (const [k, v] of store) if (k.startsWith("veyrmarch.market.")) store.set(k, JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(v) as Record<string, { at: number }>).map(([p, n]) => [p, { ...n, at: n.at - ms }]))));
};

describe("the market over a reload", () => {
  beforeEach(() => { store.clear(); as("ann"); });
  it("keeps the apples already gathered, however long you were gone", () => {
    const w = round();
    act(w, 0); act(w, 3);
    age(AWAY_MS * 4);
    const back = round();
    assert.equal(back.carried, 2);
    assert.deepEqual([0, 1, 2, 3, 4].map((i) => back.lying(i)), [false, true, true, false, true]);
  });
  it("keeps a finished round until a night has passed", () => {
    const w = round();
    for (let i = 0; i < 6; i++) act(w, i);
    assert.ok(round().given);
    age(AWAY_MS + 1);
    const next = round();
    assert.equal(next.given, false);
    assert.equal(next.carried, 0);
  });
  it("keeps what has sold until a night has passed", () => {
    stall().sold("mat_leather", 2);
    assert.equal(stall().left.mat_leather, STOCK.mat_leather - 2);
    age(AWAY_MS + 1);
    assert.equal(stall().left.mat_leather, STOCK.mat_leather);
  });
  it("remembers a restock, so a reload does not bring the sold-out back", () => {
    const s = stall();
    s.sold("wpn_stone_pick", 1);
    s.restock();
    assert.equal(stall().left.wpn_stone_pick, 1);
  });
  it("remembers when the sale was, so a dawn after a reload still counts", () => {
    stall().sold("wpn_stone_pick", 1, 22);
    assert.equal(stall().hold("wpn_stone_pick", 1, 23), null);
    assert.ok(stall().hold("wpn_stone_pick", 1, 7));
  });
  it("remembers what was sold back to him", () => {
    stall().sold("wpn_stone_pick", 1, 10);
    stall().bought("wpn_stone_pick", 1, 10);
    assert.ok(stall().hold("wpn_stone_pick", 1, 11));
  });
  it("still says restocked after a reload, and not once it lapses or the note is spoiled", () => {
    stall().sold("wpn_stone_pick", 1, 10);
    stall().bought("wpn_stone_pick", 1, 10);
    assert.equal(stall().tail("wpn_stone_pick"), " · restocked · 1\u00a0on\u00a0counter");
    const key = "veyrmarch.market.ann", spoiled = JSON.parse(store.get(key)!);
    spoiled.stall.v.back = { wpn_stone_pick: 7, wpn_hunting_bow: "1" };
    store.set(key, JSON.stringify(spoiled));
    assert.equal(stall().tail("wpn_stone_pick"), " · 1\u00a0left");
    stall().sold("wpn_stone_pick", 1, 10);
    stall().bought("wpn_stone_pick", 1, 10);
    age(AWAY_MS + 1000);
    assert.equal(stall().tail("wpn_stone_pick"), " · 1\u00a0left");
  });
  it("does not let one character's clock fill another's counter", () => {
    as("bea");
    const hers = stall();
    hers.sold("wpn_stone_pick", 1, 10);
    hers.sold("wpn_hunting_bow", 1, 10);
    hers.bought("wpn_hunting_bow", 1, 10);
    as("ann");
    const s = stall();
    s.tick(5);
    as("bea"); // the same tab, and the game's clock is the first thing to hear of it
    s.tick(10.1);
    assert.equal(s.left.wpn_stone_pick, 0);
    assert.equal(s.tail("wpn_hunting_bow"), " · restocked · 1\u00a0on\u00a0counter");
  });
  it("keeps the chalkboard's item over a reload", () => {
    const s = stall();
    s.sold("mat_fibre", 1); s.sold("wpn_stone_pick", 1);
    s.bought("wpn_stone_pick", 1); s.bought("mat_fibre", 1);
    assert.equal(stall().latest(), "mat_fibre");
  });
  it("is one character's own", () => {
    act(round(), 0);
    stall().sold("mat_fibre", 1);
    as("bea");
    assert.equal(round().carried, 0);
    assert.equal(stall().left.mat_fibre, STOCK.mat_fibre);
  });
  it("follows a change of character in the same tab, and never writes one's progress over the other's", () => {
    const w = round(), s = stall();
    act(w, 0); act(w, 1);
    s.sold("mat_leather", 2);
    as("bea");
    w.sync(); s.sync();
    assert.equal(w.carried, 0);
    assert.equal(s.left.mat_leather, STOCK.mat_leather);
    assert.ok(w.redraw() && s.redraw());
    act(w, 4);
    as("ann");
    act(w, 2); // a press before the next frame still goes to whoever is playing
    s.sold("mat_leather", 1);
    assert.equal(w.carried, 3);
    assert.equal(s.left.mat_leather, STOCK.mat_leather - 3);
    as("bea");
    assert.equal(round().carried, 1);
  });
  it("shrugs off a spoiled or future note, and no storage at all", () => {
    for (const bad of ["nonsense", "null", '{"apples":{"at":1,"v":{"taken":[9,"x",-1],"given":"yes"}},"stall":{"at":9e15,"v":{"mat_leather":0}}}', `{"stall":{"at":${Date.now()},"v":{"mat_leather":99,"mat_fibre":-2}}}`]) {
      store.set("veyrmarch.market.ann", bad);
      assert.equal(round().carried, 0);
      assert.equal(round().given, false);
      assert.deepEqual(stall().left, STOCK);
    }
    const kept = (globalThis as { localStorage?: unknown }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = undefined;
    try { const w = round(); act(w, 0); assert.equal(w.carried, 1); } finally { (globalThis as { localStorage?: unknown }).localStorage = kept; }
  });
});
