/**
 * The stops on the Lanternvein rails, one to each of the mine's named chambers. A tub that is ridden and left to itself halts
 * at the next of them; each has a board with its name, the ore to be had there and the pick that opens it, and the lantern
 * is lit on the board of the stop the tub is making for. What a stop serves is read off the seams themselves (data/mining.ts).
 * An ore whose seams there have all been worked out is a dark lump on the board, with how long until the first of them is
 * back. The Lantern Room's board also tells what was hauled up to it. And with a full tub's ore waiting to be weighed there,
 * the lanterns of all the stops swing toward it and a gilt strip over each board points the way, until it is weighed.
 * From then on they show the way of its worth (seam-purse.ts): out by the door to the smith, and with a new pick down to the
 * hall it opens.
 */
import * as THREE from "three";
import { PLAY_ITEMS } from "../data/items.ts";
import { ORES, pickFor, SEAM_RESPAWN_SECONDS, SEAMS, type Ore } from "../data/mining.ts";
import { tag } from "../engine/tag.ts";
import type { Colliders } from "./collide";
import { CHAMBERS } from "./mineLayout.ts";
import { sinceBreak, whose } from "./seam-memory.ts";
import { railAt } from "./seam-line.ts";
import { lowPost } from "./seam-low.ts";
import { facets } from "./seam-rock.ts";
import { SIGN_MESH } from "./seam-tub-mesh.ts";

/** How hard the tub brakes, m/s2. */
export const PULL = 3.2;
/** Nobody is set down again sooner than this. */
const HOP = 4;

/** Where the tub halts, and the side its board stands on: clear of the seams, the lamps, both tips and whoever steps off,
 * and going down not on the side the camera looks over the shoulder from. */
// the first stands against the end of the mine, before the eyes of whoever weighs a haul there, and `out` from the rails: the
// camera follows close behind whoever comes in at the door or turns back from the scales, and it must hang before neither
const AT: readonly { z: number; side: number; sign?: number; out?: number }[] = [{ z: 6, side: 1, sign: 1.8, out: 1.4 }, { z: 27, side: 1 }, { z: 45, side: 1 }, { z: 64, side: 1 }, { z: 83.6, side: 1 }];
const CALLED: Partial<Record<Ore, string>> = { blackiron: "black iron", graveiron: "grave iron" };
export const called = (ore: Ore) => CALLED[ore] ?? ore;

const best = (a: Ore, b: Ore) => ORES[b].tier - ORES[a].tier;
/** The stop nearest a place along the gallery. */
export const near = (z: number) => AT.reduce((n, h, i) => (Math.abs(h.z - z) < Math.abs(AT[n].z - z) ? i : n), 0);
// for the two deepest, the story's own picks: the makeable one that breaks black iron, the Emberite, is made of black iron
const PRIZE: Record<number, string> = { 6: "wpn_fangbreaker", 7: "wpn_soulbreaker_pick" };
export const HALTS = AT.map(({ z, side, sign = z, out = 0 }, i) => {
  // the seams nearer this stop than any other, the hardest ore first; four are as many as the board has room for
  const ores = [...new Set(SEAMS.filter((s) => s.zone === "mine" && near(s.z) === i).map((s) => s.ore))].sort(best).slice(0, 4);
  const tier = ORES[ores[0]].tier;
  return { z, side, sign, out, name: CHAMBERS[i].name.replace(/^The /, ""), ores, tier, pick: (PRIZE[tier] && PLAY_ITEMS[PRIZE[tier]].name) ?? pickFor(tier) ?? `Tier ${tier} pick` };
});

/** The stop a tub at `z` will make, going that way at `v`: the first it can brake for, and further off than `least`. */
export function haltAfter(z: number, way: number, v = 0, least = 0): number {
  const go = Math.max(0, v * way), room = Math.max(least, (go * go) / (2 * PULL) + (go ? 0.3 : 0.05));
  const ahead = HALTS.flatMap((h, i) => ((h.z - z) * way >= room ? [i] : []));
  return way > 0 ? ahead[0] ?? HALTS.length - 1 : ahead.at(-1) ?? 0;
}
/** The one somebody getting on there would be taken to. */
export const haltFrom = (z: number, way: number) => haltAfter(z, way, 0, HOP);

/** Minutes until there is a seam of that ore by that stop again, or 0 with one standing. Seams are each player's own, and this
 *  goes by when they broke them (seam-memory.ts): one there is no note of is taken to be there. */
export function backIn(i: number, ore: Ore, ago: (id: string) => number | null = sinceBreak): number {
  const waits = SEAMS.filter((s) => s.zone === "mine" && s.ore === ore && near(s.z) === i).map((s) => Math.max(0, SEAM_RESPAWN_SECONDS - (ago(s.id) ?? Infinity)));
  return Math.ceil(Math.min(...waits) / 60);
}

export const pickIn = (held?: string) => { const d = held === undefined ? undefined : PLAY_ITEMS[held]; return d?.moveset.includes("pick") ? d.tier : 0; };
/** The ore a stop's pick is for. */
export const topOres = (i: number) => HALTS[i].ores.filter((o) => ORES[o].tier === HALTS[i].tier).map(called);
export const listed = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0]);
export const an = (name: string, first = false) => `${first ? "A" : "a"}${/^[AEIOU]/.test(name) ? "n" : ""} ${name}`;
/** The deepest hall whose best ore a pick of tier `to` breaks and one of tier `from` did not, or null. */
export function halls(from: number, to: number): number | null {
  return HALTS.flatMap((h, i) => (h.tier > from && h.tier <= to ? [i] : [])).at(-1) ?? null;
}
/** What to tell whoever rides there with this in their hand. */
export function tidings(i: number, held?: string, ago?: (id: string) => number | null) {
  const { name, ores, tier, pick } = HALTS[i], can = pickIn(held);
  const what = listed(topOres(i));
  const wait = Math.min(...ores.filter((o) => ORES[o].tier === tier).map((o) => backIn(i, o, ago)));
  if (wait && can >= tier) return `Next stop: the ${name}. ${what[0].toUpperCase()}${what.slice(1)}: worked out, back in ${wait} min.`;
  const need = `you need ${tier >= 6 ? `the ${pick}` : an(pick)}`;
  return `Next stop: the ${name}. ${what[0].toUpperCase()}${what.slice(1)}: ${can >= tier ? "your pick will do" : need}.`;
}

/** Who buys ore, just out of the mine, what part of its worth they pay, the pick they sell, at its worth, and what they ask for steel. The realm pays nobody inside it. The same as in
 *  data/shops.ts, which the title screen reads too: taken from there, it would fetch the tub and its rails along with it. */
export const BUYER = { id: "hv_holt", name: "Holt's Smithy", rate: 0.3, pick: "wpn_iron_pick", steel: 40 };
/** With `keep`, what the part of it is for that is not to be sold; the crowns are then for the rest. */
export type Haul = { ores: [Ore, number][]; crowns: number; keep?: string };
/** What that many broken seams of each ore gave, the dearest first, and what it is worth there. */
export function weigh(seams: Partial<Record<Ore, number>>): Haul {
  const worth = (o: Ore) => Math.floor(PLAY_ITEMS[ORES[o].item].value * BUYER.rate);
  const ores = (Object.keys(seams) as Ore[]).sort((a, b) => worth(b) - worth(a)).map((o): [Ore, number] => [o, ORES[o].yield * seams[o]!]);
  return { ores, crowns: ores.reduce((n, [o, k]) => n + worth(o) * k, 0) };
}
export const crown = (n: number) => `${n} crown${n > 1 ? "s" : ""}`;
/** Told when it is weighed, with what it makes in their purse and the best pick they own (seam-purse.ts); the board has the amounts. Whoever broke those seams had the pick for it, whatever is in their hand now. */
export function reckoning({ ores, crowns, keep }: Haul, held?: string, makes = "", own = 0) {
  if (keep) return `Haul weighed. Keep the black iron: ${keep}.${crowns ? ` The rest is worth ${crown(crowns)} at ${BUYER.name}.${makes}` : ""}`;
  const can = Math.max(own, pickIn(held), ...ores.map(([o]) => ORES[o].tier)), next = HALTS.find((h) => h.tier > can);
  return `${crowns ? `Haul weighed: worth ${crown(crowns)} at ${BUYER.name} in Harrenvale.${makes}` : "Haul weighed: nobody buys it raw. Keep it for the forge."}${next && !makes.includes("Next:") && !makes.includes(next.pick.replace(" Pickaxe", "")) ? ` Next pick: ${next.pick}.` : ""}`;
}
/** Where the boards point: to a stop, with a strip over the others and one on its own, and the pick that opens it, or, for -1, out by the door, which is told
 *  on the Lantern Room's board alone, with the crowns to be had there, those in the purse, and what they are saved for. */
export type Cue = { at: number; strip: string; here: string; pick?: string; sum?: { due: number; have: number | null } };
export const WEIGH: Cue = { at: 0, strip: "Weigh haul", here: "Weigh haul here" };
/** What the coin is for, as the boards tell it: the pick and the stop it opens, the crowns for what is still to be bought, with
 *  what that is, or none with what is to be done, and the line for the foot of that stop's own board. What is no pick opens
 *  nothing: it has the ore of that stop to be gathered, so much of so much, and its own last line and note. And what is won, not
 *  made, has the road to it: how far along they are, in words. */
export type Aim = { pick: string; stop: number; price: number; what: string; foot: string; tally?: [number, number]; road?: string; tell?: string; note?: string };
/** The haul on the Lantern Room's board, for how long its lantern flares over it, and where to go when there is none to weigh. */
export const board: { haul: Haul | null; flare: number; cue: Cue | null; aim: (Aim & { have: number | null }) | null } = { haul: null, flare: 0, cue: null, aim: null };

/** A tubful (TUBFUL in seam-ride.ts, which builds on this file). */
export const LOADS = 5;
/** How many seams' ore, or of that one ore, is waiting for the scales, by the note seam-ride.ts keeps of what is owed a weighing. The tub tips itself
 *  as soon as it is full; the ore it brought is the miner's, and waits until it is weighed. */
export function unweighed(only?: Ore): number {
  try {
    const owed: unknown = JSON.parse(localStorage.getItem(`veyrmarch.haul.${whose()}`) ?? "null")?.owed;
    return owed && typeof owed === "object" ? Object.entries(owed).reduce((n, [o, k]) => n + (o in ORES && (!only || o === only) && k > 0 ? Math.floor(k) : 0), 0) : 0;
  } catch { return 0; }
}
export const brimming = () => unweighed() >= LOADS;

const CELL = [512, 256] as const, STRIP = [488, 74] as const, W = CELL[0] * 2, H = CELL[1] * 3;
/** The five boards painted on one sheet, two abreast; the sixth has the two gilt strips, at its head and its foot, and between them
 *  white, for everything that is not painted. */
function paint() {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  g.textAlign = "center"; g.textBaseline = "middle";
  /** As large as `size`, or as will fit. */
  const word = (text: string, x: number, y: number, size: number, wide: number, font: string) => {
    g.font = `bold ${size}px ${font}`;
    g.font = `bold ${Math.min(size, Math.floor((size * wide) / g.measureText(text).width))}px ${font}`;
    g.fillText(text, x, y);
  };
  const DISPLAY = 'Cinzel, "Iowan Old Style", Palatino, Georgia, serif', PLAIN = '"Alegreya Sans", "Avenir Next", system-ui, sans-serif';
  /** The gilt strip, over the name on a board: on ahead, back, out at the door to the left of it, or here. */
  const strip = (x: number, y: number, text: string, way: number, door = false) => {
    // seen from afar its edges take in what is beside them, which must not be the white of the sheet
    if (way) { g.fillStyle = "#7a4a1c"; g.fillRect(x, y - 16, STRIP[0] + 16, STRIP[1] + 32); }
    g.fillStyle = "#e8b64a"; g.fillRect(x, y, ...STRIP);
    g.strokeStyle = "#7a4a1c"; g.lineWidth = 4; g.strokeRect(x + 4, y + 4, STRIP[0] - 8, STRIP[1] - 8);
    g.fillStyle = "#24150c"; g.strokeStyle = "#24150c";
    word(text, x + STRIP[0] / 2 + (door ? 34 : 0), y + STRIP[1] / 2 + 3, 58, way ? 330 : door ? 370 : 440, DISPLAY);
    for (const side of way ? [44, STRIP[0] - 44] : door ? [44] : []) {
      const at = (dx: number, dy: number) => (door ? [x + side - dy, y + STRIP[1] / 2 + dx] : [x + side + dx, y + STRIP[1] / 2 - way * dy]) as [number, number];
      g.beginPath();
      for (const [dx, dy] of [[0, 29], [25, 0], [10, 0], [10, -28], [-10, -28], [-10, 0], [-25, 0]]) g.lineTo(...at(dx, dy));
      g.closePath(); g.fill();
    }
  };
  /** One board: its name, a lump of each ore over a word about it, and a line along the foot. */
  const write = (i: number, name: string, ores: readonly (readonly [Ore, string, number?])[], foot: string) => {
    g.save();
    g.translate((i % 2) * CELL[0], Math.floor(i / 2) * CELL[1]);
    g.fillStyle = "#33241a"; g.fillRect(0, 0, ...CELL);
    // three planks
    for (const y of [85, 170]) { g.fillStyle = "#1c130e"; g.fillRect(0, y, CELL[0], 3); g.fillStyle = "#47332399"; g.fillRect(0, y + 3, CELL[0], 2); }
    g.strokeStyle = "#a8843f"; g.lineWidth = 6; g.strokeRect(9, 9, CELL[0] - 18, CELL[1] - 18);
    g.fillStyle = "#f2e4c4"; word(name.toUpperCase(), 256, 50, 66, 466, DISPLAY);
    const step = 460 / ores.length;
    for (const [k, [ore, about, wait]] of ores.entries()) {
      const x = 26 + step * (k + 0.5), y = 113, r = 30;
      // the ore as it sits in the seam: a cut lump, light on one side
      const p = [0, 1, 2, 3, 4].map((n) => [x + r * Math.sin(n * 1.257 + k), y - r * Math.cos(n * 1.257 + k)]);
      // or, worked out, the dark hollow it came from, edged in its colour, with the minutes until it is back
      const col = new THREE.Color(wait ? 0x120c09 : ORES[ore].color);
      p.forEach((a, n) => {
        const b = p[(n + 1) % 5];
        g.fillStyle = `#${col.clone().multiplyScalar(0.62 + 0.38 * Math.max(0, Math.cos(n * 1.257 + k + 1.3))).getHexString()}`;
        g.beginPath(); g.moveTo(x - 5, y - 6); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath(); g.fill();
      });
      if (wait) {
        g.strokeStyle = `#${new THREE.Color(ORES[ore].color).getHexString()}`; g.lineWidth = 4; g.lineJoin = "round";
        g.beginPath(); for (const [a, b] of p) g.lineTo(a, b); g.closePath(); g.stroke();
        g.fillStyle = "#f2e4c4"; word(`${wait}m`, x, y + 2, 34, 46, PLAIN);
      }
      g.fillStyle = wait ? "#a08c6c" : "#f2e4c4"; word(about, x, 166, 40, step - 8, PLAIN);
    }
    g.fillStyle = "#e3b95c"; word(foot, 256, 216, 44, 450, PLAIN);
    g.restore();
  };
  /** The two strips that are hung over the boards on the way. */
  const hang = (text: string) => {
    g.save(); g.beginPath(); g.rect(CELL[0], CELL[1] * 2, CELL[0], CELL[1]); g.clip(); // and leave the board above as it is
    strip(CELL[0], CELL[1] * 2, text, 1);
    strip(CELL[0], CELL[1] * 3 - STRIP[1], text, -1);
    g.restore();
    map.needsUpdate = true;
  };
  /** The Lantern Room's board, telling what the ore is worth and to what end, or with none to sell, to what end the next will be:
   *  the purse fills toward the price. */
  const sell = (due: number, have: number | null, here?: string) => {
    write(0, here || !aim ? "" : aim.pick, [], "");
    if (here) strip((CELL[0] - STRIP[0]) / 2, 12, here, 0, true);
    const mid = CELL[0] / 2;
    g.fillStyle = "#f2e4c4";
    const [part, whole] = aim?.tally && !due ? aim.tally : [have, aim?.price ?? 0];
    if (whole && part !== null) {
      const [x, y, w, h] = [34, 94, CELL[0] - 68, 58], to = (n: number) => w * Math.min(1, n / whole);
      g.fillStyle = "#120c09"; g.fillRect(x, y, w, h);
      g.fillStyle = "#6fae7c"; g.fillRect(x, y, to(part + due), h);
      g.fillStyle = "#c8902f"; g.fillRect(x, y, to(part), h);
      g.strokeStyle = "#a8843f"; g.lineWidth = 5; g.strokeRect(x, y, w, h);
      g.lineWidth = 9; g.lineJoin = "round"; g.strokeStyle = "#120c09"; g.fillStyle = "#fff3d6";
      const says = aim?.road && !due ? aim.road : `${part}${due ? ` + ${due}` : ""} of ${whole}${aim!.tally ? ` ${topOres(aim!.stop)[0]}` : ""}`;
      g.font = `bold 50px ${PLAIN}`; g.strokeText(says, mid, y + h / 2 + 2, w - 24); g.fillText(says, mid, y + h / 2 + 2, w - 24);
    } else word(due ? `+${crown(due)}` : aim?.foot.replace(/^.*: (.)/, (_, a: string) => a.toUpperCase()) ?? "", mid, 124, 66, 450, PLAIN);
    g.fillStyle = "#e3b95c";
    if (!aim) return word(have === null ? "for your ore" : `makes ${have + due}`, mid, 205, 54, 450, PLAIN);
    word(aim.tally && !aim.road && !here ? `from the ${HALTS[aim.stop].name}` : aim.price ? `${have !== null && have + due >= aim.price ? "Buys" : "for"} ${aim.what}` : `Next: ${aim.what}`, mid, 180, 44, 456, PLAIN);
    g.fillStyle = "#f2e4c4"; word(!aim.tell ? `to open the ${HALTS[aim.stop].name}` : here ? `for the ${aim.pick}` : aim.tell, mid, 224, 38, 456, PLAIN);
  };
  let aim: typeof board.aim = null;
  let cue: Cue | null = null;
  const waits = HALTS.map((h) => h.ores.map(() => 0));
  const own = (i: number) => {
    write(i, HALTS[i].name, HALTS[i].ores.map((o, k) => [o, called(o), waits[i][k]] as const), aim?.stop === i ? aim.foot : HALTS[i].pick);
    // the strips of the others are hung over them, for there each side points its own way
    if (cue?.at === i) strip((i % 2) * CELL[0] + (CELL[0] - STRIP[0]) / 2, Math.floor(i / 2) * CELL[1] + 12, cue.here, 0);
  };
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  HALTS.forEach((_, i) => own(i));
  hang(WEIGH.strip);
  let hauled = false;
  /** Whoever has done with the ores of the Lantern Room is told there of the pick they are after. */
  const after = () => !cue && !hauled && !!aim && aim.stop > 2;
  const own0 = () => !hauled && !cue?.sum && !cue?.pick && !after();
  /** What is worked out, minute by minute; a board is painted again only when it has something else to say. */
  const tally = () => {
    for (const [i, h] of HALTS.entries()) {
      const now = h.ores.map((o) => backIn(i, o));
      if (now.join() === waits[i].join()) continue;
      waits[i] = now;
      if (i || own0()) { own(i); map.needsUpdate = true; }
    }
  };
  /** The Lantern Room's board tells the last haul weighed there, or with none, what it always does. */
  const chalk = (last: Haul | null) => {
    hauled = !!last && !cue;
    if (last && hauled) write(0, "Haul weighed", last.ores.slice(0, 5).map(([o, n]) => [o, `${n} ${called(o)}`] as const), last.keep ?? (last.crowns ? `Worth ${crown(last.crowns)} at ${BUYER.name}` : "Keep it for the forge"));
    else if (cue?.sum) sell(cue.sum.due, cue.sum.have, cue.here);
    else if (cue?.pick) {
      const { name, ores, tier } = HALTS[cue.at];
      write(0, cue.pick, ores.filter((o) => ORES[o].tier === tier).map((o) => [o, called(o)] as const), `Opens the ${name}`);
    } else if (after()) sell(0, aim!.have);
    else own(0);
    map.needsUpdate = true;
  };
  /** Where to go now: that goes before what was weighed last. */
  const call = (to: Cue | null, last: Haul | null) => {
    const was = cue?.at ?? 0;
    cue = to;
    for (const i of new Set([was, to?.at ?? 0])) if (i > 0) own(i);
    chalk(last);
  };
  const seek = (to: typeof board.aim, last: Haul | null) => {
    const was = aim?.stop;
    aim = to;
    for (const i of new Set([was, to?.stop])) if (i) own(i);
    chalk(last);
  };
  return { map, chalk, tally, call, hang, seek };
}

/** Stands the boards beside the rails. `light(i, dt)` lights the lantern of that stop, or none for -1. */
export function haltSigns(root: THREE.Object3D, ground: (x: number, z: number) => number, ox: number, solids?: Colliders) {
  const { n, position, color, lump } = facets(SIGN_MESH);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], sign: number[] = [], hang: number[] = [];
  const m = new THREE.Matrix4(), aside = new THREE.Matrix4(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const own = { half: 0.84, high: 0.42, x: 1.35, y: 2.45, thick: 0.047 }; // the board of ore_tub.py
  const blank = [0.75, 1 / 6], DOOR = [0, 0.55]; // the way out of zones/mine.ts
  const HOOK = [0.285, 2.96]; // what the lantern hangs from, under the arm
  const rise: THREE.Vector3[] = [], door = new THREE.Vector3(); // from each stop, the way up the mine, and from the first the way out
  for (const [i, h] of HALTS.entries()) {
    const { x, yaw } = railAt(h.sign);
    m.makeRotationAxis(up, h.side < 0 ? yaw + Math.PI : yaw).setPosition(x, ground(ox + x, h.sign), h.sign).multiply(aside.makeTranslation(h.out, 0, 0));
    for (let k = 0; k < n; k++) {
      v.fromArray(position, k * 3).applyMatrix4(m);
      pos.push(...v.toArray()); col.push(color[k * 3], color[k * 3 + 1], color[k * 3 + 2]); uv.push(...blank);
      sign.push(i, lump[k * 4 + 3]);
      const lantern = Math.abs(position[k * 3] - HOOK[0]) < 0.125 && position[k * 3 + 1] < HOOK[1] + 0.02;
      if (lantern) hang.push(...v.set(HOOK[0], HOOK[1], 0).applyMatrix4(m).toArray(), 1); else hang.push(0, 0, 0, 0);
    }
    rise.push(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)));
    if (!i) door.set(DOOR[0], 0, DOOR[1]).sub(v.set(HOOK[0], 0, 0).applyMatrix4(m)).setY(0).normalize();
    // the lettering, on both faces of the board, each to be read from its own side
    const u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) / 3;
    for (const face of [1, -1]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set(own.x + face * a * own.half, own.y + b * own.high, face * own.thick).applyMatrix4(m);
      pos.push(...v.toArray()); col.push(1, 1, 1); uv.push(u0 + (a + 1) / 4, v1 - (1 - b) / 6);
      sign.push(i, 2); hang.push(0, 0, 0, 0);
    }
    // the gilt strip, over the name: whoever is on the way up has the scales ahead, whoever is going down behind them
    if (i) for (const face of [1, -1]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const ahead = face * h.side > 0, high = (STRIP[1] / CELL[1]) * own.high;
      v.set(own.x + face * a * own.half * (STRIP[0] / CELL[0]), own.y + own.high * (1 - 24 / CELL[1]) - high + b * high, face * (own.thick + 0.012)).applyMatrix4(m);
      const top = ahead ? 1 / 3 : STRIP[1] / H;
      pos.push(...v.toArray()); col.push(1, 1, 1); uv.push(0.5 + ((a + 1) / 2) * (STRIP[0] / W), top - ((1 - b) / 2) * (STRIP[1] / H));
      sign.push(i, 3); hang.push(0, 0, 0, 0);
    }
    const post = v.set(2.35, 0, 0).applyMatrix4(m);
    if (solids) lowPost(solids, ox + post.x, post.z, 0.07);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("aSign", new THREE.Float32BufferAttribute(sign, 2)); // which stop, and 0 timber, 1 the lantern's glass, 2 the lettering, 3 the gilt strip
  geo.setAttribute("aHang", new THREE.Float32BufferAttribute(hang, 4)); // for the lantern, the hook it swings from
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  // how far each is called, for how long, and which way, with 1 if that is down the mine; no way at all is here
  const uLit = { value: HALTS.map(() => 0) }, uCall = { value: HALTS.map(() => 0) }, uSwing = { value: 0 }, uAft = { value: HALTS.map(() => new THREE.Vector4()) };
  const sheet = typeof document === "undefined" ? null : paint();
  let told = board.haul, aim: typeof board.aim = null, look = 0, cue: Cue | null = null, shown: Cue | null = null, flared = false;
  if (told) sheet?.chalk(told);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: sheet?.map ?? null });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLit, uCall, uSwing, uAft });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec2 aSign;\nattribute vec4 aHang;\nuniform float uLit[${HALTS.length}];\nuniform vec4 uAft[${HALTS.length}];\nuniform float uCall[${HALTS.length}];\nuniform float uSwing;\nvarying vec2 vLit;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  int stop = int(aSign.x + 0.5);
  // one long swing the way to go and a short one back, and it burns up as it goes out
  vec3 way = uAft[stop].xyz;
  float called = uCall[stop], swing = called * (0.5 + 0.5 * sin(uSwing * 3.4 - aSign.x));
  vLit = vec2(max(uLit[stop], aSign.y > 2.5 ? 0.45 + 0.55 * swing : aHang.w * called * (0.35 + 0.65 * swing)), aSign.y);
  if (aHang.w > 0.5 && called > 0.0 && dot(way, way) > 0.5) {
    vec3 r = transformed - aHang.xyz;
    float a = -0.12 * called + 0.95 * swing, along = dot(r, way);
    transformed += way * (along * cos(a) - r.y * sin(a) - along);
    transformed.y = aHang.y + r.y * cos(a) + along * sin(a);
  }
  if (aSign.y > 2.5 && (called < 0.5 || dot(way, way) < 0.5)) transformed = vec3(0.0);
#ifdef USE_MAP
  // the strips are hung for the way up: for the way down, what is ahead is behind
  if (aSign.y > 2.5 && uAft[stop].w > 0.5) vMapUv.y += (vMapUv.y > ${(1 / 6).toFixed(6)} ? -1.0 : 1.0) * ${(1 / 3 - STRIP[1] / H).toFixed(6)};
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vLit;")
      // the lettering can always be read; lit, the board stands out down the gallery
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (vLit.y > 1.5) totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.3), vec3(1.25, 0.95, 0.6), vLit.x);
  else if (vLit.y > 0.5) totalEmissiveRadiance += mix(vec3(0.03, 0.02, 0.01), vec3(3.2, 1.75, 0.6), vLit.x);
  else totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 0.32, 0.12) * vLit.x;`);
  };
  const mesh = tag(new THREE.Mesh(geo, mat), "prop");
  mesh.name = "halt-signs";
  mesh.position.x = ox;
  root.add(mesh);
  return {
    mesh,
    light(on: number, dt: number) {
      const all = uLit.value;
      board.flare = Math.max(0, board.flare - dt);
      for (let i = 0; i < all.length; i++) all[i] += Math.max(-dt * 3, Math.min(dt * 5, (i === 0 && board.flare ? 1.6 : i === on ? 1 : 0) - all[i]));
      if (told !== board.haul) { sheet?.chalk(told = board.haul); look = 0; }
      if (flared !== board.flare > 0) { flared = !flared; look = 0; }
      if ((look -= dt) < 0) {
        look = 1;
        sheet?.tally();
        // what was weighed is read before the word on where to take it
        const next = brimming() ? WEIGH : flared ? null : board.cue;
        if (aim !== board.aim) sheet?.seek(aim = board.aim, told);
        if (next !== cue) sheet?.call(cue = next, told);
        cue = next;
      }
      const c = uCall.value, out = Math.max(...c);
      if (shown !== cue && !out) {
        shown = cue;
        if (cue && cue.at >= 0) sheet?.hang(cue.strip);
        if (cue) uAft.value.forEach((a, i) => {
          const at = cue!.at, d = at < 0 ? door : rise[i];
          // the scales are before the first board, not under it
          a.set(d.x, 0, d.z, 0).multiplyScalar(at === i && at ? 0 : at > i || (!at && !i) ? -1 : 1).setW(at > i ? 1 : 0);
        });
      }
      const going = shown === cue && !!cue;
      for (let i = 0; i < c.length; i++) c[i] = Math.max(0, Math.min(1, c[i] + (going && (cue!.at >= 0 || !i) ? dt * 2.5 : -dt * 2.5)));
      uSwing.value = out ? uSwing.value + dt : 0;
    },
    /** How far the lanterns and the strips have come out to show the way. */
    call: () => Math.max(...uCall.value),
    /** For the tests: where that lantern swings, and whether its strips are for the way down. */
    way: (i: number) => (uCall.value[i] ? uAft.value[i].toArray() : null),
    lit: () => uLit.value.map((l) => l > 0.5).indexOf(true),
  };
}
