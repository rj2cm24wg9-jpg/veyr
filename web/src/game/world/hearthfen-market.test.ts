import { STATIONS } from "../data/zones.ts";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { BufferGeometry } from "three";
import { Colliders } from "./collide.ts";
import { SHOPS } from "../data/shops.ts";
import { BOARD_FACES, WANTS, corrinStock, wanted } from "./hearthfen-stock.ts";
import { ITEMS, RECIPES } from "../data/items.ts";
import { SELL_RATE } from "../data/shops.ts";
import { signReads, slateLines, HANGING_NOTICE, MARKET, PAPERS, SIGNS, SIGN_BOARD, buildMarket, signLayout, unpackMarket } from "./hearthfen-market.ts";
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
    for (const [x, z] of [[3.9, -8.1], [5.83, -1.27], [3.97, -5.44]]) assert.ok(!free(x, z, 0.1), "the low boards are solid");
    const npcs = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8");
    const stops = [...npcs.matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g)].map((m) => [+m[1], +m[2]]);
    assert.ok(stops.length > 20);
    for (const [x, z] of stops) assert.ok(free(x, z), `stop ${x}, ${z}`);
  });

  it("knows what ground it covers", () => {
    const { market } = build();
    for (const s of Object.values(MARKET)) assert.ok(market.covers(s.x, s.z));
    assert.ok(!market.covers(1.4, -12));
    for (const [x, z] of [[3.9, -8.1], [5.83, -1.27], [3.97, -5.44]]) assert.ok(market.covers(x, z), "no grass through the low boards");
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

// Read on a phone from the lane, 11 cm capitals were six or seven pixels tall.
describe("the Stone Pick's slate", () => {
  it("says what the bench asks, whatever has been sold or bought", () => {
    assert.deepEqual(slateLines(), ["STONE PICK", "3 FLINT", "2 WOOD", "1 FIBRE"]);
    const source = readFileSync(new URL("./hearthfen-market.ts", import.meta.url), "utf8");
    assert.match(source, /recipeBoards\(chalkAt\)/);
    assert.match(source, /slateLines\(bought\)\.forEach/);
    assert.deepEqual(slateLines(true), ["STONE PICK", "3 FLINT", "2 WOOD", "FIBRE BOUGHT"]);
    // room on the sheet for the whole slate, under the seven chalk faces
    const [w, h] = source.match(/const SHEET = \{ w: (\d+), h: (\d+) \}/)!.slice(1).map(Number);
    assert.ok(w >= 146 * BOARD_FACES.length && h >= 512 + 128 + 128, `${w}x${h}`);
  });
});

describe("the signposts can be read from the lane", () => {
  it("letters every post with capitals at least 20 cm high that stay on the board", () => {
    assert.equal(SIGN_BOARD.w / SIGN_BOARD.h, 2, "the painted cell is 2:1, so anything else stretches it");
    for (const [, , , mark] of SIGNS) {
      const { lines, icon } = signLayout(mark);
      assert.ok(lines.length >= 1 && lines.length <= 2, mark);
      let above = icon ? 60 : 8;
      for (const { text, size, y, max } of lines) {
        const cap = size * 0.7;
        assert.ok((cap / 128) * SIGN_BOARD.h >= 0.2, `${mark}: ${text} is ${((cap / 128) * SIGN_BOARD.h).toFixed(2)} m`);
        // the gold frame leaves 236 px. A Cinzel capital is up to 0.8 em (measured), and canvas narrows a line to `max`
        assert.ok(max <= 230, `${mark}: ${text} is painted over the frame`);
        assert.ok((text.length * size * 0.8) / max <= 1.25, `${mark}: ${text} would be squashed`);
        assert.ok(y - cap >= above && y <= 118, `${mark}: ${text} is crowded`);
        above = y;
      }
    }
    assert.deepEqual(signLayout("bench").lines.map((l) => l.text), ["WORK", "BENCH"]);
    assert.deepEqual(signLayout("north").lines.map((l) => l.text), ["NORTH", "GATE"]);
  });
});

// The HIVES post stood inside Old Penn's house, where nobody ever saw it.
describe("the signposts stand in the open", () => {
  it("keeps every post and both ends of its board outside every house", () => {
    const src = readFileSync(new URL("./overworld.ts", import.meta.url), "utf8");
    const num = (s: string) => Function(`return (${s.replace(/Math\.PI/g, String(Math.PI))})`)() as number;
    const houses = [...src.matchAll(/buildVillageHouse\(ctx, ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+),/g)].map((m) => m.slice(1, 6).map(num));
    assert.ok(houses.length >= 8, "found the village");
    for (const [sx, sz, yaw, mark] of SIGNS) {
      for (const along of [-SIGN_BOARD.w / 2, 0, SIGN_BOARD.w / 2]) {
        const px = sx + along * Math.cos(yaw), pz = sz - along * Math.sin(yaw);
        for (const [x, z, w, d, rot] of houses) {
          const dx = px - x, dz = pz - z, lx = dx * Math.cos(rot) - dz * Math.sin(rot), lz = dx * Math.sin(rot) + dz * Math.cos(rot);
          assert.ok(Math.abs(lx) > w / 2 + 0.25 || Math.abs(lz) > d / 2 + 0.25, `${mark} is in the house at ${x}, ${z}`);
        }
      }
    }
  });
});

// Bramble walked with his head through the end of the wider workbench board.
describe("the signboards are out of the villagers' way", () => {
  it("keeps every board clear of every walking leg", () => {
    const npcs = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8");
    const loops = [...npcs.matchAll(/stops: \[(.*?)\],\s*\n/g)].map((m) => [...m[1].matchAll(/x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((q) => [+q[1], +q[2]]));
    assert.ok(loops.length > 8);
    const clear = (px: number, pz: number) => loops.every((l) => l.every(([ax, az], i) => {
      const [bx, bz] = l[(i + 1) % l.length], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(px - ax - dx * t, pz - az - dz * t) >= 0.3;
    }));
    for (const [x, z, yaw, mark] of SIGNS)
      for (let a = -SIGN_BOARD.w / 2; a <= SIGN_BOARD.w / 2 + 1e-9; a += SIGN_BOARD.w / 10)
        assert.ok(clear(x + a * Math.cos(yaw), z - a * Math.sin(yaw)), `${mark} board is on a walking leg`);
  });
});

it("hangs the noticeboard's sign at the painted cell's own 2:1", () => {
  assert.equal(HANGING_NOTICE.w / HANGING_NOTICE.h, 2);
});

// P06 (opening hour) and Direction Review §6 "next minute": a signpost says what you can do where it points.
describe("reading a signpost", () => {
  const said: string[] = [];
  let open = false;
  const reads = signReads((t) => said.push(t), () => open);
  const read = (mark: string) => { const it = reads[SIGNS.findIndex((s) => s[3] === mark)]; it.act(); return { it, text: said.at(-1)! }; };
  it("offers one reading at the foot of every post, giving way to anything else in reach", () => {
    // the windfall's own prompts follow the posts (hearthfen-windfall.test.ts counts them)
    reads.slice(0, SIGNS.length).forEach((it, i) => {
      assert.deepEqual([it.x, it.z], [SIGNS[i][0], SIGNS[i][1]]);
      assert.equal(it.fallback?.(), true);
      assert.match(it.label()!, /^Read the sign · /);
    });
  });
  it("says it in one short message", () => {
    for (const [, , , mark] of SIGNS) assert.ok(read(mark).text.length <= 80, read(mark).text);
  });
  it("gives a receipt at the market post once something is sold back, and the next step", () => {
    corrinStock.day = 1; // copper wanted, so leather and the bow are plain sales
    const post = () => read("trade");
    // no room for it: still told, and nothing on the counter changes
    corrinStock.bought("mat_leather", 1);
    assert.equal(post().it.label(), "Market · Leather sold");
    assert.equal(post().text, "Leather sold, counter full. Stone Pick: 3 flint, 2 wood, 1 fibre.");
    assert.equal(corrinStock.left.mat_leather, 3);
    assert.equal(corrinStock.latest(), undefined);
    corrinStock.sold("mat_leather", 1);
    assert.equal(post().it.label(), "Read the sign · Market");
    corrinStock.bought("mat_leather", 1);
    assert.equal(post().it.label(), "Market · Leather back");
    assert.equal(post().text, "1 Leather back, 3 on sale. Stone Pick: 3 flint, 2 wood, 1 fibre.");
    const pick = RECIPES.find((r) => r.out === "wpn_stone_pick")!;
    assert.deepEqual(pick.inputs.map((i) => `${i.n} ${i.id.slice(4)}`), ["3 flint", "2 wood", "1 fibre"]);
    corrinStock.sold("wpn_hunting_bow", 1);
    corrinStock.bought("wpn_hunting_bow", 1);
    assert.ok(post().text.length <= 70, post().text);
    corrinStock.sold("wpn_stone_pick", 1);
    assert.equal(post().text, "1 Hunting Bow back, 1 on sale. Copper needs a Stone Pick or better.");
    // the newest sale is the one told, and a restock forgets it
    corrinStock.bought("cons_bandage", 2);
    assert.equal(post().it.label(), "Market · Bandage sold");
    corrinStock.restock();
    assert.equal(post().it.label(), "Read the sign · Market");
    assert.match(post().text, /apples|Corrin trades/);
  });
  it("names today's want at the post, and says when he has it", () => {
    corrinStock.day = 1; // a copper day
    // the apples are still down (nothing has given them): the want, them and the pick, all in one short message
    assert.equal(read("trade").text, "Want Copper. Gather 5 apples. Stone Pick: 3 flint, 2 wood, 1 fibre.");
    corrinStock.day = 2;
    assert.ok(read("trade").text.startsWith("Want Leather. ") && read("trade").text.length <= 70, read("trade").text);
    corrinStock.day = 1;
    corrinStock.bought("mat_copper", 1);
    assert.equal(corrinStock.redraw(), true, "the boards take WANTED down");
    assert.equal(read("trade").it.label(), "Market · Copper sold");
    assert.equal(read("trade").text, "Copper sold. Next want: Leather. Stone Pick: 3 flint, 2 wood, 1 fibre.");
    // a later sale of laid-out goods takes the post over
    corrinStock.bought("mat_leather", 1);
    assert.equal(read("trade").it.label(), "Market · Leather sold");
    corrinStock.restock();
    assert.equal(read("trade").it.label(), "Market · Copper sold", "a restock does not open the want again");
    // and a leather day is met by leather, though he lays it out too
    corrinStock.day = 2;
    corrinStock.bought("mat_leather", 1);
    assert.equal(read("trade").text, "Leather sold. Next want: Copper. Stone Pick: 3 flint, 2 wood, 1 fibre.");
    corrinStock.restock();
  });
  it("only ever wants what he will pay for", () => {
    for (const w of WANTS) assert.ok(Math.floor(ITEMS[w].value * SELL_RATE) >= 1, w);
    assert.equal(new Set([0, 1].map((d) => wanted(d))).size, 2);
  });
  it("can be read from in front of its painted face, out of every station's reach", () => {
    // standing before the SMITHY post offered only the workbench
    for (const [x, z, yaw, mark] of SIGNS) {
      const px = x + Math.sin(yaw) * 1.1, pz = z + Math.cos(yaw) * 1.1;
      for (const st of STATIONS.filter((t) => t.zone === "over"))
        assert.ok(Math.hypot(px - st.x, pz - st.z) > Math.min(2.8, st.r), `${mark}: ${st.name} answers instead`);
    }
  });
  it("calls the trophies' owners what the rack calls them", () => {
    // six hang there, and only Bram is named a warden
    assert.match(readFileSync(new URL("../data/renown.ts", import.meta.url), "utf8"), /the great ones/);
    assert.match(read("bed").text, /the great ones/);
  });
  it("tells the truth about the bench, the forge and the east road", () => {
    const recipes = readFileSync(new URL("../data/items.ts", import.meta.url), "utf8");
    assert.match(recipes, /recipe_stone_pick".*station: "bench", inputs: \[\{ id: "mat_flint", n: 3 \}, \{ id: "mat_wood", n: 2 \}, \{ id: "mat_fibre", n: 1 \}\]/);
    assert.match(read("bench").text, /3 flint, 2 wood and 1 fibre/);
    assert.match(recipes, /recipe_copper_pick".*station: "forge"/);
    assert.match(read("anvil").text, /copper/);
    assert.match(read("east").text, /barred/);
    open = true;
    assert.doesNotMatch(read("east").text, /barred/);
  });
});
