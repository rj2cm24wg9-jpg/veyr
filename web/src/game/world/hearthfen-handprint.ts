import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Vector3 } from "three";

/** Old Penn's house, as overworld.ts builds it: where its door is. */
export const PENN_HOUSE = { x: 14.5, z: -7, w: 6, d: 4.8, rot: -Math.PI / 2 - 0.12 } as const;

/** As village-kit.ts builds every door: the plinth it stands on and how far its face is proud of the house. */
const PLINTH = 0.55, FACE = 0.08 + 0.07 + 0.021;
/** High on the planks, above the upper strap. The lintel itself is hidden under the eave from any camera height. */
const UP = 1.72;

/** The palm, then the thumb and four fingers: x, y, half width, half length, lean. Metres, a child's size. */
const HAND = [
  [0, -0.028, 0.044, 0.05, 0],
  [-0.058, -0.012, 0.012, 0.032, 0.85],
  [-0.031, 0.045, 0.011, 0.033, 0.2],
  [-0.004, 0.054, 0.011, 0.037, 0.02],
  [0.024, 0.047, 0.011, 0.033, -0.14],
  [0.049, 0.029, 0.01, 0.027, -0.36],
] as const;

/**
 * After Cookie, the chalk handprint from the nursery is over a door in Hearthfen (Notion, 01 Cookie, "World change").
 * Flat shapes to merge into the village's painted-sign mesh: `h` is the ground's height and `white` is the blank
 * spot on that mesh's sheet.
 */
export function handprint(h: (x: number, z: number) => number, white: readonly [number, number]) {
  const position: number[] = [], color: number[] = [], index: number[] = [], chalk = new Color(0xe6dfca);
  const put = (x: number, y: number) => position.push(x, y, 0);
  HAND.forEach(([cx, cy, hw, hl, lean], i) => {
    const sides = i ? 6 : 8, first = position.length / 3, c = Math.cos(lean), s = Math.sin(lean);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, x = Math.cos(a) * hw, y = Math.sin(a) * hl;
      put(cx + x * c - y * s, cy + x * s + y * c);
      color.push(chalk.r, chalk.g, chalk.b);
    }
    for (let k = 1; k < sides - 1; k++) index.push(first, first + k, first + k + 1);
  });
  const n = position.length / 3, geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new Float32BufferAttribute(Array.from({ length: n }, () => [0, 0, 1]).flat(), 3));
  geo.setAttribute("color", new Float32BufferAttribute(color, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(Array.from({ length: n }, () => white).flat(), 2));
  geo.setIndex(index);
  // the house stands on the lowest of its corners and its middle, as groundMin() has it
  const turn = new Matrix4().makeRotationY(PENN_HOUSE.rot).setPosition(PENN_HOUSE.x, 0, PENN_HOUSE.z), corner = new Vector3();
  let ground = Infinity;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
    corner.set((a * PENN_HOUSE.w) / 2, 0, (b * PENN_HOUSE.d) / 2).applyMatrix4(turn);
    ground = Math.min(ground, h(corner.x, corner.z));
  }
  const local = new Vector3(0.14, PLINTH + UP, PENN_HOUSE.d / 2 + FACE + 0.006); // a hair proud of the planks
  return geo
    .translate(local.x, local.y, local.z)
    .applyMatrix4(turn.setPosition(PENN_HOUSE.x, ground, PENN_HOUSE.z));
}
