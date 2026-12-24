import type { Rand } from "../engine/noise.ts";

/** Leaves for the shared atlas: each tile is one spray, 256 units square, whatever its size in pixels. */
export type LeafKind = "oak" | "beech" | "pine" | "bush";
type G = CanvasRenderingContext2D;

const PALETTE: Record<LeafKind, readonly (readonly [number, number, number])[]> = {
  oak: [[96, 118, 56], [118, 138, 64], [140, 152, 72], [84, 106, 50], [158, 160, 80]],
  beech: [[134, 152, 70], [156, 168, 80], [116, 136, 60], [178, 178, 92]],
  pine: [[62, 86, 58], [76, 102, 64], [52, 74, 52], [94, 114, 70]],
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

export function paintLeaves(g: G, r: Rand, kind: LeafKind) {
  const pal = PALETTE[kind], pick = () => pal[Math.floor(r() * pal.length)];
  g.lineCap = "round";
  if (kind === "pine") return paintBough(g, r, pick);
  const size = kind === "oak" ? 34 : kind === "beech" ? 23 : 21, blade = BLADE[kind], layers = 4, each = kind === "oak" ? 52 : 84;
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
      const c = pick(), tone = 0.5 + k * 0.17 + r() * 0.12;
      g.save();
      g.translate(128 + Math.cos(a) * reach, 128 + Math.sin(a) * reach);
      g.rotate(turn);
      g.scale(1, 0.62 + r() * 0.4); // most leaves are seen a little from the side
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
}

/** A fir bough hanging from the top of its tile: a spine, side twigs that point down and out, and needles along them all. */
function paintBough(g: G, r: Rand, pick: () => readonly [number, number, number]) {
  const twig = (x: number, y: number, a: number, l: number, tone: number) => {
    const c = pick(), n = Math.max(5, Math.round(l / 2.6)), ex = Math.cos(a), ey = Math.sin(a);
    g.strokeStyle = css([86, 66, 46], tone);
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + ex * l, y + ey * l);
    g.stroke();
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x + ex * l * t, py = y + ey * l * t, s = (13 - 5 * t) * (0.8 + r() * 0.4);
      for (const side of [-1, 1]) {
        const b = a + side * (0.95 - 0.45 * t) + (r() - 0.5) * 0.25;
        g.strokeStyle = css(c, tone * (0.82 + r() * 0.36));
        g.lineWidth = 2.1;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(b) * s, py + Math.sin(b) * s);
        g.stroke();
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    const tone = 0.6 + k * 0.23;
    for (let i = 0; i < 15; i++) {
      const y = 4 + i * 14.5 + r() * 6, side = (i + k) % 2 ? 1 : -1, wide = 108 * Math.min(1, 0.55 + i * 0.09) * Math.min(1, (264 - y) / 120), a = Math.PI / 2 - side * (0.95 - i * 0.022 + (r() - 0.5) * 0.24);
      const l = Math.min(wide * (0.78 + r() * 0.3), (246 - y) / Math.max(0.2, Math.sin(a)) - 8);
      if (l < 8) continue;
      const x = 128 + (r() - 0.5) * 8;
      twig(x, y, a, l, tone);
      twig(x + Math.cos(a) * l * 0.45, y + Math.sin(a) * l * 0.45, a + side * 0.6, l * 0.42, tone);
      twig(x + Math.cos(a) * l * 0.35, y + Math.sin(a) * l * 0.35, a - side * 0.55, l * 0.4, tone);
    }
    twig(128, 2, Math.PI / 2 + (r() - 0.5) * 0.05, 232, tone);
  }
}
