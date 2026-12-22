export const BLOCK_WIDTH = 2;
export const BLOCK_DEPTH = 0.5;
export const MAX_LAYERS = 8;
export const CHUNK_WIDTH = 4;
export const MAX_EDITS = 128;
export const STEP_UP = 0.58;

export type Block = [column: number, row: number, layer: number];
export type Vec = [number, number, number];
export type Volume = { min: Vec; max: Vec };
export type ProtectedVolumeCheck = (volume: Volume) => boolean;
/** `host` is the standing block the face belongs to: its rock is what the wall shows. */
type Face = { block: Block; host: Block; corners: [Vec, Vec, Vec, Vec]; top: boolean };
type Patch = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The one place that can be dug: the Old Cut, west of Hearthfen. Kept here, free of the world's data, so building rules can ask too. */
export const STARTER_PATCH: Patch = { minX: -76, maxX: -60, minZ: 12, maxZ: 28 };
export const inStarterPatch = (x: number, z: number, pad = 0) =>
  x > STARTER_PATCH.minX - pad && x < STARTER_PATCH.maxX + pad && z > STARTER_PATCH.minZ - pad && z < STARTER_PATCH.maxZ + pad;
/** True when something built at one of these points stands on the block's column (a piece covers up to a metre each way). */
export const builtOver = ([i, j]: Block, points: readonly { x: number; z: number }[]) => points.some((p) =>
  Math.abs(p.x - (i + 0.5) * BLOCK_WIDTH) < BLOCK_WIDTH - 0.1 && Math.abs(p.z - (j + 0.5) * BLOCK_WIDTH) < BLOCK_WIDTH - 0.1);
export const BUILT_OVER = "Something is built on this ground.";

export const intersects = (a: Volume, b: Volume) =>
  a.min.every((value, i) => value <= b.max[i] && b.min[i] <= a.max[i]);

const key = (b: Block) => b.join(",");
const chunkKey = ([i, j]: Block) => `${Math.floor(i / CHUNK_WIDTH)},${Math.floor(j / CHUNK_WIDTH)}`;
const offsets: Block[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export class Excavation {
  private readonly chunks = new Map<string, Map<string, Block>>();
  private size = 0;
  readonly height: (x: number, z: number) => number;
  readonly patch: Patch;
  readonly protectedVolume: ProtectedVolumeCheck;

  constructor(
    height: (x: number, z: number) => number,
    patch: Patch,
    protectedVolume: ProtectedVolumeCheck,
  ) {
    this.height = height;
    this.patch = patch;
    this.protectedVolume = protectedVolume;
  }

  removed(b: Block) {
    return this.chunks.get(chunkKey(b))?.has(key(b)) ?? false;
  }

  private allowed([i, j, k]: Block) {
    return [i, j, k].every(Number.isSafeInteger) && k >= 0 && k < MAX_LAYERS &&
      i * BLOCK_WIDTH >= this.patch.minX && (i + 1) * BLOCK_WIDTH <= this.patch.maxX &&
      j * BLOCK_WIDTH >= this.patch.minZ && (j + 1) * BLOCK_WIDTH <= this.patch.maxZ;
  }

  volume([i, j, k]: Block): Volume {
    const x = i * BLOCK_WIDTH, z = j * BLOCK_WIDTH;
    const heights = [this.height(x, z), this.height(x + BLOCK_WIDTH, z),
      this.height(x, z + BLOCK_WIDTH), this.height(x + BLOCK_WIDTH, z + BLOCK_WIDTH)];
    return { min: [x, Math.min(...heights) - (k + 1) * BLOCK_DEPTH, z],
      max: [x + BLOCK_WIDTH, Math.max(...heights) - k * BLOCK_DEPTH, z + BLOCK_WIDTH] };
  }

  issue(b: Block) {
    if (!this.allowed(b)) return "The starter cut ends here.";
    if (this.protectedVolume(this.volume(b))) return "This ground is protected.";
    if (this.removed(b)) return "That block is already excavated.";
    if (this.size >= MAX_EDITS) return "This starter cut has reached its excavation limit.";
    return null;
  }

  cut(b: Block) {
    if (this.issue(b)) return false;
    const id = chunkKey(b);
    const chunk = this.chunks.get(id) ?? new Map<string, Block>();
    chunk.set(key(b), [...b]);
    this.chunks.set(id, chunk);
    this.size++;
    return true;
  }

  snapshot(): Block[] {
    return Array.from(this.chunks.values()).flatMap((chunk) => Array.from(chunk.values(), (b): Block => [...b]));
  }

  restore(value: unknown) {
    this.chunks.clear();
    this.size = 0;
    if (!Array.isArray(value)) return;
    for (const b of value.slice(0, MAX_EDITS)) {
      if (Array.isArray(b) && b.length === 3 && b.every(Number.isSafeInteger)) this.cut(b as Block);
    }
  }

  private layer([x, y, z]: Vec): Block {
    return [Math.floor(x / BLOCK_WIDTH), Math.floor(z / BLOCK_WIDTH), Math.floor((this.height(x, z) - y) / BLOCK_DEPTH)];
  }

  target(origin: Vec, direction: Vec, reach: number): Block | null {
    const [x, y, z] = origin, [dx, dy, dz] = direction;
    for (let t = 0.08; t <= reach; t += 0.04) {
      const b = this.layer([x + t * dx, y + t * dy, z + t * dz]);
      if (b[2] >= 0 && !this.removed(b)) return this.allowed(b) ? b : null;
    }
    return null;
  }

  topRemoved(i: number, j: number) {
    return this.removed([i, j, 0]);
  }

  belowSurface(x: number, y: number, z: number) {
    return this.near(x, z) && y < this.height(x, z) - 0.1;
  }

  near(x: number, z: number) {
    if (!this.size) return false;
    const w = BLOCK_WIDTH * CHUNK_WIDTH;
    for (let i = Math.floor((x - 1) / w); i <= Math.floor((x + 1) / w); i++)
      for (let j = Math.floor((z - 1) / w); j <= Math.floor((z + 1) / w); j++)
        if (this.chunks.has(`${i},${j}`)) return true;
    return false;
  }

  floor(x: number, y: number, z: number) {
    const surface = this.height(x, z);
    const i = Math.floor(x / BLOCK_WIDTH), j = Math.floor(z / BLOCK_WIDTH);
    for (let k = Math.max(0, Math.ceil((surface - y - STEP_UP) / BLOCK_DEPTH)); k < MAX_LAYERS; k++)
      if (!this.removed([i, j, k])) return surface - k * BLOCK_DEPTH;
    return surface - MAX_LAYERS * BLOCK_DEPTH;
  }

  fits(x: number, feet: number, z: number, height: number) {
    const surface = this.height(x, z);
    const i = Math.floor(x / BLOCK_WIDTH), j = Math.floor(z / BLOCK_WIDTH);
    const bottom = Math.floor((surface - feet - 0.015) / BLOCK_DEPTH);
    const top = Math.max(0, Math.floor((surface - feet - height) / BLOCK_DEPTH));
    for (let k = top; k <= bottom; k++) if (!this.removed([i, j, k])) return false;
    return true;
  }

  walk(x: number, z: number, nx: number, nz: number, y: number, clearance: number) {
    if (!this.near(x, z) && !this.near(nx, nz)) return { x: nx, z: nz };
    if (!this.canWalk(nx, nz, y, clearance)) {
      if (this.canWalk(nx, z, y, clearance)) nz = z;
      else if (this.canWalk(x, nz, y, clearance)) nx = x;
      else return { x, z };
    }
    return { x: nx, z: nz };
  }

  private canWalk(x: number, z: number, y: number, clearance: number) {
    const floor = this.floor(x, y, z);
    if (floor > y + STEP_UP) return false;
    for (const [dx, dz] of PLAYER_EDGE)
      if (!this.fits(x + dx, Math.max(floor, y) + STEP_UP, z + dz, clearance - STEP_UP)) return false;
    return this.fits(x, floor, z, clearance);
  }

  faces(visitor: (face: Face) => void) {
    for (const chunk of this.chunks.values()) for (const b of chunk.values()) {
      const [i, j, k] = b;
      const x = i * BLOCK_WIDTH, z = j * BLOCK_WIDTH, w = BLOCK_WIDTH;
      const p = (u: number, v: number, l: number): Vec => [x + u, this.height(x + u, z + v) - l * BLOCK_DEPTH, z + v];
      const a = p(0, 0, k), d = p(0, w, k), e = p(w, w, k), c = p(w, 0, k);
      const A = p(0, 0, k + 1), D = p(0, w, k + 1), E = p(w, w, k + 1), C = p(w, 0, k + 1);
      const faces: Face["corners"][] = [[e, c, E, C], [a, d, A, D], [d, e, D, E], [c, a, C, A], [A, D, C, E], [c, e, a, d]];
      offsets.forEach(([dx, dz, dy], f) => {
        const host: Block = [i + dx, j + dz, k + dy];
        if (host[2] >= 0 && !this.removed(host)) visitor({ block: b, host, corners: faces[f], top: f === 4 });
      });
    }
  }
}

const PLAYER_EDGE = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]];
