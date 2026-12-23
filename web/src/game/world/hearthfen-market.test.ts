import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { BufferGeometry } from "three";
import { Colliders } from "./collide.ts";
import { SHOPS } from "../data/shops.ts";
import { MARKET, PAPERS, SIGNS, buildMarket, unpackMarket } from "./hearthfen-market.ts";
import { BARROW_MESH, BOARD_MESH, STALL_MESH } from "./hearthfen-market-meshes.ts";

function build() {
  const added: [string, BufferGeometry][] = [];
  const ctx = { batch: { add: (k: string, _m: unknown, g: BufferGeometry) => void added.push([k, g]) }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  const market = buildMarket(ctx as never);
  return { added, ctx, market };
}
const tris = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;

describe("Hearthfen market", () => {
  it("adds no draw of its own: every solid piece joins a batch the village already draws", () => {
    assert.deepEqual([...new Set(build().added.map(([k]) => k))].sort(), ["flat", "planks", "window"]);
  });

  it("stays small, and smaller on Low", () => {
    const all = [STALL_MESH, BOARD_MESH, BARROW_MESH].map((m) => [tris(unpackMarket(m)), tris(unpackMarket(m, true))]);
    for (const [full, low] of all) assert.ok(low < full);
    assert.ok(all.reduce((n, [f]) => n + f, 0) <= 1800);
    assert.ok(all.reduce((n, [, l]) => n + l, 0) <= 1200);
  });

  it("stands on the ground and is painted", () => {
    for (const m of [STALL_MESH, BOARD_MESH, BARROW_MESH]) {
      const g = unpackMarket(m), c = g.getAttribute("color");
      g.computeBoundingBox();
      assert.ok(Math.abs(g.boundingBox!.min.y) < 0.08);
      for (let i = 0; i < c.count * 3; i++) assert.ok(c.array[i] >= 0 && c.array[i] <= 1);
      for (const v of g.getAttribute("normal").array) assert.ok(Number.isFinite(v));
    }
  });

  it("hangs two lanterns over the stall and one at the noticeboard", () => {
    const { ctx } = build();
    assert.equal(ctx.lamps.length, 3);
    assert.equal(ctx.glows.length, 3);
  });

  it("leaves the road, the trader and his neighbours room to walk", () => {
    const { ctx } = build();
    for (const [x, z] of SIGNS) ctx.col.circle(x, z, 0.15);
    const free = (x: number, z: number, r = 0.4) => { const p = ctx.col.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
    for (let z = -26; z < 4; z += 0.5) assert.ok(free(1.4, z, 0.8), `road at ${z}`);
    const shop = SHOPS.find((s) => s.id === "hf_corrin")!;
    assert.ok(free(shop.x, shop.z));
    const npcs = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8");
    const stops = [...npcs.matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g)].map((m) => [+m[1], +m[2]]);
    assert.ok(stops.length > 20);
    for (const [x, z] of stops) assert.ok(free(x, z), `stop ${x}, ${z}`);
  });

  it("knows what ground it covers", () => {
    const { market } = build();
    for (const s of Object.values(MARKET)) assert.ok(market.covers(s.x, s.z));
    assert.ok(!market.covers(1.4, -12));
  });

  it("keeps every paper on the planks, on its own part of the sheet, and off its neighbours", () => {
    for (const p of PAPERS) {
      assert.ok(Math.abs(p.x) + p.w / 2 < 1.12 && p.y + p.h / 2 < 2.1 && p.y - p.h / 2 > 0.82, p.id);
      assert.ok(p.px[0] >= 512 && p.px[0] + p.px[2] <= 1024 && p.px[1] + p.px[3] <= 512, p.id);
      assert.ok(Math.abs(p.px[2] / p.px[3] - p.w / p.h) < 0.06, `${p.id} is stretched`);
      for (const q of PAPERS) {
        if (p === q) continue;
        assert.ok(Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2, `${p.id} covers ${q.id}`);
        assert.ok(p.px[0] + p.px[2] <= q.px[0] || q.px[0] + q.px[2] <= p.px[0] || p.px[1] + p.px[3] <= q.px[1] || q.px[1] + q.px[3] <= p.px[1], `${p.id} is painted over ${q.id}`);
      }
    }
  });

  it("keeps all seven signs, with one draw between them", () => {
    assert.deepEqual(SIGNS.map((s) => s[3]).sort(), ["anvil", "bed", "bench", "east", "hive", "north", "trade"]);
  });
});
