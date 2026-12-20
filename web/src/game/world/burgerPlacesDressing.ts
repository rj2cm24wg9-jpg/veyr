import { Matrix4, Vector3, type Object3D } from "three";
import { Batch, boxUV, tint } from "../engine/kit.ts";
import { smoothPath } from "../engine/noise.ts";
import type { bench, crate, Ctx } from "./props.ts";

export const BURGER_SPUR_PATH = smoothPath([
  [-128, 0.8], [-128, 12], [-130, 26], [-130, 39], [-130, 59], [-130, 65],
]);

const TURNOUT = { x: -122.5, z: 39, radius: 2.8 };
const WAYSTONES = [[-124.7, 7], [-133.1, 23], [-134.1, 53], [-125.9, 53]] as const;
const STONE_RADIUS = 0.57;

export const BURGER_DRESSING_FOOTPRINTS: readonly (readonly [number, number, number])[] = [
  ...WAYSTONES.map(([x, z]) => [x, z, STONE_RADIUS] as const),
  [TURNOUT.x, TURNOUT.z, TURNOUT.radius],
];

export function addBurgerPlacesDressing(parent: Object3D, ctx: Ctx, ox: number, kit: { bench: typeof bench; crate: typeof crate }) {
  const batch = new Batch();
  const dressing = { ...ctx, batch };
  const frame = (x: number, z: number, yaw = 0) => new Matrix4().makeRotationY(yaw).setPosition(x, ctx.h(x, z), z);
  const timber = 0x584334;
  const ochre = 0xb89045;
  const part = (f: Matrix4, w: number, h: number, d: number, x: number, y: number, z: number, color: number, pitch = 0) => {
    const g = boxUV(w, h, d, 1, 1);
    tint(g, color);
    g.rotateX(pitch).translate(x, y, z).applyMatrix4(f);
    batch.add("flat", ctx.M.flat, g, false);
  };

  for (const [x, z] of WAYSTONES) {
    const f = frame(ox + x, z, x < -130 ? -0.14 : 0.15);
    part(f, 0.84, 0.44, 0.65, 0, 0.15, 0, 0x777469);
    part(f, 0.54, 0.92, 0.46, 0, 0.65, 0, 0x999184);
    part(f, 0.55, 0.12, 0.47, 0, 0.95, 0, ochre);
    part(f, 0.39, 0.17, 0.36, 0, 1.13, 0, 0xaba28e);
    ctx.col.circle(ox + x, z, STONE_RADIUS);
  }

  const yaw = -Math.PI / 2;
  const shelter = frame(ox + TURNOUT.x, TURNOUT.z, yaw);
  const point = (x: number, z: number) => new Vector3(x, 0, z).applyMatrix4(shelter);
  const ground = ctx.h(ox + TURNOUT.x, TURNOUT.z);
  for (const x of [-1.65, 1.65]) for (const z of [-0.96, 0.96]) {
    const p = point(x, z);
    const post = frame(p.x, p.z, yaw);
    const top = ground + (z > 0 ? 2.55 : 2.12) - ctx.h(p.x, p.z);
    part(post, 0.24, 0.26, 0.24, 0, 0.08, 0, 0x817b6e);
    part(post, 0.16, top, 0.16, 0, top / 2, 0, timber);
    ctx.col.circle(p.x, p.z, 0.16);
  }
  for (const z of [-0.96, 0.96]) {
    part(shelter, 3.6, 0.15, 0.14, 0, z > 0 ? 2.53 : 2.10, z, timber);
  }
  for (let i = 0; i < 5; i++) {
    part(shelter, 0.77, 0.07, 2.48, (i - 2) * 0.77, 2.40, 0, i % 2 ? 0xab8a5d : 0x6a7160, -0.22);
  }
  part(shelter, 3.85, 0.24, 0.07, 0, 2.53, 1.19, ochre);

  const seat = point(0, -0.48);
  kit.bench(dressing, seat.x, seat.z, yaw);
  ctx.col.box(seat.x, seat.z, 1.6, 0.4, yaw);
  const supplies = point(1.1, -0.54);
  kit.crate(dressing, supplies.x, supplies.z, 0.60, yaw + 0.12);

  for (const mesh of batch.build(parent)) {
    mesh.name = "burger-spur-dressing-" + mesh.name;
    mesh.castShadow = false;
  }
}
