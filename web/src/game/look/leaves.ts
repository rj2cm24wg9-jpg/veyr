import type { Rand } from "../engine/noise.ts";

/** Leaves for the shared atlas: each tile is one spray, 256 units square, whatever its size in pixels. */
export type LeafKind = "oak" | "beech" | "pine" | "bush";
type G = CanvasRenderingContext2D;

const PALETTE: Record<LeafKind, readonly (readonly [number, number, number])[]> = {
  oak: [[96, 118, 56], [118, 138, 64], [140, 152, 72], [84, 106, 50], [158, 160, 80]],
  beech: [[134, 152, 70], [156, 168, 80], [116, 136, 60], [178, 178, 92]],
  pine: [[84, 102, 78], [96, 114, 84], [74, 92, 74], [108, 122, 88]],
  bush: [[92, 114, 54], [112, 132, 62], [80, 98, 50], [136, 146, 72]],
};
const css = (c: readonly number[], k: number) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`;

/** the outline of one leaf along +x from its stalk, `l` long */
const BLADE: Record<Exclude<LeafKind, "pine">, (g: G, l: number) => void> = {
  // three pairs of round lobes and a blunt end
  oak: (g, l) => {
    g.moveTo(0, 0);
    for (const side of [-1, 1]) {
      const pts = [[0.16, 0.09], [0.3, 0.24], [0.42, 0.13], [0.56, 0.31], [0.7, 0.16], [0.84, 0.22], [1, 0.02]];
      g.moveTo(0, 0);
      let x = 0, y = 0;
      for (const [px, py] of pts) {
        g.quadraticCurveTo((x + px) * 0.5 * l, side * Math.max(y, py) * 1.15 * l, px * l, side * py * l);
        [x, y] = [px, py];
      }
      g.lineTo(0, 0);
    }
  },
  // birch: broad at the stalk, drawn out to a point
  beech: (g, l) => {
    g.moveTo(0, 0);
    g.bezierCurveTo(0.1 * l, 0.42 * l, 0.55 * l, 0.36 * l, l, 0);
    g.bezierCurveTo(0.55 * l, -0.36 * l, 0.1 * l, -0.42 * l, 0, 0);
  },
  bush: (g, l) => {
    g.moveTo(0, 0);
    g.bezierCurveTo(0.3 * l, 0.34 * l, 0.75 * l, 0.28 * l, l, 0);
    g.bezierCurveTo(0.75 * l, -0.28 * l, 0.3 * l, -0.34 * l, 0, 0);
  },
};

/** `airy`: a spray of separate leafy twigs with sky between them. Without it, the closed round spray that Low's few large cards need. */
export function paintLeaves(g: G, r: Rand, kind: LeafKind, airy = true) {
  const pal = PALETTE[kind], pick = () => pal[Math.floor(r() * pal.length)];
  g.lineCap = "round";
  if (kind === "pine") return paintBough(g, r, pick);
  if (airy) {
    // three small branch ends to a tile, fanned out: finer than one big one, and no card is the outline of a single leaf
    for (const [x, y, a] of [[80, 178, -0.66], [176, 174, 0.7], [128, 104, 0.04]] as const) {
      g.save();
      g.translate(x, y);
      g.rotate(a + (r() - 0.5) * 0.2);
      g.scale(0.6, 0.6);
      g.translate(-128, -128);
      paintSpray(g, r, kind, pick);
      g.restore();
    }
    return;
  }
  const size = kind === "oak" ? 34 : kind === "beech" ? 23 : 21, layers = 4, each = kind === "oak" ? 52 : 84;
  // twigs first, then leaves from the back of the spray to the front: dark ones under, sunlit ones over
  g.strokeStyle = "rgb(74,60,44)";
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.5, l = 62 + r() * 36;
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(128, 128);
    g.quadraticCurveTo(128 + Math.cos(a + 0.4) * l * 0.5, 128 + Math.sin(a + 0.4) * l * 0.5, 128 + Math.cos(a) * l, 128 + Math.sin(a) * l);
    g.stroke();
  }
  // an uneven rim: some sprays reach out, some fall short
  const rim = Array.from({ length: 11 }, () => 0.72 + r() * 0.28);
  for (let k = 0; k < layers; k++)
    for (let i = 0; i < each; i++) {
      const a = r() * Math.PI * 2, f = (a / (Math.PI * 2)) * rim.length, j = Math.floor(f), edge = rim[j % 11] + (rim[(j + 1) % 11] - rim[j % 11]) * (f - j);
      const reach = Math.sqrt(r()) * (122 - size * 0.86) * edge, l = size * (0.7 + r() * 0.45), turn = a + (r() - 0.5) * 1.7;
      leaf(g, kind, 128 + Math.cos(a) * reach, 128 + Math.sin(a) * reach, turn, l, 0.62 + r() * 0.4, pick(), 0.5 + k * 0.17 + r() * 0.12);
    }
}

/** One leaf from its stalk, `flat` narrower than it is because most are seen a little from the side. */
function leaf(g: G, kind: Exclude<LeafKind, "pine">, x: number, y: number, turn: number, l: number, flat: number, c: readonly number[], tone: number) {
  const blade = BLADE[kind];
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(1, flat);
  g.fillStyle = css(c, tone);
  g.beginPath();
  blade(g, l);
  g.fill();
  // the half that faces the light
  g.save();
  g.beginPath();
  g.rect(0, 0, l, l);
  g.clip();
  g.fillStyle = css(c, tone * 1.16);
  g.beginPath();
  blade(g, l);
  g.fill();
  g.restore();
  g.strokeStyle = css(c, tone * 0.78);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(l * 0.86, 0);
  g.stroke();
  g.restore();
}

/** A branch end: one crooked stem across the tile and side twigs off it, each its own feather of small leaves, open between. */
function paintSpray(g: G, r: Rand, kind: Exclude<LeafKind, "pine">, pick: () => readonly [number, number, number]) {
  const size = kind === "oak" ? 28 : kind === "beech" ? 21 : 20;
  const twig = (x: number, y: number, a: number, l: number, tone: number) => {
    const bend = (r() - 0.5) * 0.7, n = Math.max(4, Math.round(l / (size * 0.36))), pts: [number, number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const d = a + bend * (i / n);
      pts.push([x, y, d]);
      x += (Math.cos(d) * l) / n;
      y += (Math.sin(d) * l) / n;
    }
    g.strokeStyle = "rgb(74,60,44)";
    g.lineWidth = 2.2;
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.stroke();
    for (let pass = 0; pass < 2; pass++)
      pts.forEach(([px, py, d], i) => {
        if (i < 1) return;
        const side = (i + pass) % 2 ? 1 : -1, end = i === n;
        leaf(g, kind, px, py, d + (end ? (r() - 0.5) * 0.4 : side * (0.55 + r() * 0.6)), size * (0.75 + r() * 0.4) * (1 - 0.25 * (i / n)), 0.6 + r() * 0.4, pick(), tone + pass * 0.12 + r() * 0.1);
      });
    return pts;
  };
  const stem = twig(128, 236, -Math.PI / 2 + (r() - 0.5) * 0.3, 196, 0.66), sides = 7;
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < sides; i++) {
      if (i % 2 !== k) continue;
      const f = 0.04 + 0.82 * (i / (sides - 1)), [x, y, d] = stem[Math.round(f * (stem.length - 1))], side = i % 2 ? 1 : -1;
      const a = d + side * (1.12 - 0.45 * f + (r() - 0.5) * 0.24), room = Math.abs(((side > 0 ? 250 : 6) - x) / Math.max(0.35, Math.abs(Math.cos(a))));
      const l = Math.min(room - size * 0.7, (112 - 52 * f) * (0.82 + r() * 0.3)), w = twig(x, y, a, l, 0.62 + k * 0.16);
      // a fork, so no twig is a plain feather
      const [fx, fy, fd] = w[Math.floor(w.length * 0.4)];
      twig(fx, fy, fd - side * (0.75 + r() * 0.2), l * 0.4, 0.7 + k * 0.16);
    }
}

/**
 * A fir bough hanging from the top of its tile: a spine and side twigs that reach forward and out, short needles along
 * them all, and air between the twigs so its edge is a row of ragged fingers.
 */
function paintBough(g: G, r: Rand, pick: () => readonly [number, number, number]) {
  const twig = (x: number, y: number, a: number, l: number, tone: number, fur = 7) => {
    const c = pick(), n = Math.max(6, Math.round(l / 1.15)), bend = (r() - 0.5) * 0.35;
    for (let i = 0; i <= n; i++) {
      const t = i / n, d = a + bend * t;
      if (i) { x += (Math.cos(d) * l) / n; y += (Math.sin(d) * l) / n; }
      for (const side of [-1, 1]) {
        const s = fur * (1 - 0.45 * t) * (0.65 + r() * 0.7), b = d + side * (0.85 - 0.4 * t) + (r() - 0.5) * 0.5;
        // needles are dark at the twig's root and pale where they are young
        g.strokeStyle = css(c, tone * (0.74 + 0.3 * t + r() * 0.2));
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(b) * s, y + Math.sin(b) * s);
        g.stroke();
      }
    }
  };
  const n = 17;
  for (let k = 0; k < 2; k++) {
    const tone = 0.72 + k * 0.24;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), side = i % 2 ? 1 : -1, y = 2 + f * 196 + r() * 5 + k * 5;
      // broad a third of the way out, narrow at the tip
      const wide = 116 * Math.min(1, 0.42 + f * 2.2) * (1 - 0.72 * Math.max(0, f - 0.25)) * (0.7 + r() * 0.36), a = Math.PI / 2 - side * (0.98 - 0.3 * f + (r() - 0.5) * 0.3);
      const l = Math.min(wide * (k ? 0.72 : 1), (248 - y) / Math.max(0.2, Math.sin(a)));
      twig(128, y, a, l, tone);
      if (l > 45) {
        const at = l * (0.42 + r() * 0.2), x2 = 128 + Math.cos(a) * at, y2 = y + Math.sin(a) * at;
        twig(x2, y2, a + side * 0.62, l * 0.34, tone, 5.5);
        twig(x2, y2, a - side * 0.5, l * 0.3, tone, 5.5);
      }
    }
  }
  twig(128, 2, Math.PI / 2, 240, 0.9);
}
