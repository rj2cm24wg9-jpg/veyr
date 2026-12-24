/**
 * The trinket's effect, seen in the world. A ring or amulet raises a ward of cut panes in its own stone's colour about the hero, and
 * again when it softens a blow; the hound bell sends its note out along the ground. Taken off, the same thing sinks or draws in.
 * One draw while it lasts, about a second, and none at all otherwise.
 */
import * as THREE from "three";

export type Ward = "on" | "off" | "kept";
type C = readonly [number, number, number];
const LASTS: Record<Ward, number> = { on: 1.5, off: 0.8, kept: 0.55 };
const PANES = 9, NOTES = 3, SIDES = 28;

function build(put: (p: C, c: C, a: number) => void, gem: C, lit: C, bell: boolean) {
  if (bell) {
    // three low walls of sound, one inside another, fading upward
    for (let r = 0; r < NOTES; r++) {
      const far = 1 - r * 0.24, tall = 0.16 - r * 0.03;
      for (let i = 0; i < SIDES; i++) {
        const at = (k: number, y: number): C => { const a = (2 * Math.PI * k) / SIDES; return [Math.sin(a) * far, y, Math.cos(a) * far]; };
        const [a, b, c, d] = [at(i, 0.03), at(i + 1, 0.03), at(i + 1, tall), at(i, tall)], full = 0.95 - r * 0.2;
        for (const [p, q, k] of [[a, lit, full], [b, lit, full], [c, gem, 0], [a, lit, full], [c, gem, 0], [d, gem, 0]] as const) put(p, q, k);
      }
    }
    return;
  }
  // kite-shaped panes standing in a circle, each with a lit half and a deep half, as a cut stone has
  for (let i = 0; i < PANES; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / PANES, w = 0.13, h = i % 2 ? 0.4 : 0.5, out = 0.66;
    const at = (x: number, y: number, r: number): C => [Math.sin(a) * r + Math.cos(a) * x, y, Math.cos(a) * r - Math.sin(a) * x];
    const top = at(0, h, out), foot = at(0, -h, out), mid = at(0, 0.12, out + 0.07), left = at(-w, 0.12, out - 0.02), right = at(w, 0.12, out - 0.02);
    for (const [p, q, r, c] of [[top, left, mid, lit], [left, foot, mid, lit], [top, mid, right, gem], [mid, foot, right, gem]] as const) {
      // brightest at the crown, thinning to nothing at the foot, as painted light would
      const a = (v: C) => (v === top ? 0.8 : v === foot ? 0 : v === mid ? 0.3 : 0.5);
      put(p, c, a(p)); put(q, c, a(q)); put(r, c, a(r));
    }
  }
}

export function wardMesh(gem: C, lit: C, bell: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const at: number[] = [], tint: number[] = [], c = new THREE.Color();
  build((p, q, a) => { at.push(...p); c.setRGB(q[0] / 255, q[1] / 255, q[2] / 255, THREE.SRGBColorSpace); tint.push(c.r, c.g, c.b, a); }, gem, lit, bell);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(tint, 4));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }));
  m.name = "trinket-ward";
  m.frustumCulled = false;
  return m;
}

export class TrinketWard {
  private mesh: ReturnType<typeof wardMesh> | null = null;
  private kind: Ward = "on";
  private bell = false;
  private t = 0;

  show(kind: Ward, gem: C, lit: C, bell: boolean) {
    this.clear();
    this.mesh = wardMesh(gem, lit, bell);
    this.kind = kind;
    this.bell = bell;
    this.t = 0;
  }

  /** Stands about `hero`, the group the hero is posed in. */
  step(hero: THREE.Object3D | null, dt: number) {
    const m = this.mesh;
    if (!m || !hero) return;
    if (m.parent !== hero) hero.add(m);
    this.t += Math.min(Math.max(dt, 0), 0.1) / LASTS[this.kind];
    const t = this.t;
    if (t >= 1) return this.clear();
    const back = this.kind === "off", ease = 1 - (1 - t) ** 3, fade = t < 0.6 ? 1 : (1 - t) / 0.4;
    if (this.bell) {
      const r = back ? 2.4 * (1 - ease) + 0.3 : 0.5 + 3 * ease;
      m.scale.set(r, 1, r);
      m.position.y = 0;
    } else {
      const wide = this.kind === "kept" ? 1.12 - 0.12 * ease : back ? 1 - 0.25 * ease : 0.8 + 0.2 * ease;
      m.scale.set(wide, 1, wide);
      m.position.y = this.kind === "kept" ? 1.05 : back ? 1.05 - 0.75 * ease : 0.35 + 0.7 * ease;
      m.rotation.y = this.kind === "kept" ? 0 : ease * 0.7;
    }
    m.material.opacity = fade * (back ? 0.6 : 0.9);
  }

  clear() {
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
    this.mesh = null;
  }
}
