/** Corrin's windfall: his apples are down in the lane. Gather five and tip them into the barrow by hand, the way a
 * market morning goes: the heap shows on the barrow and his full basket stands on the counter until the stall restocks.
 * No coin, item or quest, nothing saved, and nothing waits on it. */
import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import { APPLES_MESH, BASKET_MESH, HEAP_MESH } from "./hearthfen-market-meshes.ts";

/** Where they fell (world x, z): clear of every other prompt. */
export const APPLES = [[3.2, -2.2], [1.4, -4.6], [1.4, -8.2], [8.8, -6.8], [6.2, -0.4]] as const;
export const HAND_IN = { x: 7.9, z: -9.4, r: 2.2 } as const;
/** On the stall's counter (its own frame). */
export const BASKET_AT = [0.8, 0.9, 0.85] as const;

export class Windfall {
  private taken = new Set<number>();
  private dirty = false;
  given = false;

  get carried() { return this.given ? 0 : this.taken.size; }
  lying(i: number) { return !this.given && !this.taken.has(i); }
  reset() { this.taken.clear(); this.given = false; this.dirty = true; }
  /** True once after what shows has changed. */
  redraw() { const d = this.dirty; this.dirty = false; return d; }

  /** The five apples and the barrow, for the game's Interact key and button. */
  uses(say: (text: string) => void) {
    const all = APPLES.length;
    const prompt = (x: number, z: number, r: number, label: () => string | null, act: () => void) => ({ x, z, r, height: 0.8, radius: 0.6, fallback: () => true, label, act });
    return [
      ...APPLES.map(([x, z], i) => prompt(x, z, 1.6, () => (this.lying(i) ? "Pick up the windfall" : null), () => {
        if (!this.lying(i)) return;
        this.taken.add(i);
        this.dirty = true;
        say(this.taken.size < all ? `Windfall apples: ${this.taken.size} of ${all}.` : "That is all five. Tip them into Corrin's barrow.");
      })),
      // the barrow is solid: its "near face" for the first-person sight test is its far corner
      { ...prompt(HAND_IN.x, HAND_IN.z, HAND_IN.r, () => (this.carried === all ? "Tip in the apples" : null), () => {
        if (this.carried !== all) return;
        this.given = true;
        this.dirty = true;
        say("Corrin: “Every one! You’ve saved my morning.”");
      }), radius: 1.3 },
    ];
  }
}

export const windfall = new Windfall();

/** The apples on the ground, the heap on the barrow and the basket on the counter, for the signs' mesh: what is not
 * there is folded to a point. */
export function buildWindfall(unpack: (mesh: string) => BufferGeometry, uv: readonly [number, number], h: (x: number, z: number) => number, barrow: Matrix4, stall: Matrix4, round: Windfall = windfall) {
  const parts = [
    ...APPLES.map(([x, z], i) => ({ mesh: APPLES_MESH, on: new Matrix4().makeRotationY(i * 1.9).setPosition(x, h(x, z), z), shows: () => round.lying(i) })),
    { mesh: HEAP_MESH, on: barrow, shows: () => round.given },
    { mesh: BASKET_MESH, on: stall.clone().multiply(new Matrix4().makeTranslation(...BASKET_AT)), shows: (shut: boolean) => round.given && !shut },
  ].map((part) => {
    const g = unpack(part.mesh).applyMatrix4(part.on);
    return { ...part, at: g.getAttribute("position").array as Float32Array, nor: g.getAttribute("normal").array as Float32Array, color: g.getAttribute("color").array as Float32Array, home: new Vector3().setFromMatrixPosition(part.on) };
  });
  const corners = parts.reduce((n, p) => n + p.at.length / 3, 0);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("normal", new Float32BufferAttribute(new Float32Array(corners * 3), 3));
  geo.setAttribute("color", new Float32BufferAttribute(parts.flatMap((p) => Array.from(p.color)), 3));
  geo.setAttribute("uv", new Float32BufferAttribute(Array.from({ length: corners }, () => uv).flat(), 2));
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
