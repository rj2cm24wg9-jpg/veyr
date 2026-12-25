/** Corrin's windfall: his apples are down in the lane. Gather five and tip them into the barrow by hand, the way a
 * market morning goes: the heap shows on the barrow and his full basket stands on the counter until the stall restocks.
 * No coin, item or quest, and nothing waits on it. Remembered over a reload for the character on this device. */
import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, PlaneGeometry, Vector3 } from "three";
import { APPLES_MESH, BASKET_MESH, HEAP_MESH } from "./hearthfen-market-meshes.ts";
import { note, recall } from "./hearthfen-memory.ts";
import { AWAY_MS } from "./hearthfen-stock.ts";
import { whose } from "./seam-memory.ts";
import { CORRIN_SAYS } from "../play/small-talk.ts";

/** Where they fell (world x, z): clear of every other prompt. */
export const APPLES = [[3.2, -2.2], [1.4, -4.6], [1.4, -8.2], [8.8, -6.8], [6.2, -0.4]] as const;
export const HAND_IN = { x: 7.9, z: -9.4, r: 2.2 } as const;
/** On the stall's counter (its own frame). */
export const BASKET_AT = [0.8, 0.9, 0.85] as const;

/** Corrin's card stands in the heap on a stake, painted on both sides. */
/** `turn` (from the barrow's own heading) faces it up the lane to the stall, the way you come with the apples. */
export const CARD = { w: 0.76, h: 0.43, y: 1.66, stake: 0.05, turn: -1 } as const;
export const CARD_CORNERS = 24;
const THANKS = `Corrin: “${CORRIN_SAYS.thanks}”`;

export class Windfall {
  private taken = new Set<number>();
  private dirty = false;
  given = false;

  /** `kept`: the name it is remembered by; none, and it is not. */
  private kept?: string;
  constructor(kept?: string) { this.kept = kept; }

  private owner = "";
  /** Another character may be playing in the same tab: theirs is another note. */
  sync() { if (this.kept && this.owner !== whose()) this.load(); }
  private keep() { if (this.kept) note(this.kept, { taken: [...this.taken], given: this.given }); }
  /** As the character left it: what was gathered stays gathered; a finished round stands until a night has passed. */
  load() {
    this.owner = whose();
    const n = this.kept ? recall(this.kept) : undefined, over = n?.v.given === true;
    const taken = n && Array.isArray(n.v.taken) && !(over && n.age > AWAY_MS) ? n.v.taken : [];
    this.taken = new Set(taken.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < APPLES.length));
    this.given = over && n.age <= AWAY_MS;
    this.dirty = true;
  }

  get carried() { return this.given ? 0 : this.taken.size; }
  lying(i: number) { return !this.given && !this.taken.has(i); }
  reset() { this.taken.clear(); this.given = false; this.dirty = true; this.keep(); }
  /** True once after what shows has changed. */
  redraw() { const d = this.dirty; this.dirty = false; return d; }

  /** The five apples and the barrow, for the game's Interact key and button. */
  uses(say: (text: string) => void) {
    const all = APPLES.length;
    const prompt = (x: number, z: number, r: number, label: () => string | null, act: () => void) => ({ x, z, r, height: 0.8, radius: 0.6, fallback: () => true, label: () => { this.sync(); return label(); }, act: () => { this.sync(); act(); } });
    return [
      ...APPLES.map(([x, z], i) => prompt(x, z, 1.6, () => (this.lying(i) ? "Pick up the windfall" : null), () => {
        if (!this.lying(i)) return;
        this.taken.add(i);
        this.dirty = true;
        this.keep();
        say(this.taken.size < all ? `Windfall apples: ${this.taken.size} of ${all}.` : "That is all five. Tip them into Corrin's barrow.");
      })),
      // the barrow is solid: its "near face" for the first-person sight test is its far corner
      { ...prompt(HAND_IN.x, HAND_IN.z, HAND_IN.r, () => (this.given ? "Read Corrin's note" : this.carried === all ? "Tip in the apples" : null), () => {
        if (!this.given) {
          if (this.carried !== all) return;
          this.given = true;
          this.dirty = true;
          this.keep();
        }
        say(THANKS);
      }), radius: 1.3 },
    ];
  }
}

export const windfall = new Windfall("apples");

/** The apples on the ground, the heap on the barrow and the basket on the counter, for the signs' mesh: what is not
 * there is folded to a point. */
export function buildWindfall(unpack: (mesh: string) => BufferGeometry, uv: readonly [number, number], h: (x: number, z: number) => number, barrow: Matrix4, stall: Matrix4, round: Windfall = windfall, card: readonly [number, number, number, number] = [0, 0, 1, 1]) {
  const meshes = [
    ...APPLES.map(([x, z], i) => ({ mesh: APPLES_MESH, on: new Matrix4().makeRotationY(i * 1.9).setPosition(x, h(x, z), z), shows: () => round.lying(i) })),
    { mesh: HEAP_MESH, on: barrow, shows: () => round.given },
    { mesh: BASKET_MESH, on: stall.clone().multiply(new Matrix4().makeTranslation(...BASKET_AT)), shows: (shut: boolean) => round.given && !shut },
  ].map((part) => {
    const g = unpack(part.mesh).applyMatrix4(part.on), n = g.getAttribute("position").count;
    return { shows: part.shows, home: new Vector3().setFromMatrixPosition(part.on), g, uv: Array.from({ length: n }, () => uv).flat() };
  });
  // the card and its stake, each seen from both sides
  const quad = (w: number, h: number, y: number, turn: number, rgb: readonly [number, number, number], map: (u: number, v: number) => readonly number[]) => {
    const g = new PlaneGeometry(w, h).toNonIndexed(), tex = g.getAttribute("uv");
    const painted = Array.from({ length: tex.count }, (_, k) => map(tex.getX(k), tex.getY(k))).flat();
    g.translate(0, y, 0.012).rotateY(turn + CARD.turn).applyMatrix4(barrow);
    g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: tex.count }, () => rgb).flat(), 3));
    return { g, uv: painted };
  };
  const faces = [0, Math.PI].flatMap((turn) => [
    quad(CARD.stake, CARD.y - CARD.h / 2 - 0.9, (CARD.y - CARD.h / 2 + 0.9) / 2, turn, [0.09, 0.05, 0.025], () => uv),
    quad(CARD.w, CARD.h, CARD.y, turn, [1, 1, 1], (u, v) => [card[0] + u * card[2], card[1] + v * card[3]]),
  ]);
  // one part for the card, so it folds away as one
  const joined = (name: string) => new Float32BufferAttribute(faces.flatMap((f) => Array.from(f.g.getAttribute(name).array)), 3);
  const sign = new BufferGeometry().setAttribute("position", joined("position")).setAttribute("normal", joined("normal")).setAttribute("color", joined("color"));
  const parts = [...meshes, { shows: () => round.given, home: new Vector3().setFromMatrixPosition(barrow), g: sign, uv: faces.flatMap((f) => f.uv) }]
    .map((p) => ({ ...p, at: p.g.getAttribute("position").array as Float32Array, nor: p.g.getAttribute("normal").array as Float32Array, color: p.g.getAttribute("color").array as Float32Array }));
  const corners = parts.reduce((n, p) => n + p.at.length / 3, 0);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("normal", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("color", new Float32BufferAttribute(parts.flatMap((p) => Array.from(p.color)), 3));
  geo.setAttribute("uv", new Float32BufferAttribute(parts.flatMap((p) => p.uv), 2));
  /** `shut`: the stall's goods are under the counter, the basket with them. */
  const pose = (at: BufferAttribute, nor: BufferAttribute, first: number, shut = false) => {
    let i = first;
    for (const p of parts) {
      const out = p.shows(shut);
      for (let k = 0; k < p.at.length; k += 3, i++) {
        if (out) at.setXYZ(i, p.at[k], p.at[k + 1], p.at[k + 2]);
        else at.setXYZ(i, p.home.x, p.home.y, p.home.z);
        nor.setXYZ(i, p.nor[k], p.nor[k + 1], p.nor[k + 2]);
      }
    }
    for (const a of [at, nor]) { a.addUpdateRange(first * 3, corners * 3); a.needsUpdate = true; }
  };
  pose(geo.getAttribute("position") as BufferAttribute, geo.getAttribute("normal") as BufferAttribute, 0);
  return { geo, corners, pose };
}
