import { BLOCK_WIDTH, MAX_EDITS, type Block, type Excavation } from "../world/excavation.ts";

export type Work = "Backfill" | "Flatten" | "Terrace";
export type Fill = "Soil" | "Stone";
export type Earth = { revision: number; soil: number; stoneCells: string[] };
export type Change = { removed: Block[]; earth: Earth; stoneDelta: number };
export const turns = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export function footprint(x: number, z: number, yaw: number, work: Work, turn: number) {
  const i = Math.floor((x + BLOCK_WIDTH * Math.sin(yaw)) / BLOCK_WIDTH);
  const j = Math.floor((z + BLOCK_WIDTH * Math.cos(yaw)) / BLOCK_WIDTH);
  const [dx, dz] = turns[turn];
  return work === "Backfill" ? [[i, j]] : [[i, j], [i + dx, j + dz]];
}

export type Site = {
  field: Excavation; earth: Earth; stones: number; room: number; pick: boolean;
  check: (b: Block, cutting: boolean) => string | null;
};
export type Intent = { cut: Block } | { cells: number[][]; work: Work; fill: Fill };

// Plan against a private copy. W02 layer zero is the surface. A terrace
// keeps the first column and grades the neighbour down one further step.
export function planEarth(site: Site, action: Intent): Change | string {
  const { field, earth } = site;
  const blocks = new Map(field.snapshot().map(b => [b.join(), b]));
  const stone = new Set(earth.stoneCells);
  let soil = earth.soil, stoneDelta = 0;
  function cut(b: Block) {
    const issue = field.issue(b) ?? site.check(b, true);
    if (issue) return issue;
    if (!site.pick) return "Equip a Stone Pick or better.";
    if (blocks.size >= MAX_EDITS) return "Excavation limit reached.";
    blocks.set(b.join(), b);
    if (stone.delete(b.join())) stoneDelta++;
    else soil++;
    return null;
  }
  if ("cut" in action) {
    const issue = cut(action.cut);
    if (issue) return issue;
  } else {
    const { cells, work, fill } = action;
    const depths: number[] = [];
    for (const [x, z] of cells) {
      const b: Block = [x, z, 0];
      const issue = site.check(b, false) ?? (field.topRemoved(x, z) ? null : field.issue(b));
      if (issue) return issue;
      const layers = [...blocks.values()].filter(([i, j]) => i === x && j === z);
      if (layers.some(([, , k]) => k >= layers.length)) return "A tunnel runs below this surface.";
      depths.push(layers.length);
    }
    const depth = depths[0];
    if (work === "Backfill" && !depth) return "Aim at an excavated cell.";
    for (const [index, [x, z]] of cells.entries()) {
      const target = work === "Backfill" ? depth - 1 : depth + (work === "Terrace" ? index : 0);
      for (let k = depths[index]; k < target; k++) {
        const issue = cut([x, z, k]);
        if (issue) return issue;
      }
      for (let k = depths[index] - 1; k >= target; k--) {
        const b: Block = [x, z, k];
        const issue = site.check(b, false);
        if (issue) return issue;
        if (!blocks.delete(b.join())) return "Missing excavation.";
        if (fill === "Stone") { stone.add(b.join()); stoneDelta--; }
        else soil--;
      }
    }
  }
  if (soil < 0 || stoneDelta < -site.stones) return "Not enough fill material.";
  if (stoneDelta > site.room) return "Make space for recovered stone.";
  if (soil === earth.soil && !stoneDelta) return "Already at that grade.";
  return { removed: [...blocks.values()], stoneDelta,
    earth: { revision: earth.revision + 1, soil, stoneCells: [...stone] } };
}
