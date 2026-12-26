import { chartPoint, type Chart } from "../game/data/chart.ts";
import { cellRevealed, decodeSurvey, SURVEY_SIZE } from "../game/data/discovery.ts";
import { PORTALS, SHRINES, ZONES, type LandId, type ZoneId } from "../game/data/zones.ts";
import { CAVE_BY_ID, isCave, type CaveBiome } from "../game/data/caves.ts";
import { BURGER_TRACK } from "../game/world/burgerPlaces.ts";

type Size = { w: number; h: number; dpr: number };
type Point = readonly [number, number];
const palette: Record<LandId, readonly string[]> = {
  over: ["#67754a", "#8a8c51", "#52786e", "#b38248"],
  castle: ["#965955", "#b88656", "#5e7172", "#a28b61"],
  kingdom: ["#758248", "#a6a05c", "#57817a", "#be8f4f"],
  hunt: ["#536b4d", "#7c8149", "#5c746c", "#b28c59"],
  kennel: ["#825d47", "#9b8159", "#756757", "#ba875a"],
  mire: ["#52796b", "#728047", "#4e6662", "#a89351"],
  keep: ["#6c6870", "#847f6d", "#85745c", "#a37656"],
  waste: ["#876c55", "#8a8068", "#6c6866", "#ad854f"],
  citadel: ["#596d68", "#7b7467", "#536465", "#94805c"],
  mine: ["#5d4b3e", "#7a6248", "#4d4a46", "#a07848"],
  burger: ["#c98a3c", "#e0b45c", "#6f8f3a", "#b0402c"],
};
/** Caves are painted in their rock's colours. */
const cavePalette: Record<CaveBiome, readonly string[]> = {
  earth: ["#5d4b3e", "#7a6248", "#4d4a46", "#a07848"], root: ["#4b5a3e", "#6c6a44", "#44524a", "#8f7a4a"],
  mine: ["#5d4b3e", "#7a6248", "#4d4a46", "#a07848"], crystal: ["#4a4f6a", "#5f6a8a", "#3e4a5c", "#8a7ab0"],
  blight: ["#3f5a4a", "#5a6a3e", "#3a4a44", "#7a8a4a"], ruin: ["#5a5660", "#726c62", "#4a4a52", "#8a7a62"],
  frost: ["#5a7088", "#7a92a8", "#4a5a70", "#a8c8e0"], ember: ["#6a3e2e", "#8a4a2a", "#4a3430", "#c0703a"],
  heart: ["#5a3e6a", "#7a4a8a", "#3e3050", "#c87ad8"],
};
const paletteOf = (zone: ZoneId) => isCave(zone) ? cavePalette[CAVE_BY_ID[zone].biome] : palette[zone as LandId];
const cache = new Map<string, HTMLCanvasElement>();
const TAU = Math.PI * 2;
export const mapPoint = (zone: ZoneId, size: Size, x: number, z: number) =>
  chartPoint(ZONES[zone].bounds, x, z, size.w, size.h, 24);

const seedOf = (zone: ZoneId) => [...zone].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), 5381);
function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surface(cv: HTMLCanvasElement, { w, h, dpr }: Size) {
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext("2d")!;
  g.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0);
  return g;
}

function wash(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, alpha: number, tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(rx, ry);
  const ink = g.createRadialGradient(0, 0, 0.12, 0, 0, 1);
  ink.addColorStop(0, color);
  ink.addColorStop(0.66, color + "78");
  ink.addColorStop(1, color + "00");
  g.globalAlpha = alpha;
  g.fillStyle = ink;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

function paperGrain(g: CanvasRenderingContext2D, w: number, h: number, random: () => number) {
  for (let i = 0; i < w * h / 15; i++) {
    const x = random() * w;
    const y = random() * h;
    g.fillStyle = i % 3 ? "#5b392315" : "#fff4d459";
    g.fillRect(x, y, 0.4 + random() * 2, 0.6);
  }
}

function compass(g: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.strokeStyle = "#694535";
  g.fillStyle = "#694535";
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(0, 0, 12, 0, TAU);
  g.stroke();
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(0, i === 0 ? -17 : -13);
    g.lineTo(3.4, 0);
    g.lineTo(-3.4, 0);
    g.closePath();
    if (i % 2 === 0) g.fill(); else g.stroke();
    g.rotate(Math.PI / 2);
  }
  g.font = "bold 10px Georgia, serif";
  g.textAlign = "center";
  g.fillText("N", 0, -21);
  g.fillText("S", 0, 24);
  g.fillText("E", 20, 3);
  g.fillText("W", -20, 3);
  g.restore();
}

function footpaths(g: CanvasRenderingContext2D, zone: ZoneId, size: Size) {
  const nodes = [...SHRINES.filter((s) => s.zone === zone), ...PORTALS.filter((p) => p.from === zone && p.to !== "burger")]
    .map(({ x, z }) => mapPoint(zone, size, x, z));
  const connected: Point[] = nodes.splice(0, 1);
  g.strokeStyle = "#714c3ca6";
  g.lineWidth = 1.5;
  g.setLineDash([2, 3.6]);
  while (nodes.length) {
    let best = Infinity;
    let end = 0;
    let start = connected[0];
    nodes.forEach(([x, y], i) => {
      for (const p of connected) {
        const distance = (x - p[0]) ** 2 + (y - p[1]) ** 2;
        if (distance < best) { best = distance; end = i; start = p; }
      }
    });
    const [x, y] = nodes.splice(end, 1)[0];
    const [sx, sy] = start;
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo((sx + x) / 2 + (y - sy) * 0.16, (sy + y) / 2 + (sx - x) * 0.16, x, y);
    g.stroke();
    connected.push([x, y]);
  }
  if (zone === "kingdom") {
    const track = BURGER_TRACK.points.map(([x, z]) => mapPoint(zone, size, x, z));
    g.beginPath();
    g.moveTo(...track[0]);
    for (const point of track.slice(1)) g.lineTo(...point);
    g.stroke();
  }
  g.setLineDash([]);
}

function frame(g: CanvasRenderingContext2D, w: number, h: number) {
  g.strokeStyle = "#76513b";
  g.lineWidth = 1;
  g.strokeRect(5.5, 5.5, w - 11, h - 11);
  g.strokeStyle = "#76513b66";
  g.strokeRect(9.5, 9.5, w - 19, h - 19);
  for (const [x, y] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) {
    g.fillStyle = "#76513b";
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    g.fillRect(-2.6, -2.6, 5.2, 5.2);
    g.restore();
  }
}

function field(zone: ZoneId, size: Size) {
  const b = ZONES[zone].bounds;
  const [left, top] = mapPoint(zone, size, b.minX, b.maxZ);
  const [right, bottom] = mapPoint(zone, size, b.maxX, b.minZ);
  return { left, top, width: right - left, height: bottom - top };
}

function terrain(zone: ZoneId, size: Size) {
  const key = `${zone}:${size.w}:${size.h}:${size.dpr}`;
  const kept = cache.get(key);
  if (kept) {
    cache.delete(key);
    cache.set(key, kept);
    return kept;
  }
  const { w, h } = size;
  const cv = document.createElement("canvas");
  const g = surface(cv, size);
  const random = randomFrom(seedOf(zone));
  const { left, top, width, height } = field(zone, size);
  g.fillStyle = "#d6b684";
  g.fillRect(0, 0, w, h);
  wash(g, w * 0.48, h * 0.48, w * 0.7, h * 0.74, "#f3dfb4", 1);
  g.save();
  g.beginPath();
  g.rect(left, top, width, height);
  g.clip();
  const colors = paletteOf(zone);
  for (let i = 0; i < 42; i++) {
    wash(g, left + random() * width, top + random() * height, width * (0.11 + random() * 0.28), height * (0.07 + random() * 0.28),
      colors[i % colors.length], 0.24 + random() * 0.34, (random() - 0.5) * 1.7);
  }
  g.strokeStyle = "#51422c42";
  g.lineWidth = 0.8;
  for (let i = 0; i < 26; i++) {
    const x = left + random() * width;
    const y = top + random() * height;
    const a = Math.min(width, height) * (0.04 + random() * 0.12);
    g.beginPath();
    for (let j = 0; j <= 20; j++) {
      const t = j / 20 * TAU;
      const r = a * (1 + 0.17 * Math.sin(3 * t + i) + 0.1 * Math.cos(5 * t + i));
      const px = x + Math.cos(t) * r;
      const py = y + Math.sin(t) * r * 0.56;
      if (j === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();
  }
  footpaths(g, zone, size);
  g.restore();
  paperGrain(g, w, h, random);
  cache.set(key, cv);
  if (cache.size > 6) cache.delete(cache.keys().next().value!);
  return cv;
}

function fog(g: CanvasRenderingContext2D, zone: ZoneId, size: Size, encoded: Chart["survey"]) {
  const { left, top, width, height } = field(zone, size);
  const bytes = decodeSurvey(encoded);
  const dx = width / SURVEY_SIZE;
  const dy = height / SURVEY_SIZE;
  const random = randomFrom(seedOf(zone) ^ 0x7467);
  const veil = document.createElement("canvas");
  const cloud = surface(veil, size);
  cloud.fillStyle = "#b7a08a";
  cloud.fillRect(left, top, width, height);
  cloud.save();
  cloud.beginPath();
  cloud.rect(left, top, width, height);
  cloud.clip();
  for (let i = 0; i < 46; i++) {
    wash(cloud, left + random() * width, top + random() * height, width * (0.14 + random() * 0.3), height * (0.08 + random() * 0.20),
      i % 3 ? "#d3c0a9" : "#827765", 0.36, -0.37);
  }
  paperGrain(cloud, size.w, size.h, random);
  cloud.globalCompositeOperation = "destination-out";
  for (let row = 0; row < SURVEY_SIZE; row++) {
    for (let col = 0; col < SURVEY_SIZE; col++) {
      const x = left + (col + 0.5) * dx;
      const y = top + (SURVEY_SIZE - row - 0.5) * dy;
      const edge = 0.94 + random() * 0.16;
      if (cellRevealed(bytes, col, row)) {
        wash(cloud, x, y, dx * edge, dy * edge, "#000000", 1);
        cloud.fillStyle = "#000";
        cloud.fillRect(x - dx * 0.5, y - dy * 0.5, dx, dy);
      }
    }
  }
  cloud.restore();
  g.drawImage(veil, 0, 0, size.w, size.h);
  g.strokeStyle = "#76513b83";
  g.strokeRect(left, top, width, height);
}

export function paintMap(cv: HTMLCanvasElement, zone: ZoneId, survey: Chart["survey"], size: Size) {
  const g = surface(cv, size);
  g.drawImage(terrain(zone, size), 0, 0, size.w, size.h);
  fog(g, zone, size, survey);
  frame(g, size.w, size.h);
  const { left, top } = field(zone, size);
  if (left < 67 && top < 73) compass(g, 39, (top + 12) / 2, (top - 16) / 57);
  else compass(g, 39, 43);
}
