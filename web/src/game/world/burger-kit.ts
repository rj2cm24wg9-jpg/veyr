import * as THREE from "three";
import { surface } from "../engine/surface";
import { Frame, put, type Ctx } from "./props";

/**
 * STEVIE-01: the Burger Land prop kit, all code geometry in the zone's one vertex-coloured batch
 * (no textures but the sign's lettering), so the whole land draws in a handful of calls on Low.
 */
export const BURGER = {
  bun: 0xd9953f, bunDark: 0xb87428, seed: 0xfff0c8, patty: 0x5a3220, cheese: 0xffc21f, lettuce: 0x6fae3a, tomato: 0xd8402c,
  ketchup: 0xc8281e, mustard: 0xf2c029, fry: 0xf6cf5a, box: 0xd62a20, cup: 0xf4f0e8, straw: 0xe03a3a, steel: 0x8a8e94, char: 0x2a2624,
} as const;

/** A burger `s` metres across, sitting on the ground at the frame. */
export function burger(ctx: Ctx, f: Frame, s: number, seeds = 14) {
  const r = s / 2;
  put(ctx, "flat", new THREE.CylinderGeometry(r, r * 0.92, s * 0.16, 14), f, 0, s * 0.08, 0, 0, 0, 0, BURGER.bun);
  put(ctx, "flat", new THREE.CylinderGeometry(r * 1.03, r * 1.03, s * 0.13, 14), f, 0, s * 0.225, 0, 0, 0, 0, BURGER.patty);
  put(ctx, "flat", new THREE.BoxGeometry(s * 0.98, s * 0.035, s * 0.98), f, 0, s * 0.31, 0, 0, 0.5, 0, BURGER.cheese);
  put(ctx, "flat", new THREE.CylinderGeometry(r * 1.1, r * 1.06, s * 0.05, 9), f, 0, s * 0.355, 0, 0, 0.3, 0, BURGER.lettuce);
  put(ctx, "flat", new THREE.CylinderGeometry(r * 0.95, r * 0.95, s * 0.06, 12), f, 0, s * 0.41, 0, 0, 0, 0, BURGER.tomato);
  put(ctx, "flat", new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1), f, 0, s * 0.44, 0, 0, 0, 0, BURGER.bun);
  for (let i = 0; i < seeds; i++) {
    const a = i * 2.399, t = 0.25 + (i % 5) * 0.14;
    const x = Math.cos(a) * r * Math.sin(t * 1.5), z = Math.sin(a) * r * Math.sin(t * 1.5);
    const y = s * 0.44 + Math.cos(t * 1.5) * r * 0.72;
    put(ctx, "flat", new THREE.SphereGeometry(s * 0.03, 5, 3).scale(1, 0.5, 1.7), f, x, y, z, 0, a, 0, BURGER.seed, false);
  }
  ctx.col.circle(f.x, f.z, r * 0.95);
}

/** A carton of fries `s` metres tall. */
export function fries(ctx: Ctx, f: Frame, s: number) {
  put(ctx, "flat", new THREE.BoxGeometry(s * 0.7, s * 0.6, s * 0.34), f, 0, s * 0.3, 0, 0, 0, 0, BURGER.box);
  for (let i = 0; i < 9; i++) {
    const x = ((i % 5) - 2) * s * 0.13 + (i > 4 ? s * 0.06 : 0), lean = ((i * 37) % 11 - 5) * 0.035;
    put(ctx, "flat", new THREE.BoxGeometry(s * 0.09, s * (0.62 + (i % 3) * 0.1), s * 0.09), f, x, s * 0.72, i > 4 ? s * 0.07 : -s * 0.07, 0, 0, lean, BURGER.fry, false);
  }
  ctx.col.circle(f.x, f.z, s * 0.36);
}

/** A soda cup with a lid and a straw, `s` metres tall. */
export function soda(ctx: Ctx, f: Frame, s: number) {
  put(ctx, "flat", new THREE.CylinderGeometry(s * 0.24, s * 0.17, s * 0.8, 10), f, 0, s * 0.4, 0, 0, 0, 0, BURGER.cup);
  put(ctx, "flat", new THREE.CylinderGeometry(s * 0.25, s * 0.25, s * 0.06, 10), f, 0, s * 0.83, 0, 0, 0, 0, BURGER.ketchup);
  put(ctx, "flat", new THREE.CylinderGeometry(s * 0.025, s * 0.025, s * 0.5, 5), f, s * 0.07, s * 1.05, 0, 0, 0, 0.18, BURGER.straw, false);
  ctx.col.circle(f.x, f.z, s * 0.24);
}

/** A squeeze bottle, `s` metres tall. */
export function bottle(ctx: Ctx, f: Frame, s: number, color: number) {
  put(ctx, "flat", new THREE.CylinderGeometry(s * 0.17, s * 0.19, s * 0.7, 9), f, 0, s * 0.35, 0, 0, 0, 0, color);
  put(ctx, "flat", new THREE.ConeGeometry(s * 0.17, s * 0.3, 9), f, 0, s * 0.85, 0, 0, 0, 0, color);
  put(ctx, "flat", new THREE.CylinderGeometry(s * 0.035, s * 0.05, s * 0.14, 6), f, 0, s * 1.04, 0, 0, 0, 0, 0xfff6e0, false);
  ctx.col.circle(f.x, f.z, s * 0.2);
}

/**
 * The way in and out: two fry-carton posts carrying a split bun, wide enough to walk through
 * along the frame's z axis. The posts collide; the gap does not.
 */
export function bunArch(ctx: Ctx, f: Frame) {
  for (const side of [-1, 1]) {
    put(ctx, "flat", new THREE.BoxGeometry(1.1, 3.4, 1.1), f, side * 2.6, 1.7, 0, 0, 0, 0, BURGER.box);
    put(ctx, "flat", new THREE.BoxGeometry(1.2, 0.35, 1.2), f, side * 2.6, 2.4, 0, 0, 0, 0, BURGER.mustard, false);
    for (let i = 0; i < 4; i++) put(ctx, "flat", new THREE.BoxGeometry(0.2, 1.0 + (i % 2) * 0.3, 0.2), f, side * 2.6 + (i - 1.5) * 0.24, 3.8, (i % 2) * 0.3 - 0.15, 0, 0, (i - 1.5) * 0.08, BURGER.fry, false);
    const p = f.at(side * 2.6, 0, 0);
    ctx.col.circle(p.x, p.z, 0.75);
  }
  put(ctx, "flat", new THREE.CylinderGeometry(3.7, 3.5, 0.5, 16), f, 0, 4.3, 0, 0, 0, 0, BURGER.bunDark);
  put(ctx, "flat", new THREE.CylinderGeometry(3.8, 3.8, 0.4, 16), f, 0, 4.75, 0, 0, 0, 0, BURGER.patty);
  put(ctx, "flat", new THREE.BoxGeometry(6.6, 0.1, 6.6), f, 0, 5.0, 0, 0, 0.6, 0, BURGER.cheese);
  put(ctx, "flat", new THREE.CylinderGeometry(4.0, 3.9, 0.16, 11), f, 0, 5.12, 0, 0, 0, 0, BURGER.lettuce);
  put(ctx, "flat", new THREE.SphereGeometry(3.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), f, 0, 5.2, 0, 0, 0, 0, BURGER.bun);
  for (let i = 0; i < 22; i++) {
    const a = i * 2.399, t = 0.2 + (i % 6) * 0.2;
    put(ctx, "flat", new THREE.SphereGeometry(0.11, 5, 3).scale(1, 0.5, 1.7), f, Math.cos(a) * 3.7 * Math.sin(t), 5.2 + Math.cos(t) * 3.7 * 0.62, Math.sin(a) * 3.7 * Math.sin(t), 0, a, 0, BURGER.seed, false);
  }
}

/** A lettered board (its own small canvas texture): the land signs itself. Stands on two posts. */
export function burgerSign(ctx: Ctx, f: Frame, lines: [string, string?], w = 3.2): THREE.Mesh | null {
  put(ctx, "flat", new THREE.BoxGeometry(0.16, 2.6, 0.16), f, -w / 2 + 0.2, 1.3, -0.12, 0, 0, 0, BURGER.bunDark);
  put(ctx, "flat", new THREE.BoxGeometry(0.16, 2.6, 0.16), f, w / 2 - 0.2, 1.3, -0.12, 0, 0, 0, BURGER.bunDark);
  put(ctx, "flat", new THREE.BoxGeometry(w + 0.2, 1.5, 0.1), f, 0, 2.2, -0.02, 0, 0, 0, BURGER.box);
  const p = f.at(0, 0, 0);
  ctx.col.box(p.x, p.z, w, 0.4, f.rot);
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 224;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#f2c029";
  g.fillRect(0, 0, 512, 224);
  g.fillStyle = "#c8281e";
  g.fillRect(0, 0, 512, 14);
  g.fillRect(0, 210, 512, 14);
  g.fillStyle = "#3a1c10";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${lines[1] ? 84 : 104}px Georgia, serif`;
  g.fillText(lines[0], 256, lines[1] ? 84 : 112, 480);
  if (lines[1]) {
    g.font = "700 44px Georgia, serif";
    g.fillText(lines[1], 256, 164, 480);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.3), surface({ map: tex }));
  m.position.copy(f.at(0, 2.2, 0.045));
  m.rotation.y = f.rot;
  return m;
}
