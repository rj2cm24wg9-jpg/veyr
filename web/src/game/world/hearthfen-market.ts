import { buildWindfall, windfall } from "./hearthfen-windfall.ts";
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, Vector3,
  type BufferAttribute, type DirectionalLight, type ShaderMaterial,
} from "three";
import { boxUV, merge, tint } from "../engine/kit.ts";
import { lowTier } from "../engine/lowTier.ts";
import { tag } from "../engine/tag.ts";
import { Closing, ROLL, SUPPER, blocks, buildClosing } from "./hearthfen-closing.ts";
import { Flock, buildDoves, doves } from "./hearthfen-doves.ts";
import { RECIPES } from "../data/items.ts";
import { BOARD_FACES, buildBoard, BOARD, buildTags, corrinStock, groundBoards, postBoards, recipeBoards, wanted } from "./hearthfen-stock.ts";
import { SWAY_REACH, Sway, buildSway, type Hung } from "./hearthfen-sway.ts";
import { trodden } from "./hearthfen-ground.ts";
import { buildLanterns, byHand } from "./hearthfen-lanterns.ts";
import { BARROW_MESH, BOARD_MESH, STALL_MESH } from "./hearthfen-market-meshes.ts";
import { paving } from "./hearthfen-paving.ts";
import { HOOKS_MESH, PAIL_MESH } from "./hearthfen-well-meshes.ts";
import type { Ctx } from "./props";

/**
 * Hearthfen's market: the first thing on the road in from the south gate. Corrin's stall with his real stock on it, a
 * noticeboard that says who is who, a farm barrow, and painted signs with words on them.
 *
 * Everything solid joins the village's own batches, so it adds no draw. The seven signs used to be one draw each; they
 * and the noticeboard's papers now share one painted sheet and one mesh. Scenery only: nothing here is saved or sent.
 */
export const MARKET = {
  stall: { x: 6.4, z: -4.5, yaw: -Math.PI / 2 + 0.2, w: 3.2, d: 2 },
  board: { x: 5, z: -12.4, yaw: -2.29, w: 2.7, d: 0.5 },
  barrow: { x: 7.9, z: -9.4, yaw: 0.7, w: 1.6, d: 2 },
} as const;

/** The well: its yard is in hearthfen-well.ts; its sign and bucket hang with the others here. */
export const WELL = { x: -3.6, z: -6, yaw: Math.PI - 0.52 } as const;

/** The middle of the lane between the stall and the well; its x runs from one to the other. */
const CROSSING = { x: 0.75, z: -5.05, yaw: -0.2 } as const;

/** Where the doves feed: on the old paving, clear of Corrin's two stops. */
export const FEED = [[2.3, -3.9], [2.9, -5.4], [2.0, -4.9], [2.9, -2.9], [2.2, -5.9], [3.2, -4.6], [2.1, -3.0], [3.3, -6.6]] as const;
/** Where they fly to: along the awning and the noticeboard's ridge, in the piece's own metres. */
export const PERCHES = [
  ["stall", -1.1, 2.45, 0.1], ["board", 1.3, 2.64, 0], ["stall", 0.2, 2.53, -0.35], ["board", -0.8, 2.64, 0], ["stall", 1.15, 2.43, 0.2],
  ["stall", -0.45, 2.41, 0.3], ["board", 0.85, 2.64, 0], ["stall", 0.7, 2.57, -0.5],
] as const;

/** The market's one clock: its colliders are laid with the ground, its moving pieces with the signs. */
const closings = new WeakMap<Ctx, Closing>();
const closingOf = (ctx: Ctx) => closings.get(ctx) ?? closings.set(ctx, new Closing()).get(ctx)!;

type Mark = "anvil" | "bench" | "hive" | "bed" | "north" | "east" | "trade" | "notice";
/** x, z, yaw (the painted face looks along it), mark */
export const SIGNS: readonly (readonly [number, number, number, Mark])[] = [
  [9.5, 11.8, -0.3, "anvil"], [3.75, 15.8, 0.3, "bench"], [11.4, -11.0, -1.1, "hive"], [-7.0, -9.6, 1.4, "bed"],
  [4.2, 27.6, Math.PI, "north"], [27.5, 3.4, -Math.PI / 2, "east"], [3.9, -8.1, -2.45, "trade"],
];
const WORDS: Record<Mark, string> = {
  anvil: "SMITHY", bench: "WORKBENCH", hive: "HIVES", bed: "HOME", north: "NORTH GATE", east: "EAST ROAD", trade: "MARKET", notice: "NOTICES",
};
const MARKS = Object.keys(WORDS) as Mark[];

/** What reading each post tells you: who or what is that way, and what you can do there. */
const READS: Record<Exclude<Mark, "notice">, (open: boolean) => string> = {
  anvil: () => "Mara's Forge: work your copper and iron into blades and picks.",
  bench: () => "Workbench: a Stone Pick takes 3 flint, 2 wood and 1 fibre.",
  hive: () => "Old Penn's hives, and the lean-to where the honey is pressed.",
  bed: () => "Home. Fell one of the great ones and its trophy hangs by your door.",
  north: () => "North Gate: the long road to Cookie's Castle.",
  east: (open) => open ? "East Road: the Kingsroad, on to the Kingdom." : "East Road: the Kingsroad, barred until the Green Gate opens.",
  trade: () => "Market: Corrin trades here. News is pinned to the noticeboard.",
};

const titled = (words: string) => words.toLowerCase().replace(/(^| )./g, (c) => c.toUpperCase());
/** The step after trading: the pick's makings while his is still on the counter, what it is for once it has gone. */
const nextStep = () => (corrinStock.left.wpn_stone_pick ? "Stone Pick: 3 flint, 2 wood, 1 fibre." : "Copper needs a Stone Pick or better.");
/** What the market post says once you have sold Corrin something: what he has of it, and the pick that comes next. */
function receipt() {
  const over = corrinStock.over(), item = over ?? corrinStock.latest();
  const next = nextStep();
  // today's want is told while it is the newest thing sold, or the only one
  if (corrinStock.wantMet() && (corrinStock.wantNewest() || !item)) {
    const name = titled(WANT_WORDS[wanted(corrinStock.day)].join(" ")), then = titled(WANT_WORDS[wanted(corrinStock.day + 1)].join(" "));
    return { tag: `${name} sold`, text: `${name} sold. Next want: ${then}. ${next}` };
  }
  if (!item) return;
  const name = titled(CHALK_WORDS[item].join(" "));
  if (over) return { tag: `${name} sold`, text: `${name} sold, counter full. ${next}` };
  return { tag: `${name} back`, text: `${corrinStock.yours(item)} ${name} back, ${corrinStock.left[item]} on sale. ${next}` };
}

/** What the market post says with nothing sold to tell of: the windfall while there is one, and today's want. */
function market(given: boolean) {
  const want = corrinStock.wantOpen() ? titled(WANT_WORDS[wanted(corrinStock.day)].join(" ")) : undefined;
  // a message is up for three seconds: as few words as keep the want, the count and the makings
  if (!given) return want ? `Want ${want}. Gather 5 apples. ${nextStep()}` : "Corrin's apples are down in the lane. Gather five into his barrow.";
  return want ? `Corrin trades. Want: ${want}. ${nextStep()}` : READS.trade(false);
}

/** The signposts as things to press. A reading gives way to any person, station or find in reach. */
export function signReads(say: (text: string) => void, gateOpen: () => boolean) {
  const signs = SIGNS.map(([x, z, , mark]) => ({
    x, z, r: 1.8, fallback: () => true,
    label: () => {
      const sold = mark === "trade" && receipt();
      return sold ? `${titled(WORDS[mark])} · ${sold.tag}` : `Read the sign · ${titled(WORDS[mark])}`; // the desk's button cuts a long one off
    },
    // the market post tells of what you last sold him, then of the windfall while there is one
    act: () => say(mark === "trade" ? receipt()?.text ?? market(windfall.given) : READS[mark as keyof typeof READS](gateOpen())),
  }));
  return [...signs, ...windfall.uses(say)];
}

/** A signpost's board, in metres. It has the painted cell's 2:1. */
export const SIGN_BOARD = { w: 1.5, h: 0.75 } as const;
/** The one that swings over the noticeboard: the same 2:1. */
export const HANGING_NOTICE = { w: 1.1, h: 0.55 } as const;

/** What is lettered where on a signpost's 256×128 cell. One word goes under its picture; a longer name takes both lines.
 * `max` is the width canvas narrows a line to, so that no font's letters reach the gold frame. */
export function signLayout(mark: Mark) {
  const words = mark === "bench" ? ["WORK", "BENCH"] : WORDS[mark].split(" "), max = 226;
  if (words.length > 1) return { icon: false, lines: words.map((text, i) => ({ text, size: 52, y: 58 + i * 54, max })) };
  const [text] = words;
  return { icon: true, lines: [{ text, size: Math.min(58, Math.floor(240 / (text.length * 0.72))), y: 112, max }] };
}

/** Every paper on the board: where it lies on the sheet (pixels) and on the planks (metres from the board's middle, turned a little). */
export const PAPERS = [
  { id: "folk", px: [512, 0, 272, 352], x: 0.02, y: 1.47, w: 0.86, h: 1.11, turn: 0.012 },
  { id: "wolves", px: [784, 0, 176, 224], x: -0.76, y: 1.6, w: 0.56, h: 0.71, turn: -0.05 },
  { id: "trade", px: [784, 224, 208, 128], x: 0.8, y: 1.79, w: 0.6, h: 0.37, turn: -0.04 },
  { id: "bell", px: [512, 352, 192, 160], x: 0.78, y: 1.3, w: 0.54, h: 0.45, turn: 0.07 },
  { id: "scrap", px: [704, 352, 160, 96], x: -0.74, y: 1.05, w: 0.46, h: 0.28, turn: 0.06 },
] as const;
const SHEET = { w: 1024, h: 768 };
/** The chalkboard at Corrin's stall: a face for each of BOARD_FACES, side by side along the foot of the sheet. */
const FACE_W = 146, CHALK = [0, 512, FACE_W * BOARD_FACES.length, 128] as const;
const CHALK_WORDS: Record<string, readonly string[]> = { mat_leather: ["LEATHER"], cons_bandage: ["BANDAGE"], mat_fibre: ["FIBRE"], wpn_stone_pick: ["STONE", "PICK"], wpn_hunting_bow: ["HUNTING", "BOW"] };
const WANT_WORDS: Record<ReturnType<typeof wanted>, readonly string[]> = { mat_leather: ["LEATHER"], mat_copper: ["COPPER"] };
/** The slate with the Stone Pick's makings, under the chalk strip. */
const SLATE = [0, CHALK[1] + CHALK[3], 296, 128] as const; // two faces side by side
/** What the slate says, from the bench's own recipe: and once Corrin's fibre has been bought today, that it has. */
export const slateLines = (bought = false) => {
  const pick = RECIPES.find((r) => r.out === "wpn_stone_pick")!;
  return ["STONE PICK", ...pick.inputs.map((i) => (bought && i.id === "mat_fibre" ? "FIBRE BOUGHT" : `${i.n} ${i.id.slice(4).toUpperCase()}`))];
};
/** a plain patch of the sheet, for what is only painted by its corners */
const WHITE = [944, 440, 64, 64] as const;

/** and one of the stall's shutters, which both leaves share */
const LEAF = [868, 354, 152, 82] as const;
/** and the well's own board */
const WATER = [706, 450, 234, 60] as const;
/** and Corrin's SOLD OUT tag */
const SOLD = [960, 0, 64, 48] as const;
/** Corrin's thank-you card, under it on the sheet. */
const THANK_YOU = [960, 52, 64, 36] as const;

/** Reads what tools/asset-pipeline/hearthfen_kit.py packed: shared points (11, 10 and 11 bits across the piece), three 5-bit shades a face, the piece's colours (16-bit), which one each face has, the way from its first corner to the other two, and the steps from one first corner to the next. The faces Low leaves out come last. */
export function unpackMarket(packed: string, low = false) {
  const raw = atob(packed);
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer), u16 = (at: number) => view.getUint16(at, true);
  const points = u16(0), all = u16(2), count = low ? u16(4) : all;
  const shade = 18 + points * 4, paint = shade + all * 2, pick = paint + 2 + u16(paint) * 2, ways = pick + all;
  const pos = new Float32Array(count * 9), col = new Float32Array(count * 9);
  const c = new Color();
  let first = 0, step = ways + all * 2;
  for (let t = 0; t < count; t++) {
    for (let d = 127; d === 127 || d === -128; first += d) d = view.getInt8(step++);
    const rgb = u16(paint + 2 + bytes[pick + t] * 2);
    c.setRGB((rgb >> 11) / 31, ((rgb >> 5) & 63) / 63, (rgb & 31) / 31, SRGBColorSpace);
    for (let k = 0; k < 3; k++) {
      const v = view.getUint32(18 + (first + (k && view.getInt8(ways + t * 2 + k - 1))) * 4, true), o = t * 9 + k * 3, dim = ((u16(shade + t * 2) >> (10 - k * 5)) & 31) / 31;
      [(v & 2047) / 2047, ((v >> 11) & 1023) / 1023, (v >>> 21) / 2047].forEach((q, a) => { pos[o + a] = (view.getInt16(6 + a * 2, true) + q * u16(12 + a * 2)) / 1000; });
      col[o] = c.r * dim; col[o + 1] = c.g * dim; col[o + 2] = c.b * dim;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

type Spot = { x: number; z: number; yaw: number };
export const frame = (ctx: Ctx, s: Spot) => new Matrix4().makeRotationY(s.yaw).setPosition(s.x, ctx.h(s.x, s.z), s.z);

/** Four panes: the iron cap and foot hide where a top and a bottom would be. */
const pane = () => {
  const g = new BoxGeometry(0.16, 0.25, 0.16), faces = [...g.index!.array];
  faces.splice(12, 12);
  return g.setIndex(faces);
};

/** A hanging lantern: iron cap and foot, glass from the village's window material (it lights at dusk with the houses), and a warm pool of light. */
export function lantern(ctx: Ctx, m: Matrix4, x: number, y: number, z: number) {
  const iron = (g: BufferGeometry, dy: number) => ctx.batch.add("flat", ctx.M.flat, tint(g.translate(x, y + dy, z).applyMatrix4(m), 0x3c3a3a), false);
  iron(new ConeGeometry(0.17, 0.13, 4, 1, lowTier()).rotateY(Math.PI / 4), 0.19);
  iron(new ConeGeometry(0.15, 0.05, lowTier() ? 3 : 4, 1, true).rotateY(Math.PI / 4), -0.13);
  // the dark glass a player sees when it is out, just inside the lit one
  ctx.batch.add("flat", ctx.M.flat, tint(new CylinderGeometry(0.085, 0.085, 0.23, 3, 1, true).translate(x, y, z).applyMatrix4(m), 0x4a3a28), false);
  ctx.batch.add("window", ctx.M.window, pane().translate(x, y, z).applyMatrix4(m), false);
  const p = new Vector3(x, y, z).applyMatrix4(m);
  ctx.glows.push({ x: p.x, y: p.y, z: p.z, size: 3, color: 0xffb060 });
  ctx.lamps.push(p);
  byHand(p);
}

/** Where a pair of the low boards stands, seen from above. */
const footprint = (pair: Matrix4[]) => {
  const at = new Vector3(BOARD.x, BOARD.y, BOARD.z).applyMatrix4(pair[0]), along = new Vector3().setFromMatrixColumn(pair[0], 0);
  return { x: at.x, z: at.z, w: BOARD.w * along.length(), d: 0.26, yaw: Math.atan2(-along.z, along.x) };
};
const tradePost = (ctx: Ctx) => { const [x, z, yaw] = SIGNS.find((s) => s[3] === "trade")!; return frame(ctx, { x, z, yaw }); };

/** Builds the stall, the noticeboard, the barrow and the pennants between them. `covers` is true where they stand, so no grass grows through them. */
export function buildMarket(ctx: Ctx) {
  const low = lowTier();
  const spots = [["stall", STALL_MESH], ["board", BOARD_MESH], ["barrow", BARROW_MESH]] as const;
  for (const [key, mesh] of spots) {
    const s = MARKET[key];
    ctx.batch.add("flat", ctx.M.flat, unpackMarket(mesh, low).applyMatrix4(frame(ctx, s)));
    ctx.col.box(s.x, s.z, s.w, s.d, s.yaw);
  }
  const stall = frame(ctx, MARKET.stall), board = frame(ctx, MARKET.board);
  for (const [x, z, r, there] of blocks(closingOf(ctx))) {
    const p = new Vector3(x, 0, z).applyMatrix4(stall);
    ctx.col.circle(p.x, p.z, r, there);
  }
  const counter = boxUV(3, 0.9, 1, 1, 1), sides = [...counter.index!.array];
  sides.splice(18, 6); // it stands on the ground
  ctx.batch.add("planks", ctx.M.planks, counter.setIndex(sides).translate(0, 0.45, 0.55).applyMatrix4(stall));
  trodden(ctx, stall, 0, 1.45, 2.2, 1.3, 6, true); // where his customers stand
  const flags = paving(ctx, [
    { m: stall, x: 0, z: 2, long: 4, wide: 1.9, seed: 11, sunk: 0.12 },
    { m: frame(ctx, CROSSING), x: 0, z: 0, long: 4.8, wide: 1.25, seed: 23, sunk: 0.4 }, // over the lane to the well
  ]);
  for (const x of [-0.95, 0.95]) lantern(ctx, stall, x, 1.92, 1.0);
  lantern(ctx, board, -1.38, 1.96, 0.38);

  // pennants from the stall's near post to the noticeboard, slack in the middle
  const from = new Vector3(-1.42, 2.3, 0.92).applyMatrix4(stall), to = new Vector3(1.4, 2.5, 0).applyMatrix4(board);
  const n = 10, at = (k: number) => from.clone().lerp(to, k / n).setY(from.y + (to.y - from.y) * (k / n) - 0.32 * Math.sin((Math.PI * k) / n));
  const cloth = [0x74402a, 0xab9b7a, 0x505a3c, 0x94743a];
  for (let k = 0; k < n; k++) {
    const a = at(k), b = at(k + 1), up = new Vector3(0, 0.02, 0);
    const tip = a.clone().lerp(b, 0.5).add(new Vector3(0, -0.3, 0)), p = a.clone().lerp(b, 0.18), q = a.clone().lerp(b, 0.82);
    const string = k % 2 ? [] : [[[a, at(k + 2), at(k + 2).add(up)], 0x3f352b] as const];
    for (const [tris, color] of [...string, [[p, tip, q], cloth[k % 4]] as const]) {
      const g = new BufferGeometry().setFromPoints([...tris, tris[0], tris[2], tris[1]]);
      ctx.batch.add("flat", ctx.M.flat, tint(g, color));
    }
  }

  const low2 = [postBoards(tradePost(ctx)), groundBoards(stall), recipeBoards(stall)].map(footprint);
  for (const s of low2) ctx.col.box(s.x, s.z, s.w, s.d, s.yaw);
  const feet = [...spots.map(([key]) => MARKET[key]), ...low2];
  const covers = (x: number, z: number) => flags.covers(x, z) || feet.some((s) => {
    const dx = x - s.x, dz = z - s.z, c = Math.cos(s.yaw), i = Math.sin(s.yaw);
    return Math.abs(dx * c - dz * i) < s.w / 2 + 0.25 && Math.abs(dx * i + dz * c) < s.d / 2 + 0.25;
  });
  return { covers };
}

/** Lays a box's or a card's 0..1 picture onto one rectangle of the sheet. */
function onSheet(geo: BufferGeometry, [x, y, w, h]: readonly number[]) {
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET.w, 1 - (y + (1 - uv.getY(i)) * h) / SHEET.h);
  return geo;
}
const cell = (m: Mark) => { const i = MARKS.indexOf(m); return [(i % 2) * 256, Math.floor(i / 2) * 128, 256, 128]; };

/** All the village's painted wood and paper in one mesh and one sheet. */
export function buildSigns(ctx: Ctx) {
  const parts: BufferGeometry[] = [];
  const hidden = lowTier() ? 12 : 6; // the board's under edge, and on Low its top one: 6 cm nobody looks at
  const plaque = (m: Matrix4, mark: Mark, w: number, h: number, y: number, z: number) => {
    const g = onSheet(new BoxGeometry(w, h, 0.06), cell(mark)), faces = [...g.index!.array];
    faces.splice(24 - hidden, hidden); // sides, top, bottom, front, back: six corners each
    parts.push(g.setIndex(faces).translate(0, y, z).applyMatrix4(m));
  };
  for (const [x, z, yaw, mark] of SIGNS) {
    const m = frame(ctx, { x, z, yaw });
    ctx.batch.add("flat", ctx.M.flat, tint(new CylinderGeometry(0.1, 0.1, 1.9, lowTier() ? 3 : 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.95, 0).applyMatrix4(m), 0x4a3f34));
    ctx.col.circle(x, z, 0.15);
    plaque(m, mark, SIGN_BOARD.w, SIGN_BOARD.h, 1.62, 0.09);
  }
  const board = frame(ctx, MARKET.board);
  // what hangs: the two signs on their straps, the well's bucket on its rope, and the papers by their nails
  const well = frame(ctx, WELL), hooks = () => unpackMarket(HOOKS_MESH), sign = (px: readonly number[], w: number, h: number) => {
    const g = onSheet(new BoxGeometry(w, h, 0.05), px), faces = [...g.index!.array];
    faces.splice(24 - hidden, hidden);
    return g.setIndex(faces).translate(0, -0.1 - h / 2, 0);
  };
  const hung: Hung[] = [
    { on: board.clone().multiply(new Matrix4().makeTranslation(0, 2.89, 0.72)), geos: [sign(cell("notice"), HANGING_NOTICE.w, HANGING_NOTICE.h), hooks()], swing: 1, long: 0.45 },
    { on: well.clone().multiply(new Matrix4().makeTranslation(0, 2.72, 0.95)), geos: [sign(WATER, 1.1, 0.282), hooks()], swing: 1.2, long: 0.3 },
    { on: well.clone().multiply(new Matrix4().makeTranslation(0.1, 1.62, 0.13)), geos: [unpackMarket(PAIL_MESH, lowTier()).translate(-0.1, -1.62, -0.13)], swing: 0.8, long: 0.6, round: true },
    ...PAPERS.map((p, i) => ({
      on: board.clone().multiply(new Matrix4().makeRotationZ(p.turn).setPosition(p.x, p.y, 0.052 + i * 0.004)), geos: [onSheet(new PlaneGeometry(p.w, p.h), p.px)], swing: 0, long: 1, lift: p.h / 2,
    })),
  ];
  corrinStock.load(); // the counter as this character left it, or full
  windfall.load(); // and the apples likewise
  const dot = [(WHITE[0] + WHITE[2] / 2) / SHEET.w, 1 - (WHITE[1] + WHITE[3] / 2) / SHEET.h] as const;
  const apples = buildWindfall((m) => unpackMarket(m, lowTier()), dot, ctx.h, frame(ctx, MARKET.barrow), frame(ctx, MARKET.stall), windfall, [THANK_YOU[0] / SHEET.w, 1 - (THANK_YOU[1] + THANK_YOU[3]) / SHEET.h, THANK_YOU[2] / SHEET.w, THANK_YOU[3] / SHEET.h]);
  // the chalkboard facing the counter's customers, then the same words under the market post and right of the stall
  const chalkAt = frame(ctx, MARKET.stall), chalk = [chalkAt, ...postBoards(tradePost(ctx)), ...groundBoards(chalkAt)].map((on, i) =>
    buildBoard([CHALK[0] / SHEET.w, 1 - (CHALK[1] + CHALK[3]) / SHEET.h, CHALK[2] / SHEET.w, CHALK[3] / SHEET.h], dot, on, corrinStock, i === 0));
  const slates = recipeBoards(chalkAt).map((on) => buildBoard([SLATE[0] / SHEET.w, 1 - (SLATE[1] + SLATE[3]) / SHEET.h, SLATE[2] / SHEET.w, SLATE[3] / SHEET.h], dot, on, corrinStock, false, true));
  const painted = [...slates, ...chalk]; // posed together, in this order: the frame below counts them from the end
  parts.push(...painted.map((c) => c.geo), apples.geo);
  const tags = buildTags([SOLD[0] / SHEET.w, 1 - (SOLD[1] + SOLD[3]) / SHEET.h, SOLD[2] / SHEET.w, SOLD[3] / SHEET.h], frame(ctx, MARKET.stall), closingOf(ctx));
  parts.push(tags.geo); // before what hangs: the frame below counts its pieces from the end
  const sway = new Sway(hung), hanging = buildSway(hung, [(WHITE[0] + WHITE[2] / 2) / SHEET.w, 1 - (WHITE[1] + WHITE[3] / 2) / SHEET.h], sway);
  parts.push(hanging.geo);
  const white = [(WHITE[0] + WHITE[2] / 2) / SHEET.w, 1 - (WHITE[1] + WHITE[3] / 2) / SHEET.h] as const, low = lowTier();
  const closing = closingOf(ctx), stalls = buildClosing((m) => unpackMarket(m, low), white, [LEAF[0] / SHEET.w, 1 - (LEAF[1] + LEAF[3]) / SHEET.h, LEAF[2] / SHEET.w, LEAF[3] / SHEET.h], { stall: frame(ctx, MARKET.stall), supper: frame(ctx, SUPPER) }, closing);
  parts.push(stalls.geo);
  const perches = (shut: boolean) => PERCHES.slice(0, n).map(([on, x, y, z], i) => {
    const at = (shut && on === "stall" ? new Vector3(x, ROLL.y - 0.045, ROLL.z) : new Vector3(x, y, z)).applyMatrix4(frame(ctx, MARKET[on]));
    return { x: at.x, y: at.y, z: at.z, yaw: MARKET[on].yaw + (i % 3 ? 1 : -1) * (1.15 + 0.3 * Math.sin(i * 2.7)) };
  });
  const n = doves(), byDay = perches(false), byNight = perches(true);
  const flock = new Flock(FEED.slice(0, n).map(([x, z]) => ({ x, y: ctx.h(x, z) + 0.028, z })), byDay, (x, z) => ctx.h(x, z) + 0.028);
  const birds = buildDoves(unpackMarket, white, flock);
  parts.push(birds.geo);
  const mesh = new Mesh(merge(parts), new MeshLambertMaterial({ map: paintSheet(), vertexColors: true }));
  mesh.name = "hearthfen-signs";
  mesh.castShadow = true;
  const lanterns = buildLanterns(ctx, MARKET.stall), glow = lanterns.material as ShaderMaterial;
  mesh.add(lanterns); // it hangs in the scene itself, like these signs
  const at = mesh.geometry.getAttribute("position") as BufferAttribute, normal = mesh.geometry.getAttribute("normal") as BufferAttribute, color = mesh.geometry.getAttribute("color") as BufferAttribute;
  let sun: DirectionalLight | undefined, last = 0;
  mesh.onBeforeRender = (_r, scene) => {
    // the game's sun always aims at the player, and its glow says how dark it is
    sun ??= scene.children.find((o): o is DirectionalLight => (o as DirectionalLight).isDirectionalLight);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), you = sun?.target.position;
    if (!you || dt <= 0 || Math.hypot(you.x - FEED[0][0], you.z - FEED[0][1]) > 60) return;
    corrinStock.sync();
    windfall.sync();
    const night = (glow.uniforms.uI.value - 0.15) / 1.1;
    const moved = closing.step(dt, night, now - last > 3000);
    // a new morning's stall has a new windfall, once the last one is in
    if (corrinStock.clock(closing, last ? now - last : 0) && windfall.given) windfall.reset();
    if (windfall.redraw() || moved) apples.pose(at, normal, at.count - birds.corners - stalls.corners - hanging.corners - tags.corners - apples.corners, closing.done("goods") > 0);
    if (corrinStock.redraw() || moved) {
      stalls.pose(at, normal, color, at.count - birds.corners - stalls.corners);
      tags.pose(at, normal, at.count - birds.corners - stalls.corners - hanging.corners - tags.corners);
      let first = at.count - birds.corners - stalls.corners - hanging.corners - tags.corners - apples.corners - painted.reduce((n, c) => n + c.corners, 0);
      for (const c of painted) { c.pose(at, normal, first); first += c.corners; }
      flock.rest(closing.done("awning") > 0 ? byNight : byDay);
    }
    last = now;
    if (Math.hypot(you.x - MARKET.board.x, you.z - MARKET.board.z) < SWAY_REACH) {
      sway.step(dt, you);
      hanging.pose(at, normal, at.count - birds.corners - stalls.corners - hanging.corners);
    }
    flock.step(dt, you, night);
    birds.pose(at, normal, at.count - birds.corners);
  };
  return tag(mesh, "prop");
}

const INK = "#2a2018", CREAM = "#ecdcb4", FACE = '"Cinzel", Georgia, serif', HAND = '"Alegreya Sans", Georgia, serif';

function paintSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET.w;
  canvas.height = SHEET.h;
  const g = canvas.getContext("2d")!;
  let seed = 41;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineCap = g.lineJoin = "round";
  g.textAlign = "center";
  for (const m of MARKS) { const [x, y] = cell(m); g.save(); g.translate(x, y); paintSign(g, m, r); g.restore(); }
  const [sx, sy, sw, sh] = SOLD;
  g.fillStyle = "#e6d3a3"; g.fillRect(sx, sy, sw, sh);
  g.strokeStyle = "#7c3320"; g.lineWidth = 4; g.strokeRect(sx + 3, sy + 3, sw - 6, sh - 6);
  g.fillStyle = "#7c3320";
  write(g, "SOLD", sx + sw / 2, sy + 23, 19, FACE, 700, sw - 10);
  write(g, "OUT", sx + sw / 2, sy + 41, 19, FACE, 700, sw - 10);
  BOARD_FACES.forEach((item, f) => {
    const x = CHALK[0] + f * FACE_W, y = CHALK[1], mid = x + FACE_W / 2;
    g.fillStyle = "#6b4a2a"; g.fillRect(x, y, FACE_W, 128);
    g.fillStyle = "#25231f"; g.fillRect(x + 7, y + 7, FACE_W - 14, 114);
    g.fillStyle = "#f2cc74";
    write(g, item === "want" ? "WANTED" : item ? "BACK IN" : "CORRIN'S", mid, y + 41, 38, FACE, 700, FACE_W - 16);
    g.fillStyle = "#f1ead6";
    const words = item === "want" ? WANT_WORDS[wanted(corrinStock.day)] : item ? CHALK_WORDS[item] : ["FAIR", "GOODS"], size = words.length > 1 ? 34 : 36;
    words.forEach((w, i) => write(g, w, mid, y + (words.length > 1 ? 74 + i * 36 : 92), size, FACE, 700, FACE_W - 22));
  });
  const [lx, ly, lw, lh] = SLATE;
  [false, true].forEach((bought, f) => {
    const x = lx + (f * lw) / 2, w = lw / 2;
    g.fillStyle = "#6b4a2a"; g.fillRect(x, ly, w, lh);
    g.fillStyle = "#25231f"; g.fillRect(x + 7, ly + 7, w - 14, lh - 14);
    slateLines(bought).forEach((line, i) => {
      g.fillStyle = i && !line.endsWith("BOUGHT") ? "#f1ead6" : "#f2cc74";
      write(g, line, x + w / 2, ly + 32 + i * 28, i ? 27 : 24, FACE, 700, w - 18);
    });
  });
  const [tx, ty, tw, th] = THANK_YOU;
  g.fillStyle = "#e6d3a3"; g.fillRect(tx, ty, tw, th);
  g.strokeStyle = "#8a6a34"; g.lineWidth = 3; g.strokeRect(tx + 2, ty + 2, tw - 4, th - 4);
  g.fillStyle = INK;
  write(g, "THANK", tx + tw / 2, ty + 17, 15, FACE, 700, tw - 8);
  write(g, "YOU", tx + tw / 2, ty + 31, 15, FACE, 700, tw - 8);
  for (const p of PAPERS) {
    const [x, y, w, h] = p.px;
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.translate(x, y);
    g.fillStyle = p.id === "bell" ? "#d8c49a" : "#e3d2a8";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${i % 2 ? "120,84,40" : "255,244,210"},0.07)`; g.beginPath(); g.arc(r() * w, r() * h, 8 + r() * 40, 0, 7); g.fill(); }
    g.strokeStyle = "rgba(96,64,32,0.5)"; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
    g.fillStyle = "#a34a2a"; g.beginPath(); g.arc(w / 2, 12, 6, 0, 7); g.fill();
    g.fillStyle = g.strokeStyle = INK;
    PAINT[p.id](g, w, h, r);
    g.restore();
  }
  g.fillStyle = "#fff"; g.fillRect(...WHITE);
  g.save(); g.translate(WATER[0], WATER[1]); paintWell(g, WATER[2], WATER[3], r); g.restore();
  g.save(); g.translate(LEAF[0], LEAF[1]); paintShutter(g, LEAF[2], LEAF[3], r); g.restore();
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Pen = CanvasRenderingContext2D;
const write = (g: Pen, text: string, x: number, y: number, size: number, face = FACE, weight = 700, max?: number) => { g.font = `${weight} ${size}px ${face}`; g.fillText(text, x, y, max); };
const scrawl = (g: Pen, x: number, y: number, w: number, r: () => number) => {
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y);
  for (let k = 1; k <= w / 7; k++) g.lineTo(x + k * 7, y + (r() - 0.5) * 7);
  g.stroke();
};

/** Five upright planks, a bar across them, and half a copper latch at the left edge, where the leaves meet. */
function paintShutter(g: Pen, w: number, h: number, r: () => number) {
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = ["#6a5048", "#5a4440", "#71564a", "#604842", "#69503f"][i];
    g.fillRect((i * w) / 5, 0, w / 5, h);
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? "rgba(20,12,16,0.22)" : "rgba(196,150,104,0.16)"; g.fillRect(((i + 0.1 + r() * 0.75) * w) / 5, 0, 1.5, h); }
    g.fillStyle = "#1c1418"; g.fillRect((i * w) / 5, 0, 3, h);
  }
  for (const y of [0.2, 0.74]) {
    g.fillStyle = "#1c1418"; g.fillRect(0, y * h - 1, w, 13);
    g.fillStyle = "#86664a"; g.fillRect(0, y * h, w, 9);
    g.fillStyle = "#b98a3e"; for (let i = 0; i < 5; i++) g.fillRect(((i + 0.5) * w) / 5 - 1.5, y * h + 3, 3, 3);
  }
  g.fillStyle = "#1c1418"; g.fillRect(0, h * 0.44, 20, 17);
  g.fillStyle = "#c07a44"; g.fillRect(0, h * 0.44 + 2, 17, 12);
}

/** The well's board: pale letters between two drops, on wood gone grey-green with the damp. */
function paintWell(g: Pen, w: number, h: number, r: () => number) {
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.fillStyle = "#3f4238"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(${i % 2 ? "18,18,14" : "150,150,112"},0.3)`; g.lineWidth = 1 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 6); g.stroke(); }
  g.strokeStyle = "#b98a3e"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = CREAM;
  write(g, "WELL", w / 2, h - 13, 48);
  g.fillStyle = "#9fc0c4";
  for (const x of [28, w - 28]) { g.beginPath(); g.moveTo(x, 13); g.quadraticCurveTo(x + 13, 32, x + 9, 39); g.arc(x, 38, 9.5, 0, Math.PI); g.quadraticCurveTo(x - 13, 32, x, 13); g.fill(); }
}

function paintSign(g: Pen, mark: Mark, r: () => number) {
  g.fillStyle = "#4f3a26"; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(${i % 2 ? "24,16,10" : "150,112,70"},0.3)`; g.lineWidth = 1 + r() * 2; const y = r() * 128; g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + (r() - 0.5) * 9); g.stroke(); }
  g.strokeStyle = "#b98a3e"; g.lineWidth = 5; g.strokeRect(7, 7, 242, 114);
  g.fillStyle = g.strokeStyle = CREAM;
  // this one is read from the road: all word, and a nail either side
  if (mark === "notice") {
    write(g, WORDS[mark], 128, 80, 46);
    g.fillStyle = "#e2ae58"; for (const [x, y] of [[24, 24], [232, 24], [24, 104], [232, 104]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    g.fillRect(64, 96, 128, 4);
    return;
  }
  const { icon, lines } = signLayout(mark);
  for (const l of lines) write(g, l.text, 128, l.y, l.size, FACE, 700, l.max);
  if (!icon) return; // two lines fill the board
  g.strokeStyle = g.fillStyle = "#e2ae58";
  g.translate(128, 38);
  g.scale(0.85, 0.85);
  drawMark(g, mark);
}

/** A trade's own mark, about its middle, in the pen's colour: on its sign, and beside its owner's name on the board. */
function drawMark(g: Pen, mark: Mark) {
  g.lineWidth = 6; g.beginPath();
  if (mark === "anvil") { g.moveTo(-34, -18); g.lineTo(32, -18); g.lineTo(16, -4); g.lineTo(9, 8); g.lineTo(18, 20); g.lineTo(-18, 20); g.lineTo(-9, 8); g.lineTo(-14, -4); g.closePath(); g.fill(); }
  else if (mark === "bench") { g.moveTo(-34, -4); g.lineTo(34, -4); g.moveTo(-25, -4); g.lineTo(-28, 20); g.moveTo(25, -4); g.lineTo(28, 20); g.moveTo(-10, -18); g.lineTo(14, -18); g.moveTo(2, -18); g.lineTo(2, -6); g.stroke(); }
  else if (mark === "hive") { for (let i = 0; i < 4; i++) { g.moveTo(-26 + i * 6, 18 - i * 11); g.lineTo(26 - i * 6, 18 - i * 11); } g.lineWidth = 9; g.stroke(); }
  else if (mark === "bed") { g.moveTo(-30, 2); g.lineTo(0, -22); g.lineTo(30, 2); g.moveTo(-20, 0); g.lineTo(-20, 20); g.lineTo(20, 20); g.lineTo(20, 0); g.stroke(); }
  else if (mark === "trade") { g.moveTo(-28, -14); g.lineTo(28, -14); g.moveTo(0, -22); g.lineTo(0, 20); g.moveTo(-12, 20); g.lineTo(12, 20); g.stroke(); for (const s of [-28, 28]) { g.beginPath(); g.arc(s, 0, 11, 0, Math.PI); g.closePath(); g.fill(); } }
  // the gate signs stand facing whoever is about to walk out: straight on
  else { g.moveTo(0, 22); g.lineTo(0, -20); g.moveTo(-15, -5); g.lineTo(0, -21); g.lineTo(15, -5); g.stroke(); }
}

/** What each paper says. Names, trades and places are the game's own (play/npcs.ts, data/shops.ts, data/world.ts); nothing here offers a task or a reward. */
const PAINT: Record<(typeof PAPERS)[number]["id"], (g: Pen, w: number, h: number, r: () => number) => void> = {
  folk(g, w) {
    write(g, "NEW HERE?", w / 2, 66, 42);
    g.lineWidth = 4; g.beginPath(); g.moveTo(24, 82); g.lineTo(w - 24, 82); g.stroke();
    // each beside the mark on the sign where they are to be found
    ([["Tanic", "bench"], ["Corrin", "trade"], ["Mara", "anvil"], ["Old Penn", "hive"]] as const).forEach(([who, where], i) => {
      g.save(); g.translate(50, 124 + i * 64); g.strokeStyle = g.fillStyle = "#8c3a1e"; drawMark(g, where); g.restore();
      g.fillStyle = INK; g.textAlign = "left"; write(g, who, 98, 139 + i * 64, 46, HAND, 800); g.textAlign = "center";
    });
  },
  wolves(g, w) {
    g.save(); g.translate(w / 2, 84); g.beginPath();
    [[-44, -50], [-24, -30], [24, -30], [44, -50], [42, -6], [20, 22], [10, 44], [-10, 44], [-20, 22], [-42, -6]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fill();
    g.fillStyle = "#c0923c"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 10, 0); g.lineTo(s * 28, -10); g.lineTo(s * 24, 4); g.closePath(); g.fill(); }
    g.restore();
    write(g, "WOLVES", w / 2, 172, 39);
    write(g, "north woods", w / 2, 204, 32, HAND, 800);
  },
  trade(g, w) {
    write(g, "CORRIN", w / 2, 62, 42);
    write(g, "buys & sells", w / 2, 102, 38, HAND, 800);
  },
  // the children's drawing of the bell
  bell(g, w, h) {
    g.strokeStyle = "#8c3a1e"; g.lineWidth = 5; g.beginPath();
    g.moveTo(44, 118); g.lineTo(50, 34); g.lineTo(142, 38); g.lineTo(150, 118); g.moveTo(96, 37); g.lineTo(96, 50);
    g.moveTo(72, 98); g.quadraticCurveTo(80, 84, 78, 66); g.quadraticCurveTo(96, 40, 114, 66); g.quadraticCurveTo(112, 84, 122, 98); g.closePath(); g.stroke();
    g.fillStyle = "#c0923c"; g.beginPath(); g.arc(97, 106, 7, 0, 7); g.fill();
    g.fillStyle = INK; write(g, "Wren + Bryn", w / 2, h - 12, 28, HAND, 800);
  },
  scrap(g, w, _h, r) { for (let i = 0; i < 4; i++) scrawl(g, 20, 34 + i * 16, w - 44 - r() * 40, r); },
};
