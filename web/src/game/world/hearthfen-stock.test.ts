import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Float32BufferAttribute } from "three";
import { Matrix4, Vector3, type BufferAttribute } from "three";
import { AWAY_MS, STOCK, Stock, UNITS, buildTags, buildBoard, BOARD_FACES, postBoards, groundBoards, recipeBoards, wanted } from "./hearthfen-stock.ts";
import { Closing, LONG, buildClosing } from "./hearthfen-closing.ts";
import { unpackMarket } from "./hearthfen-market.ts";

const shop = () => { const s = readFileSync(new URL("../data/shops.ts", import.meta.url), "utf8"); return s.slice(s.indexOf('id: "hf_corrin"'), s.indexOf('id: "hv_market"')); };

describe("Corrin's counter", () => {
  it("lays out exactly the things the stall sells, one piece for each", () => {
    const sold = [...shop().slice(shop().indexOf("stock:")).matchAll(/\["(\w+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(Object.keys(STOCK).sort(), sold);
    for (const [item, n] of Object.entries(STOCK)) assert.deepEqual(UNITS.filter((u) => u.item === item).map((u) => u.n), [...Array(n).keys()]);
    for (const u of UNITS) assert.ok(unpackMarket(u.mesh).getAttribute("position").count > 0);
  });
  it("runs down as you buy, never below nothing, and ignores what is not on it", () => {
    const s = new Stock();
    s.sold("cons_bandage", 2);
    assert.equal(s.left.cons_bandage, 1);
    s.sold("cons_bandage", 5);
    assert.equal(s.left.cons_bandage, 0);
    s.sold("coin_crown", 3);
    s.sold("mat_fibre", -4);
    assert.equal(s.left.mat_fibre, STOCK.mat_fibre);
  });
  it("is filled again at dawn, even if the stall never finished shutting up", () => {
    const s = new Stock(), c = new Closing();
    const look = (at: number, gap = 16) => { c.at = at; s.clock(c, gap); };
    s.sold("mat_leather", 3);
    look(0);
    look(2); // dusk: still going under the counter
    assert.equal(s.left.mat_leather, 0);
    look(11); // the shutters are up, the rest not quite done
    assert.equal(s.left.mat_leather, 0);
    look(2); // morning: they start to come out again
    assert.equal(s.left.mat_leather, STOCK.mat_leather);
  });
  it("is filled again when you have been gone as long as a night, not less", () => {
    const s = new Stock(), c = new Closing();
    s.sold("mat_leather", 1);
    s.clock(c, AWAY_MS - 1000);
    assert.equal(s.left.mat_leather, STOCK.mat_leather - 1);
    s.clock(c, AWAY_MS + 1);
    assert.equal(s.left.mat_leather, STOCK.mat_leather);
  });
  it("asks to be redrawn once after each change", () => {
    const s = new Stock();
    s.redraw();
    assert.equal(s.redraw(), false);
    s.sold("wpn_stone_pick", 1);
    assert.equal(s.redraw(), true);
    assert.equal(s.redraw(), false);
  });
  it("takes a sold thing off the counter, and only that one", () => {
    const s = new Stock(), c = new Closing();
    const stand = () => [...buildClosing((m) => unpackMarket(m), [0.5, 0.5], [0, 0, 1, 1], { stall: new Matrix4(), supper: new Matrix4() }, c, s).geo.getAttribute("position").array];
    const full = stand();
    s.sold("wpn_hunting_bow", 1);
    const gone = stand();
    const bow = UNITS.find((u) => u.item === "wpn_hunting_bow")!, corners = unpackMarket(bow.mesh).getAttribute("position").count;
    let changed = 0;
    for (let i = 0; i < full.length; i += 3) if (full[i] !== gone[i] || full[i + 1] !== gone[i + 1] || full[i + 2] !== gone[i + 2]) changed++;
    assert.ok(changed > corners * 0.8 && changed <= corners, `${changed} of ${corners}`);
  });
  it("shows a SOLD OUT tag only for what is gone, and takes the tags in at night", () => {
    const s = new Stock(), c = new Closing(), tags = buildTags([0, 0, 1, 1], new Matrix4(), c, s);
    const at = new Float32BufferAttribute(new Float32Array(tags.corners * 3), 3), nor = new Float32BufferAttribute(new Float32Array(tags.corners * 3), 3);
    const shown = () => { tags.pose(at, nor, 0); let n = 0; for (let i = 0; i < tags.corners; i += 6) { const q = [...at.array.slice(i * 3, i * 3 + 18)]; if (q.some((v, k) => v !== q[k % 3])) n++; } return n; };
    assert.equal(shown(), 0);
    s.sold("wpn_stone_pick", 1);
    s.sold("cons_bandage", 3);
    assert.equal(shown(), 2);
    c.at = LONG;
    assert.equal(shown(), 0);
  });
});

describe("buying from Corrin", () => {
  it("is refused beyond what is on the counter, counting sales still on their way", () => {
    const s = new Stock();
    assert.equal(s.hold("mat_leather", 4), null);
    const a = s.hold("mat_leather", 2)!;
    assert.equal(s.hold("mat_leather", 2), null); // two clicks before the first is answered
    const b = s.hold("mat_leather", 1)!;
    s.sold("mat_leather", 2); a();
    s.sold("mat_leather", 1); b();
    assert.equal(s.left.mat_leather, 0);
    assert.equal(s.hold("mat_leather", 1), null);
    s.restock();
    assert.ok(s.hold("mat_leather", 3));
  });
  it("gives the piece back when the sale fails, and never limits what is not counted", () => {
    const s = new Stock();
    s.hold("wpn_stone_pick", 1)!();
    assert.ok(s.hold("wpn_stone_pick", 1));
    assert.equal(s.left.wpn_stone_pick, 1);
    assert.ok(s.hold("cons_apple", 99));
  });
  it("is full again once the clock has passed dawn, even one skipped by resting", () => {
    const s = new Stock();
    s.sold("wpn_stone_pick", 1, 10);
    assert.equal(s.hold("wpn_stone_pick", 1, 12), null);
    assert.equal(s.hold("wpn_stone_pick", 1, 22), null);
    assert.equal(s.hold("wpn_stone_pick", 1, 2), null);
    assert.ok(s.hold("wpn_stone_pick", 1, 6.6)); // where resting through the night puts the clock
    assert.equal(s.left.wpn_stone_pick, 1);
    assert.ok(s.redraw());
  });
  it("is not refilled by the realm nudging its clock back a little", () => {
    const s = new Stock();
    s.sold("wpn_stone_pick", 1, 10);
    assert.equal(s.hold("wpn_stone_pick", 1, 9.9), null);
    assert.equal(s.hold("wpn_stone_pick", 1, 9.2), null);
  });
  it("is not refilled by the clock being put right by hours, as after a reload", () => {
    const s = new Stock();
    s.sold("wpn_stone_pick", 1, 8.6);
    s.tick(12);
    s.tick(8.8);
    assert.equal(s.left.wpn_stone_pick, 0);
    s.tick(20); s.tick(6.6); // and a real night still counts
    assert.equal(s.left.wpn_stone_pick, 1);
  });
  it("counts a sale just after dawn as that day's, and one just before as the night's", () => {
    const s = new Stock();
    s.sold("wpn_stone_pick", 1, 6.6);
    assert.equal(s.hold("wpn_stone_pick", 1, 7), null);
    const night = new Stock();
    night.sold("wpn_hunting_bow", 1, 6.4);
    assert.ok(night.hold("wpn_hunting_bow", 1, 6.55));
  });
  it("tells the shop window which buttons to grey, without holding anything back", () => {
    const s = new Stock();
    assert.ok(s.has("wpn_stone_pick", 22));
    assert.ok(s.has("wpn_stone_pick", 22));
    s.sold("wpn_stone_pick", 1, 22);
    assert.equal(s.has("wpn_stone_pick", 23), false);
    assert.ok(s.has("wpn_stone_pick", 7));
    const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
    assert.match(game.slice(game.indexOf("  function shopView("), game.indexOf("  function buy(")), /corrinStock\.has\(it, hour\)/);
  });
  it("sees the dawn a rest skips to, whenever in the morning the sale was", () => {
    const s = new Stock();
    for (let h = 6.6; h < 7; h += 0.1) s.tick(h);
    s.sold("wpn_stone_pick", 1, 7);
    for (let h = 7; h < 18.5; h += 0.5) s.tick(h);
    assert.equal(s.has("wpn_stone_pick", 18.5), false);
    s.tick(6.6); // the bedroll
    assert.equal(s.left.wpn_stone_pick, 1);
  });
  it("fills the counter once a morning, not again as the stall opens up", () => {
    const s = new Stock();
    const shut = { done: () => 1 } as unknown as Parameters<InstanceType<typeof Stock>["clock"]>[0];
    const open = { done: () => 0 } as unknown as Parameters<InstanceType<typeof Stock>["clock"]>[0];
    s.tick(5);
    s.tick(6.6);
    assert.equal(s.clock(shut, 16), false); // still under the counter
    s.sold("wpn_stone_pick", 1, 6.65);
    s.tick(6.9);
    assert.equal(s.clock(open, 16), true, "the morning is still told, for the windfall");
    assert.equal(s.left.wpn_stone_pick, 0);
  });
  it("is told the hour by the game's clock, every frame it moves", () => {
    const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
    assert.match(game, /hour = \(hour \+ dt \/ 90\) % 24;\s*corrinStock\.tick\(hour\);/);
  });
  it("says in the shop window what is left, what has gone and when it is back", () => {
    const s = new Stock();
    assert.equal(s.tail("cons_bandage"), " · 3\u00a0left");
    assert.equal(s.tail("cons_apple"), "");
    assert.equal(s.sign(), "");
    s.sold("wpn_stone_pick", 1);
    assert.equal(s.tail("wpn_stone_pick"), " · sold\u00a0out");
    assert.equal(s.sign(), " · more at dawn");
    s.restock();
    assert.equal(s.sign(), "");
    const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
    const view = game.slice(game.indexOf("  function shopView("), game.indexOf("  function buy("));
    assert.match(view, /corrinStock\.tail\(it\)/);
    assert.match(view, /corrinStock\.sign\(\)/);
  });
  it("puts what you sell him back on his counter, up to what it holds", () => {
    const s = new Stock();
    for (let i = 0; i < 3; i++) s.sold("mat_leather", 1);
    s.redraw();
    s.bought("mat_leather", 1);
    assert.equal(s.left.mat_leather, 1);
    assert.ok(s.redraw(), "the sold-out tag comes down");
    assert.equal(s.sign(), "");
    s.bought("mat_leather", 40);
    assert.equal(s.left.mat_leather, 3);
    s.bought("mat_iron", 2); // not a thing he lays out
    assert.equal(s.tail("mat_iron"), "");
    const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
    const sell = game.slice(game.indexOf("  function sell("), game.indexOf("  function onlineHud("));
    assert.ok(sell.indexOf('shopId === "hf_corrin"') < sell.indexOf('"vm_sell"'), "which shop is noted when the sale is sent");
    assert.match(sell, /setItems\(r\.items\);[^]*corrinStock\.bought\(s\.def, n, hour\)/);
  });
  it("marks what you sold back as restocked, only while some of it is on the counter", () => {
    const back = (n: number) => ` · restocked · ${n}\u00a0on\u00a0counter`;
    const s = new Stock();
    s.bought("mat_leather", 1); // the counter was already full: nothing came back out
    assert.equal(s.tail("mat_leather"), " · 3\u00a0left");
    for (let i = 0; i < 3; i++) s.sold("mat_leather", 1);
    s.bought("mat_leather", 1);
    assert.equal(s.tail("mat_leather"), back(1));
    s.bought("mat_leather", 1);
    assert.equal(s.tail("mat_leather"), back(2));
    s.sold("mat_leather", 1);
    assert.equal(s.tail("mat_leather"), back(1));
    s.sold("mat_leather", 1);
    assert.equal(s.tail("mat_leather"), " · sold\u00a0out");
    s.sold("cons_bandage", 1);
    s.bought("cons_bandage", 5);
    assert.equal(s.tail("cons_bandage"), back(3), "the number is what is on the counter");
    s.restock(); // a new morning's goods are Corrin's own
    assert.equal(s.tail("cons_bandage"), " · 3\u00a0left");
  });
  it("names the last thing you sold back, for as long as the counter marks it", () => {
    const s = new Stock();
    assert.equal(s.latest(), undefined);
    for (const i of ["mat_leather", "cons_bandage"]) s.sold(i, 2);
    s.bought("mat_leather", 1);
    s.bought("cons_bandage", 1);
    assert.equal(s.latest(), "cons_bandage");
    s.bought("mat_leather", 1);
    assert.equal(s.latest(), "mat_leather");
    s.sold("mat_leather", 3);
    assert.equal(s.latest(), "cons_bandage", "what is still marked");
    s.restock();
    assert.equal(s.latest(), undefined);
  });
  it("names the newest sale still marked, not the first on the list", () => {
    const s = new Stock();
    const three = ["mat_leather", "mat_fibre", "cons_bandage"];
    for (const i of three) s.sold(i, 1);
    for (const i of three) s.bought(i, 1);
    s.sold("cons_bandage", 3);
    assert.equal(s.latest(), "mat_fibre");
    s.sold("mat_fibre", 3);
    assert.equal(s.latest(), "mat_leather");
  });
  it("hangs the board from the right-hand post, and holds it from behind too", () => {
    const board = buildBoard([0, 0, 1, 1], [0, 0], new Matrix4(), new Stock());
    const at = board.geo.getAttribute("position") as BufferAttribute, nor = board.geo.getAttribute("normal") as BufferAttribute;
    const facing = (side: number) => Array.from({ length: board.fixed }, (_, i) => i).filter((i) => nor.getZ(i) * side > 0.5);
    const cordsAndArm = 3 * 6;
    assert.equal(facing(1).length, cordsAndArm);
    assert.ok(facing(-1).length >= cordsAndArm + 6, "their backs, and the board's");
    // the post in STALL_MESH: x 1.35 to 1.50, z 0.84 to 1.00
    const inPost = facing(1).some((i) => at.getX(i) >= 1.35 && at.getX(i) <= 1.5 && at.getZ(i) >= 0.84 && at.getZ(i) <= 1);
    assert.ok(inPost, "the arm comes out of the post");
    for (let i = board.fixed; i < board.corners; i++) assert.ok(at.getX(i) > 1.5, "the board itself clears it");
  });
  it("stands the same words low under the market post and right of the stall, two-sided", () => {
    const stock = new Stock();
    stock.sold("mat_leather", 1);
    stock.bought("mat_leather", 1);
    for (const [frames, low, high] of [[postBoards(new Matrix4()), 0.2, 1.25], [groundBoards(new Matrix4()), -0.01, 1]] as const) {
      const boards = frames.map((m) => buildBoard([0, 0, 1, 1], [0, 0], m, stock, false));
      const faces = boards.map((b) => {
        const at = b.geo.getAttribute("position") as BufferAttribute, nor = b.geo.getAttribute("normal") as BufferAttribute;
        for (let i = 0; i < b.corners; i++) assert.ok(at.getY(i) > low || at.getX(i) === at.getX(0), "off the ground");
        const f = b.fixed + BOARD_FACES.indexOf("mat_leather") * 6;
        for (let i = f; i < f + 6; i++) assert.ok(at.getY(i) > low && at.getY(i) < high, "low enough to stay under a phone's top bar");
        assert.ok(at.getY(f) !== at.getY(f + 1) || at.getX(f) !== at.getX(f + 1), "BACK IN LEATHER is the face out");
        return new Vector3(nor.getX(f), 0, nor.getZ(f)).normalize();
      });
      assert.ok(faces[0].dot(faces[1]) < -0.99, "one face each way");
    }
    const right = groundBoards(new Matrix4())[0].elements;
    assert.ok(right[8] > 0 && right[10] > 0, "turned to those coming from the right");
    const market = readFileSync(new URL("./hearthfen-market.ts", import.meta.url), "utf8");
    assert.match(market, /postBoards\(/);
    assert.match(market, /groundBoards\(/);
  });
  it("keeps the recipe slate's one face out, two-sided, left of the stall and off the ground", () => {
    const boards = recipeBoards(new Matrix4()).map((m) => buildBoard([0, 0, 1, 1], [0, 0], m, new Stock(), false, true));
    const faces = boards.map((b) => {
      assert.equal(b.corners, b.fixed + 12, "two faces");
      const at = b.geo.getAttribute("position") as BufferAttribute, nor = b.geo.getAttribute("normal") as BufferAttribute;
      for (let i = 0; i < b.corners; i++) assert.ok(at.getY(i) > -0.01 && at.getY(i) < 1 && at.getX(i) < -0.7, "low, and left of the middle of the counter");
      assert.ok(at.getY(b.fixed) !== at.getY(b.fixed + 1) || at.getX(b.fixed) !== at.getX(b.fixed + 1), "not folded away");
      return new Vector3(nor.getX(b.fixed), 0, nor.getZ(b.fixed)).normalize();
    });
    assert.ok(faces[0].dot(faces[1]) < -0.99, "one face each way");
  });
  it("turns the slate over when Corrin's fibre is bought, and back when he restocks", () => {
    const stock = new Stock();
    const board = buildBoard([0, 0, 1, 1], [0, 0], new Matrix4(), stock, false, true);
    const at = board.geo.getAttribute("position") as BufferAttribute, nor = board.geo.getAttribute("normal") as BufferAttribute;
    const out = () => [0, 1].filter((f) => { const i = board.fixed + f * 6; return at.getX(i) !== at.getX(i + 1) || at.getY(i) !== at.getY(i + 1); });
    assert.deepEqual(out(), [0]);
    stock.sold("mat_fibre", 1);
    assert.equal(stock.redraw(), true);
    board.pose(at, nor, 0);
    assert.deepEqual(out(), [1]);
    stock.restock();
    board.pose(at, nor, 0);
    assert.deepEqual(out(), [0]);
  });
  it("hangs one chalk face at a time, the one that matches", () => {
    const s = new Stock();
    const open = { done: () => 0 } as unknown as Parameters<InstanceType<typeof Stock>["clock"]>[0];
    const board = buildBoard([0, 0, 1, 1], [0, 0], new Matrix4(), s);
    const at = board.geo.getAttribute("position") as BufferAttribute, nor = board.geo.getAttribute("normal") as BufferAttribute;
    const shown = () => {
      const faces: number[] = [];
      for (let f = 0; f < BOARD_FACES.length; f++) {
        const i = board.fixed + f * 6;
        if (at.getX(i) !== at.getX(i + 1) || at.getY(i) !== at.getY(i + 1)) faces.push(f);
      }
      return faces.map((f) => BOARD_FACES[f]);
    };
    assert.deepEqual(shown(), [null]);
    s.sold("mat_fibre", 1);
    s.bought("mat_fibre", 1);
    board.pose(at, nor, 0);
    assert.deepEqual(shown(), ["mat_fibre"]);
    s.restock();
    board.pose(at, nor, 0);
    assert.deepEqual(shown(), [null]);
    assert.equal(board.corners, at.count);
    assert.ok(open);
    const market = readFileSync(new URL("./hearthfen-market.ts", import.meta.url), "utf8");
    assert.match(market, /c\.pose\(at, normal, first\)/);
  });
  it("is what the game's buy() asks, and tells, for Corrin's stall alone", () => {
    const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
    const buy = game.slice(game.indexOf("  function buy("), game.indexOf("  function sell("));
    assert.match(buy, /shopId === "hf_corrin"/);
    assert.match(buy, /corrinStock\.hold\(itemId, n, hour\)/);
    assert.ok(buy.indexOf("corrinStock.hold(") < buy.indexOf('"vm_buy"'), "asked before the realm is");
    assert.match(buy, /audio\.pickup\(\);\s*(\/\/.*\n\s*)?if \(corrin\) corrinStock\.sold\(itemId, n, hour\);/);
    assert.match(buy, /\.finally\(/);
  });
});

describe("today's want over a reload", () => {
  it("stays met however long you were away, is met only once, and opens with another day", () => {
    const g = globalThis as { localStorage?: unknown }, before = g.localStorage, store = new Map<string, string>([["veyrmarch.char", "ann"]]);
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const stall = () => { const s = new Stock("stall"); s.load(); s.day = 7; return s; };
    const kept = () => JSON.parse(store.get("veyrmarch.market.ann")!);
    try {
      assert.equal(stall().wantOpen(), true);
      stall().bought(wanted(7), 3);
      // a night away refills his counter, but not the want
      const all = kept();
      all.want.at -= AWAY_MS * 4;
      store.set("veyrmarch.market.ann", JSON.stringify(all));
      assert.equal(stall().wantMet(), true);
      assert.equal(stall().wantOpen(), false);
      const again = stall();
      again.bought(wanted(7), 1);
      assert.equal(again.wantOpen(), false, "a second sale of it opens nothing");
      // the newest sale is still the newest after a reload, until laid-out goods are sold
      assert.equal(stall().wantNewest(), true);
      stall().bought("mat_fibre", 1);
      assert.equal(stall().wantNewest(), false);
      // yesterday's note
      all.want.v.day = 6;
      store.set("veyrmarch.market.ann", JSON.stringify(all));
      assert.equal(stall().wantOpen(), true);
      // another character's want is their own
      stall().bought(wanted(7), 1);
      store.set("veyrmarch.char", "bea");
      assert.equal(stall().wantOpen(), true);
    } finally { g.localStorage = before; }
  });
});
