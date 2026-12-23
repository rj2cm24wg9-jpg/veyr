import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Float32BufferAttribute } from "three";
import { Matrix4 } from "three";
import { AWAY_MS, STOCK, Stock, UNITS, buildTags } from "./hearthfen-stock.ts";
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
