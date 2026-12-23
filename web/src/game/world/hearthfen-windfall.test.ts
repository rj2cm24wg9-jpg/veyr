import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Float32BufferAttribute, Matrix4 } from "three";
import { STATIONS } from "../data/zones.ts";
import { Colliders } from "./collide.ts";
import { MARKET, SIGNS, buildMarket, signReads, unpackMarket } from "./hearthfen-market.ts";
import { Stock } from "./hearthfen-stock.ts";
import { Closing } from "./hearthfen-closing.ts";
import { APPLES, BASKET_AT, CARD_CORNERS, HAND_IN, Windfall, buildWindfall, windfall } from "./hearthfen-windfall.ts";
import { APPLES_MESH, BASKET_MESH, BOW_0_MESH, COIL_0_MESH, GOODS_MESH, HEAP_MESH, HIDE_0_MESH, PICK_0_MESH, ROLL_0_MESH } from "./hearthfen-market-meshes.ts";

const col = () => {
  const ctx = { batch: { add: () => {} }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  buildMarket(ctx as never);
  return ctx.col;
};
const blocked = (c: Colliders, x: number, z: number, r: number) => { const p = c.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) > 1e-6; };

describe("Corrin's windfall", () => {
  it("lies where a player can walk up to it without fighting another prompt", () => {
    const c = col();
    assert.equal(APPLES.length, 5);
    APPLES.forEach(([x, z], i) => {
      assert.ok(!blocked(c, x, z, 0.45), `${i} is inside something`);
      for (const s of STATIONS.filter((t) => t.zone === "over")) assert.ok(Math.hypot(x - s.x, z - s.z) > Math.min(2.8, s.r) + 0.3, `${i} at ${s.name}`);
      for (const [cx, cz] of [[4.6, -4.2], [4.8, -6.4]]) assert.ok(Math.hypot(x - cx, z - cz) > 2.4, `${i} under Corrin`);
      assert.ok(Math.hypot(x - MARKET.board.x, z - MARKET.board.z) > 4.5, `${i} hides the noticeboard's prompt`);
      for (const [sx, sz, , mark] of SIGNS) assert.ok(Math.hypot(x - sx, z - sz) > 1.9, `${i} at the ${mark} post`);
      for (const [j, [ox, oz]] of APPLES.entries()) if (j !== i) assert.ok(Math.hypot(x - ox, z - oz) > 2.5);
    });
    // the barrow is solid: the reach must pass its sides
    assert.ok(HAND_IN.r > Math.hypot(MARKET.barrow.w / 2, 0) + 0.8);
  });
  it("can be handed in looking at it: the barrow's own box must not hide its prompt in first person", () => {
    const c = col(), barrow = new Windfall().uses(() => {})[5];
    let tried = 0;
    for (let a = 0; a < 24; a++) for (const d of [1.2, 1.6, 2.1]) {
      const x = HAND_IN.x + Math.sin((a / 24) * Math.PI * 2) * d, z = HAND_IN.z + Math.cos((a / 24) * Math.PI * 2) * d;
      if (blocked(c, x, z, 0.4)) continue;
      tried++;
      // the game's own sight test: the line is checked up to the target's near face
      const dx = barrow.x - x, dz = barrow.z - z;
      for (let i = 0.18; i < d - barrow.radius; i += 0.12) assert.ok(!c.hit(x + (dx * i) / d, z + (dz * i) / d, 0), `hidden from ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    assert.ok(tried > 20);
  });
  it("stands its basket on the counter, clear of the goods", () => {
    const b = unpackMarket(BASKET_MESH);
    b.computeBoundingBox();
    const r = Math.max(b.boundingBox!.max.x, -b.boundingBox!.min.x, b.boundingBox!.max.z, -b.boundingBox!.min.z);
    const [bx, by, bz] = BASKET_AT;
    assert.ok(Math.abs(by + b.boundingBox!.min.y - 0.9) < 0.015, "on the counter top");
    assert.ok(bz + r <= 1.05 && Math.abs(bx) + r <= 1.55, "on the counter");
    for (const m of [GOODS_MESH, PICK_0_MESH, BOW_0_MESH, HIDE_0_MESH, ROLL_0_MESH, COIL_0_MESH]) {
      const p = unpackMarket(m).getAttribute("position");
      for (let t = 0; t < p.count; t += 3) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) {
        const u = i / 6, v = j / 6, at = (k: "getX" | "getY" | "getZ") => p[k](t) * (1 - u - v) + p[k](t + 1) * u + p[k](t + 2) * v;
        if (at("getY") > 0.915 && at("getY") < 1.1) assert.ok(Math.hypot(at("getX") - bx, at("getZ") - bz) > r - 0.005, "runs into the goods");
      }
    }
  });
  it("is one round: gather five, tip them in, and it is done until dawn", () => {
    const w = new Windfall(), said: string[] = [], uses = w.uses((t) => said.push(t));
    const apples = uses.slice(0, 5), barrow = uses[5];
    assert.equal(barrow.label(), null);
    apples.forEach((a, i) => {
      assert.equal(a.label(), "Pick up the windfall");
      a.act();
      assert.equal(a.label(), null);
      a.act(); // twice is once
      assert.equal(w.carried, i + 1);
      assert.equal(barrow.label() !== null, i === 4);
    });
    barrow.act();
    assert.ok(w.given);
    // the thanks can be overwritten by any other message: it can be read again for as long as the heap stands
    assert.equal(barrow.label(), "Read Corrin's note");
    said.push("The bell rings.");
    barrow.act();
    assert.match(said.at(-1)!, /Corrin/);
    for (const t of said) assert.ok(t.length <= 80, t);
    assert.match(said.at(-1)!, /Corrin/);
    w.reset();
    assert.equal(w.given, false);
    assert.equal(apples[0].label(), "Pick up the windfall");
  });
  it("shows what is lying, then what was given", () => {
    const w = new Windfall();
    const made = buildWindfall((m) => unpackMarket(m), [0.5, 0.5], () => 0, new Matrix4(), new Matrix4(), w);
    const at = new Float32BufferAttribute(new Float32Array(made.corners * 3), 3), nor = new Float32BufferAttribute(new Float32Array(made.corners * 3), 3);
    const size = (m: string) => unpackMarket(m).getAttribute("position").count;
    const sizes = [...APPLES.map(() => size(APPLES_MESH)), size(HEAP_MESH), size(BASKET_MESH), CARD_CORNERS];
    assert.equal(made.corners, sizes.reduce((a, b) => a + b));
    const shown = () => {
      made.pose(at, nor, 0);
      let from = 0;
      return sizes.map((n) => { const p = at.array.slice(from * 3, (from += n) * 3); return +p.some((v, k) => v !== p[k % 3]); }).join("");
    };
    assert.equal(shown(), "11111000");
    w.uses(() => {})[2].act();
    assert.equal(shown(), "11011000");
    w.uses(() => {}).slice(0, 5).forEach((u) => u.act());
    w.uses(() => {})[5].act();
    assert.equal(shown(), "00000111");
  });
  it("stands the card on top of its stake, not through it", () => {
    const made = buildWindfall((m) => unpackMarket(m), [0.5, 0.5], () => 0, new Matrix4(), new Matrix4(), (() => { const w = new Windfall(); w.given = true; return w; })());
    const at = made.geo.getAttribute("position"), first = made.corners - CARD_CORNERS;
    const ys = (from: number) => Array.from({ length: 6 }, (_, k) => at.getY(first + from + k));
    for (const face of [0, 12]) assert.ok(Math.max(...ys(face)) <= Math.min(...ys(face + 6)) + 1e-6);
  });
  it("is offered with the signs, and the market post says so while apples lie", () => {
    windfall.reset();
    const said: string[] = [], reads = signReads((t) => said.push(t), () => false);
    assert.equal(reads.length, SIGNS.length + 6);
    const market = reads[SIGNS.findIndex((s) => s[3] === "trade")];
    market.act();
    assert.match(said.at(-1)!, /apples/);
    assert.ok(said.at(-1)!.length <= 80);
    windfall.given = true;
    market.act();
    assert.match(said.at(-1)!, /Corrin trades/);
  });
  it("spills again when the stall restocks", () => {
    const s = new Stock(), c = new Closing();
    c.at = 8;
    assert.equal(s.clock(c, 16), false);
    c.at = 0;
    assert.equal(s.clock(c, 16), true);
    assert.equal(s.clock(c, 16), false);
  });
});
