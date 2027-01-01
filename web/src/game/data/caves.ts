/**
 * The caves under Veyrmarch. Each one is its own small zone, entered from a mouth in one of the
 * outdoor lands and laid out from a seed, so every world (and the realm) has the same caves in
 * the same places. Pure data and maths: world/zones/cave.ts draws them, the tests walk them.
 *
 * A cave carries a difficulty class and a level range taken from the land it opens off (the
 * land levels in zones.ts), what ore it holds, what lives in it and what was left in it.
 * Nothing stops a player walking into a cave above them: the mouth, the map and the banner say
 * how dangerous it is. Three caves are shut until a boss falls (`flag`), and one mouth is
 * walled with ore (`vein`) until a good enough pick opens it.
 */
import type { Ore } from "./mining.ts";
import { clamp, distToPolyline, rng, smoothstep } from "../engine/noise.ts";

/** The outdoor lands a cave can open off. */
export type CaveHost = "over" | "kingdom" | "hunt" | "mire" | "waste";

export type CaveTier = "beginner" | "intermediate" | "advanced" | "expert" | "legendary";

/** How a difficulty class reads on the map, the mouth and the banner. `skulls`: 1 to 5. */
export const CAVE_TIERS: Record<CaveTier, { name: string; color: string; hex: number; skulls: number }> = {
  beginner: { name: "Beginner", color: "#8fd18a", hex: 0x8fd18a, skulls: 1 },
  intermediate: { name: "Intermediate", color: "#e6d36a", hex: 0xe6d36a, skulls: 2 },
  advanced: { name: "Advanced", color: "#f29a4a", hex: 0xf29a4a, skulls: 3 },
  expert: { name: "Expert", color: "#e5534b", hex: 0xe5534b, skulls: 4 },
  legendary: { name: "Legendary", color: "#c38cff", hex: 0xc38cff, skulls: 5 },
};

/** The look of a cave: rock, light, fog and what grows there. */
export type CaveBiome = "earth" | "root" | "mine" | "crystal" | "blight" | "ruin" | "frost" | "ember" | "heart";

export type RoomRole =
  | "mouth" | "hall" | "lake" | "falls" | "crystal" | "nest" | "shaft" | "ruin" | "mine" | "treasure" | "secret" | "heart" | "collapse";

export const ROOM_NAMES: Record<RoomRole, string[]> = {
  mouth: ["The Mouth"],
  hall: ["The Long Hall", "The Echoing Hall", "The Low Gallery", "The Dripping Hall", "The Narrows"],
  lake: ["The Black Pool", "The Still Lake", "The Drowned Hall"],
  falls: ["The Falling Water"],
  crystal: ["The Glimmer Vault", "The Crystal Throat"],
  nest: ["The Nest", "The Brood Hall"],
  shaft: ["The Shaft", "The Chimney"],
  ruin: ["The Old Steps", "The Fallen Nave"],
  mine: ["The Old Workings", "The Cart Gallery"],
  treasure: ["The Hoard", "The Last Room"],
  secret: ["A Hidden Chamber"],
  heart: ["The Heart"],
  collapse: ["The Collapse"],
};

export type CaveDef = {
  id: string;
  name: string;
  sub: string;
  host: CaveHost;
  /** the mouth in the host land's local coordinates, and the way you face walking in */
  x: number;
  z: number;
  yaw: number;
  tier: CaveTier;
  /** recommended level range */
  level: [number, number];
  biome: CaveBiome;
  size: "small" | "medium" | "large";
  seed: number;
  /** special rooms, from the mouth inward; the last is the deepest */
  rooms: RoomRole[];
  /** side rooms off the trunk */
  branches?: RoomRole[];
  /** ore seams: how many of each */
  ores: [Ore, number][];
  /** where something placed by hand stands (data/caveSketch.ts): no ore grows there */
  keep?: [number, number][];
  /** a cache set down by hand, besides the hoard and what is up the crawl; cave-local metres */
  left?: { id: string; x: number; z: number; loot: [string, number][]; text: string };
  /** what lives here: kind and how many */
  mobs: [string, number][];
  /** creatures stood by hand, by their number in the cave: where each is seen before it sees you, and met one at a time */
  posts?: Record<number, readonly [x: number, z: number]>;
  /** a hidden room up a crawl, with what was left in it */
  secret?: [string, number][];
  /** what is said over it, where the room has a story of its own */
  secretText?: string;
  /** the cache in the deepest room */
  hoard: [string, number][];
  /** a rune stone near the mouth */
  lore: string;
  /** a hard-to-spot mouth: no glow, no sign */
  hidden?: boolean;
  /** world flag that opens it (a boss), and what the mouth says until then */
  flag?: string;
  shut?: string;
  /** an ore wall (mining.ts VEINS) that has to be broken first */
  vein?: string;
  /** nothing in it fights */
  peaceful?: boolean;
};

export const CAVES = [
  // ---------------------------------------------------------------- Hearthfen and the Giant Forest (1-4)
  {
    id: "cave_fernhollow", name: "Fernhollow Burrow", sub: "Badger-dug, then widened by something else", host: "over", x: -18, z: 52, yaw: 0,
    tier: "beginner", level: [1, 3], biome: "root", size: "small", seed: 1101,
    rooms: ["hall", "treasure"], ores: [["stone", 3], ["copper", 3], ["tin", 2]], mobs: [["cave_bat", 3]],
    hoard: [["mat_copper", 3], ["cons_bandage", 2], ["coin_crown", 15]],
    lore: "\"Pip, if you are reading this, the copper is in the back. Bring the lamp. And do not tell your father.\"",
  },
  {
    id: "cave_bramble", name: "The Bramble Grotto", sub: "Roots through the roof, webs in the roots", host: "over", x: 62, z: -42, yaw: Math.PI,
    tier: "beginner", level: [2, 4], biome: "root", size: "medium", seed: 1213,
    rooms: ["hall", "nest", "crystal"], branches: ["lake"], ores: [["copper", 3], ["tin", 2], ["duskquartz", 2], ["coal", 2]], mobs: [["cave_spider", 3], ["cave_bat", 3]],
    secret: [["wpn_prospector_pick", 1], ["mat_dusk_quartz", 2], ["coin_crown", 25]],
    hoard: [["mat_dusk_quartz", 2], ["cons_draught", 1], ["coin_crown", 30]],
    lore: "\"The spiders came after the giants left. They eat the bats. The bats eat the moths. Nothing eats the spiders. Bring fire.\"",
  },
  {
    id: "cave_mosshollow", name: "Moss Hollow", sub: "Behind the fall of stones, a quiet green", host: "over", x: -70, z: 168, yaw: 0,
    tier: "beginner", level: [3, 5], biome: "crystal", size: "small", seed: 1327, hidden: true, peaceful: true, vein: "v_over_mosshollow",
    rooms: ["falls", "crystal"], ores: [["duskquartz", 3], ["amethyst", 1], ["copper", 2]], mobs: [],
    keep: [[-7.7, 24.2], [-3, 24.1], [-9.3, 23], [-9.4, 19.6], [-8.5, 18], [-1.4, 22.9], [-2.6, 18.4]],
    hoard: [["arm_delver_head", 1], ["gem_amethyst", 1], ["coin_crown", 40]],
    lore: "\"Nobody fights in the hollow. The water is too loud, and the light too kind. Sit a while.\"",
  },
  // ---------------------------------------------------------------- the Medieval Kingdom (4-9)
  {
    id: "cave_sinkhole", name: "The Kingsroad Sinkhole", sub: "The road fell in. The road went down with it.", host: "kingdom", x: -64, z: -80, yaw: Math.PI / 2,
    tier: "intermediate", level: [4, 7], biome: "earth", size: "medium", seed: 2111,
    rooms: ["collapse", "hall", "shaft"], branches: ["mine"], ores: [["coal", 3], ["iron", 3], ["silver", 2], ["tin", 2]], mobs: [["cave_bat", 4], ["bandit", 2], ["cave_spider", 2]],
    hoard: [["mat_silver", 2], ["mat_steel", 1], ["cons_draught", 1], ["coin_crown", 60]],
    lore: "\"Kingsroad, mile nine. The mile-stone is down here somewhere. So is the man under it.\"",
  },
  {
    id: "cave_smugglers", name: "The Smugglers' Cut", sub: "Old silver workings, new locks", host: "kingdom", x: -94, z: 112, yaw: 0,
    tier: "intermediate", level: [6, 9], biome: "mine", size: "large", seed: 2237, flag: "bram",
    shut: "Thorn roots as thick as a man choke the cut. They move when you touch them. Whatever grows them lives in the Giant Forest.",
    rooms: ["mine", "hall", "mine", "lake", "treasure"], branches: ["crystal", "nest"], ores: [["iron", 3], ["silver", 3], ["gold", 2], ["coal", 2], ["amethyst", 1]], mobs: [["bandit", 3], ["deserter", 2], ["cave_spider", 3], ["cave_bat", 3]],
    // the far landing is a view to walk into, not a fight: its deserter waits at the back of the pool, too far to notice you at the lift's ring wherever they stroll, and nobody wakes the next
    posts: { 2: [5.0, 105.2], 3: [-5.2, 100.6], 10: [5.6, 106.5] },
    secret: [["wpn_silkfang", 1], ["mat_gold", 2], ["coin_crown", 60]],
    hoard: [["mat_gold", 3], ["mat_silver", 3], ["cons_stew", 1], ["coin_crown", 120]],
    // by the nineteenth lamp, and shut until it is lit (world/cutLift.ts)
    left: { id: "c_cave_smugglers_share", x: 2.5, z: 3.8, loot: [["arm_delver_head", 1], ["mat_silver", 2], ["coin_crown", 60]], text: "Eighteen shares are gone from the wage box. The nineteenth is still here: silver, and a lamp-helm, its strap taken in for a much smaller head." },
    lore: "\"Tithe nothing. Tell no one. The Castellan takes his share in silver, and his share is everything.\"",
  },
  // ---------------------------------------------------------------- the King's Hunting Grounds (7-11)
  {
    id: "cave_webroot", name: "Webroot Hollow", sub: "Silk from wall to wall, and the walls are moving", host: "hunt", x: -82, z: 50, yaw: Math.PI / 2,
    tier: "intermediate", level: [7, 10], biome: "root", size: "medium", seed: 3119,
    rooms: ["hall", "nest", "nest"], branches: ["crystal"], ores: [["iron", 3], ["amethyst", 2], ["silver", 2], ["duskquartz", 2]], mobs: [["cave_spider", 7], ["cave_bat", 2]],
    hoard: [["mat_spider_silk", 6], ["mat_silver", 2], ["cons_draught", 2], ["coin_crown", 80]],
    lore: "\"The huntsmaster sent the hounds in after the queen of them. The hounds came out. Not all at once.\"",
  },
  {
    id: "cave_rootdeep", name: "Rootdeep Grotto", sub: "A lake under the oldest oak", host: "hunt", x: 78, z: -40, yaw: -Math.PI / 2,
    tier: "intermediate", level: [8, 11], biome: "crystal", size: "large", seed: 3251,
    rooms: ["hall", "lake", "falls", "crystal", "treasure"], branches: ["hall", "shaft"], ores: [["silver", 3], ["gold", 3], ["iron", 2], ["amethyst", 2], ["sapphire", 1]], mobs: [["cave_bat", 5], ["blackwolf", 2], ["cave_spider", 2]],
    secret: [["gem_sapphire", 1], ["mat_gold", 3], ["cons_greater_draught", 1], ["coin_crown", 90]],
    hoard: [["mat_gold", 2], ["gem_amethyst", 2], ["cons_draught", 2], ["coin_crown", 110]],
    lore: "\"The oak drinks from the lake and the lake drinks from the oak. Mind the roots: they remember being trod on.\"",
  },
  // ---------------------------------------------------------------- the Dark Mire (10-15)
  {
    id: "cave_blightwell", name: "The Blightwell", sub: "Where the Mire's rot comes up from", host: "mire", x: 86, z: 38, yaw: Math.PI,
    tier: "advanced", level: [10, 13], biome: "blight", size: "medium", seed: 4127,
    rooms: ["hall", "lake", "nest"], branches: ["crystal"], ores: [["blightsilver", 3], ["iron", 2], ["blackiron", 2], ["gold", 1]], mobs: [["drowned", 3], ["cave_spider", 4], ["zombie", 1]],
    hoard: [["mat_blightsilver", 2], ["cons_rot_tonic", 2], ["coin_crown", 120]],
    lore: "\"The bells were rung to warn of the water. Nobody thought to ring them for what came up with it.\"",
  },
  {
    id: "cave_sunkenchapel", name: "The Sunken Chapel", sub: "A nave the Mire swallowed whole", host: "mire", x: -14, z: 86, yaw: Math.PI / 2,
    tier: "advanced", level: [12, 15], biome: "ruin", size: "large", seed: 4243, flag: "finlay",
    shut: "The stair down is sealed with the Black Keep's iron, stamped with a captain's mark. While Finlay holds the Keep, it holds this too.",
    rooms: ["ruin", "hall", "lake", "ruin", "treasure"], branches: ["nest", "crystal"], ores: [["blightsilver", 3], ["blackiron", 3], ["gold", 2], ["sapphire", 2]], mobs: [["drowned", 4], ["skeleton", 3], ["crypt_dead", 2], ["cave_bat", 3]],
    secret: [["wpn_chaplain_censer", 1], ["cons_greater_draught", 2], ["coin_crown", 150]],
    hoard: [["mat_blightsilver", 3], ["gem_sapphire", 1], ["cons_rot_tonic", 2], ["coin_crown", 180]],
    lore: "\"Here lies the chaplain of Drear, who rang the last bell and then went down with it. He is still ringing.\"",
  },
  // ---------------------------------------------------------------- the Undead Wasteland (14-20)
  {
    id: "cave_rimefall", name: "Rimefall Grotto", sub: "Cold that came up from below the ash", host: "waste", x: -96, z: 20, yaw: Math.PI / 2,
    tier: "expert", level: [14, 17], biome: "frost", size: "large", seed: 5113,
    rooms: ["hall", "crystal", "lake", "shaft", "treasure"], branches: ["crystal", "hall"], ores: [["rimeglass", 4], ["sapphire", 2], ["blackiron", 2], ["silver", 2]], mobs: [["ghost", 3], ["skeleton", 3], ["cave_bat", 3], ["undead_knight", 1]],
    // the pool's skeleton on the far bank instead of in the water, another holding the shaft, and the ghost, which gives ground, in the dead end by the hoard
    posts: { 2: [-5.5, 120.8], 3: [-1.7, 90.5], 4: [-6.5, 101.5] },
    secret: [["wpn_rimefang", 1], ["mat_rimeglass", 3], ["coin_crown", 200]],
    secretText: "The lid lifts, and the light turns for home. You sketch the place, then follow it.",
    hoard: [["mat_rimeglass", 3], ["gem_sapphire", 1], ["cons_greater_draught", 2], ["coin_crown", 220]],
    lore: "\"It is not winter. Winter ends. This is the cold the Grave King kept for himself, and he has stopped needing it.\"",
  },
  {
    id: "cave_emberdeep", name: "Emberdeep", sub: "Fire under the dead land, still burning", host: "waste", x: 96, z: -40, yaw: -Math.PI / 2,
    tier: "expert", level: [16, 19], biome: "ember", size: "large", seed: 5237,
    rooms: ["hall", "shaft", "nest", "lake", "treasure"], branches: ["crystal", "collapse"], ores: [["emberite", 4], ["ruby", 2], ["blackiron", 3], ["gold", 2]], mobs: [["zombie", 3], ["skeleton", 4], ["undead_knight", 2], ["cave_spider", 3]],
    secret: [["arm_emberwarden_chest", 1], ["mat_emberite", 3], ["coin_crown", 240]],
    hoard: [["mat_emberite", 3], ["gem_ruby", 1], ["cons_last_rites", 1], ["coin_crown", 260]],
    lore: "\"The smiths of the old Citadel worked down here, where the stone runs hot. They left when the stone began to answer back.\"",
  },
  {
    id: "cave_heart", name: "The Heart of Veyr", sub: "What the Grave King was sitting on", host: "waste", x: 40, z: 112, yaw: 0,
    tier: "legendary", level: [18, 22], biome: "heart", size: "large", seed: 5351, flag: "grave_king",
    shut: "A seam of light runs under the bone. It beats, slow, like something asleep. The Grave King's will still lies on it like a stone.",
    rooms: ["hall", "crystal", "ruin", "shaft", "heart"], branches: ["crystal", "lake"], ores: [["veyrheart", 2], ["emberite", 2], ["rimeglass", 2], ["ruby", 1], ["sapphire", 1]], mobs: [["ghost", 3], ["undead_knight", 3], ["necromancer", 1], ["cave_spider", 3]],
    secret: [["wpn_heartseeker", 1], ["mat_veyrheart", 1], ["coin_crown", 400]],
    hoard: [["mat_veyrheart", 1], ["mat_emberite", 2], ["cons_last_rites", 2], ["coin_crown", 450]],
    lore: "\"Veyr is not the name of the land. It was the name of what the land grew around.\"",
  },
] as const satisfies readonly CaveDef[];

export type CaveId = (typeof CAVES)[number]["id"];
export const CAVE_IDS = CAVES.map((c) => c.id) as CaveId[];
/** Whether zone-local (x, z) lies on a cave's mouth or the open ground before it, `pad` metres kept free around. Trees and rocks stay out. */
export function onCaveMouth(host: string, x: number, z: number, pad = 0): boolean {
  for (const c of CAVES as readonly CaveDef[]) {
    if (c.host !== host) continue;
    const dx = x - c.x, dz = z - c.z;
    // metres into the hill (the mouth faces the other way); the boulders reach 5 m in, the approach 11 m out
    const into = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw);
    const past = into - Math.max(-11, Math.min(3, into));
    const side = dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw);
    if (Math.hypot(past, side) < 4.5 + pad) return true;
  }
  return false;
}
export const CAVE_BY_ID = Object.fromEntries(CAVES.map((c) => [c.id, c as CaveDef])) as Record<CaveId, CaveDef>;
export const isCave = (zone: string): zone is CaveId => zone in CAVE_BY_ID;

/** vm_content() of a realm that carries the caves and Burger Land: below it their roads stay shut in a shared world */
export const CAVES_CONTENT = 3;

/** Each cave's zone origin: well past the Lanternvein Mine, a kilometre apart. */
export const CAVE_OX0 = 20000;
export const caveOx = (i: number) => CAVE_OX0 + i * 1000;
/** Which cave a world x falls in (x past the Lanternvein Mine's band), or null. */
export function caveAt(x: number): CaveId | null {
  if (x < CAVE_OX0 - 500) return null;
  const i = clamp(Math.round((x - CAVE_OX0) / 1000), 0, CAVE_IDS.length - 1);
  return CAVE_IDS[i];
}

/** "Lv 4-7" */
export const levelText = (c: Pick<CaveDef, "level">) => `Lv ${c.level[0]}–${c.level[1]}`;

/** How a cave reads to a player of this level: one short warning, or null when it suits them. */
export function caveWarning(c: CaveDef, level: number): string | null {
  if (level < c.level[0] - 3) return "Far beyond you. Whatever lives here will kill you.";
  if (level < c.level[0]) return "Above your level. Go carefully.";
  if (level > c.level[1] + 4) return "Beneath you now. Little here will trouble you.";
  return null;
}

// ------------------------------------------------------------------ layout

export type Room = { i: number; x: number; z: number; r: number; cap: number; role: RoomRole; name: string; depth: number; branch: boolean };
export type Tunnel = { pts: [number, number][]; w: number; crawl: boolean };

export type CaveLayout = {
  rooms: Room[];
  tunnels: Tunnel[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** walkable, in the cave's local coordinates */
  inside: (x: number, z: number) => boolean;
  floor: (x: number, z: number) => number;
  headroom: (x: number, z: number) => number;
  /** 0..1 how deep you stand in water */
  water: (x: number, z: number) => number;
  /** a squeeze: nothing is stood in these */
  tight: (x: number, z: number) => boolean;
  /** the room a point is in or nearest to */
  roomAt: (x: number, z: number) => Room;
  /** water level of each lake room, by room index */
  lakeLevel: Map<number, number>;
};

const SIZES = { small: { trunk: 3, branch: 0, step: 12 }, medium: { trunk: 4, branch: 1, step: 13 }, large: { trunk: 6, branch: 2, step: 14 } } as const;
const BIG_ROLES: ReadonlySet<RoomRole> = new Set(["lake", "nest", "shaft", "ruin", "heart", "treasure"]);
const GRID = 0.25;

function wobble(seed: number) {
  const r = rng(seed);
  const a = r() * 6.28, b = r() * 6.28, c = r() * 6.28;
  return (t: number) => 1 + 0.1 * Math.sin(3 * t + a) + 0.07 * Math.sin(5 * t + b) + 0.04 * Math.sin(8 * t + c);
}

const layouts = new Map<string, CaveLayout>();

/** Where the daylight hangs in every cave's way out (cave-local z). Nothing is built beyond it, so the camera stops short of it. */
export const CAVE_DAYLIGHT_Z = -1.2;

/** The cave's rooms and tunnels, from its seed. Cached: everything asks for the same one. */
export function caveLayout(def: CaveDef): CaveLayout {
  const hit = layouts.get(def.id);
  if (hit) return hit;
  const r = rng(def.seed);
  const S = SIZES[def.size];
  const rooms: Room[] = [];
  const tunnels: Tunnel[] = [];
  const names = new Map<RoomRole, number>();
  const nameOf = (role: RoomRole) => {
    const list = ROOM_NAMES[role], k = names.get(role) ?? 0;
    names.set(role, k + 1);
    return list[k % list.length];
  };
  const add = (x: number, z: number, rad: number, role: RoomRole, depth: number, branch: boolean) => {
    const cap = role === "shaft" ? 9.6 : role === "heart" ? 9.4 : role === "secret" ? 3.6 : role === "mouth" ? 5.4 : BIG_ROLES.has(role) ? 7.6 + r() * 1.4 : 5.8 + r() * 1.4;
    const room: Room = { i: rooms.length, x, z, r: rad, cap, role, name: nameOf(role), depth, branch };
    rooms.push(room);
    return room;
  };
  const clear = (x: number, z: number, rad: number) => rooms.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + rad + 3.5);
  const link = (a: Room, b: Room, w: number, crawl = false) => {
    const mx = (a.x + b.x) / 2 + (r() - 0.5) * 3, mz = (a.z + b.z) / 2 + (r() - 0.5) * 3;
    tunnels.push({ pts: [[a.x, a.z], [mx, mz], [b.x, b.z]], w, crawl });
  };

  // the mouth, and a short adit out to the daylight
  const mouth = add(0, 6, 4.4, "mouth", 0, false);
  tunnels.push({ pts: [[0, -1.5], [0, 6]], w: 1.9, crawl: false });
  // the trunk: a wandering line of rooms going deeper
  const roles = [...def.rooms];
  while (roles.length < S.trunk) roles.unshift("hall");
  let heading = 0, prev = mouth;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    let placed: Room | null = null;
    for (let tries = 0; tries < 40 && !placed; tries++) {
      const h = clamp(heading + (r() - 0.5) * (1.1 + tries * 0.04), -1.15, 1.15);
      const rad = BIG_ROLES.has(role) ? 5.6 + r() * 1.8 : 4.2 + r() * 1.6;
      const step = S.step + rad * 0.6 + r() * 4;
      const x = prev.x + Math.sin(h) * step, z = prev.z + Math.cos(h) * step;
      if (z < prev.z + 4 || !clear(x, z, rad)) continue;
      heading = h;
      placed = add(x, z, rad, role, i + 1, false);
    }
    if (!placed) throw new Error(`cave ${def.id}: no room for ${role}`);
    link(prev, placed, 1.5 + r() * 0.6);
    prev = placed;
  }
  // side rooms
  const trunk = rooms.slice(1);
  (def.branches ?? []).forEach((role, k) => {
    const from = trunk[Math.min(trunk.length - 1, 1 + ((k * 2) % Math.max(1, trunk.length - 1)))];
    for (let tries = 0; tries < 60; tries++) {
      const side = (k + tries) % 2 ? 1 : -1;
      const a = side * (1.25 + r() * 0.6) + (r() - 0.5) * 0.4;
      const rad = BIG_ROLES.has(role) ? 5 + r() * 1.4 : 4 + r() * 1.2;
      const d = from.r + rad + 7 + r() * 5;
      const x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d;
      if (z < 6 || !clear(x, z, rad)) continue;
      const b = add(x, z, rad, role, from.depth + 1, true);
      link(from, b, 1.4 + r() * 0.4);
      break;
    }
  });
  // the hidden room: a crawl off a trunk room, behind a fall of rock
  if ("secret" in def && def.secret) {
    const from = trunk[Math.max(0, trunk.length - 2)];
    for (let tries = 0; tries < 80; tries++) {
      const a = (tries % 2 ? 1 : -1) * (1.4 + r() * 0.9);
      const d = from.r + 9 + r() * 4;
      const x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d;
      if (z < 6 || !clear(x, z, 2.8)) continue;
      const s = add(x, z, 2.8, "secret", from.depth + 1, true);
      tunnels.push({ pts: [[from.x + Math.sin(a) * (from.r - 1), from.z + Math.cos(a) * (from.r - 1)], [x - Math.sin(a) * 2, z - Math.cos(a) * 2]], w: 0.85, crawl: true });
      void s;
      break;
    }
  }

  // bounds round everything, with room for the shell's apron
  let minX = -6, maxX = 6, minZ = -2, maxZ = 10;
  for (const o of rooms) {
    minX = Math.min(minX, o.x - o.r - 4); maxX = Math.max(maxX, o.x + o.r + 4);
    minZ = Math.min(minZ, o.z - o.r - 4); maxZ = Math.max(maxZ, o.z + o.r + 4);
  }
  for (const t of tunnels) for (const [x, z] of t.pts) {
    minX = Math.min(minX, x - 4); maxX = Math.max(maxX, x + 4); maxZ = Math.max(maxZ, z + 4);
  }
  const bounds = { minX: Math.floor(minX), maxX: Math.ceil(maxX), minZ: Math.max(-2, Math.floor(minZ)), maxZ: Math.ceil(maxZ) };

  // the walkable mask, sampled once on a fine grid
  const shapes = rooms.map((o) => wobble(def.seed * 31 + o.i));
  const exact = (x: number, z: number) => {
    for (let k = 0; k < rooms.length; k++) {
      const o = rooms[k], dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
      if (d < o.r * shapes[k](Math.atan2(dz, dx))) return true;
    }
    for (const t of tunnels) if (distToPolyline(x, z, t.pts) < t.w) return true;
    return false;
  };
  const nx = Math.ceil((bounds.maxX - bounds.minX) / GRID) + 1, nz = Math.ceil((bounds.maxZ - bounds.minZ) / GRID) + 1;
  const mask = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) mask[j * nx + i] = exact(bounds.minX + i * GRID, bounds.minZ + j * GRID) ? 1 : 0;
  const inside = (x: number, z: number) => {
    const i = Math.round((x - bounds.minX) / GRID), j = Math.round((z - bounds.minZ) / GRID);
    return i >= 0 && j >= 0 && i < nx && j < nz && mask[j * nx + i] === 1;
  };
  const crawls = tunnels.filter((t) => t.crawl);
  const tight = (x: number, z: number) => crawls.some((t) => distToPolyline(x, z, t.pts) < 2.2);

  const roomAt = (x: number, z: number) => {
    let best = rooms[0], bd = Infinity;
    for (const o of rooms) {
      const d = Math.hypot(x - o.x, z - o.z) - o.r;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  // the floor falls away the deeper you go; lakes sit in basins
  const slope = (z: number) => -Math.max(0, z - 4) * 0.055;
  const lakes = rooms.filter((o) => o.role === "lake" || o.role === "falls");
  const lakeLevel = new Map(lakes.map((o) => [o.i, slope(o.z) - 0.16]));
  const floor = (x: number, z: number) => {
    let y = slope(z);
    for (const o of lakes) {
      const d = Math.hypot(x - o.x, z - o.z);
      if (d > o.r + 1.2) continue;
      const basin = slope(o.z) - 0.55 * (1 - smoothstep(o.r * 0.3, o.r * 0.85, d));
      y = basin + (slope(z) - basin) * smoothstep(o.r * 0.6, o.r + 1.2, d);
    }
    return y;
  };
  const water = (x: number, z: number) => {
    for (const o of lakes) if (Math.hypot(x - o.x, z - o.z) < o.r + 0.5) return clamp((lakeLevel.get(o.i)! - floor(x, z)) / 0.3, 0, 1);
    return 0;
  };
  const headroom = (x: number, z: number) => {
    if (tight(x, z) && crawls.some((t) => distToPolyline(x, z, t.pts) < 1.2)) return 3.2;
    let h = 4.6;
    for (const o of rooms) {
      const k = 1 - smoothstep(o.r * 0.45, o.r + 1.5, Math.hypot(x - o.x, z - o.z));
      if (k > 0) h = Math.max(h, 4.6 + (o.cap - 4.6) * k);
    }
    return h;
  };
  const out: CaveLayout = { rooms, tunnels, bounds, inside, floor, headroom, water, tight, roomAt, lakeLevel };
  layouts.set(def.id, out);
  return out;
}

/** A point on a room's wall, a little way in from the rock, at an angle; null if the wall is not there. */
export function onRoomWall(L: CaveLayout, room: Room, angle: number, back = 0.9): [number, number] | null {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let s = 0;
  while (s < room.r * 1.6 && L.inside(room.x + dx * (s + 0.2), room.z + dz * (s + 0.2))) s += 0.2;
  if (s < 1.5) return null;
  s -= back;
  return [room.x + dx * s, room.z + dz * s];
}

// ------------------------------------------------------------------ what each cave holds

export type CaveSeam = { cave: CaveId; ore: Ore; x: number; z: number; i: number };
export type CaveSpawn = { key: string; kind: string; cave: CaveId; x: number; z: number };
export type CaveFind = { id: string; cave: CaveId; x: number; z: number; kind: "cache" | "stone"; loot?: [string, number][]; text: string };

/** Ore tiers, repeated here so the layout needs nothing at runtime from mining.ts (which imports this file). */
const TIER: Record<Ore, number> = {
  stone: 2, copper: 2, tin: 2, coal: 3, amethyst: 3, duskquartz: 3, iron: 4, silver: 4, gold: 4,
  blightsilver: 5, rimeglass: 5, blackiron: 6, sapphire: 6, ruby: 6, emberite: 6, veyrheart: 6, graveiron: 7,
};
export const oreTierForLayout = TIER;

/** How far a deposit's rock stands out from its middle, and half a walker's width (Game.ts moves a body of 0.42). */
export const ORE_ROCK = 1.35, WALKER = 0.42;

/** Every way through a cave: down the middle of each tunnel, from room to room, and across the room to where a crawl begins. */
export function caveWays(def: CaveDef): [number, number][][] {
  const L = caveLayout(def);
  return L.tunnels.map((t) => {
    if (!t.crawl) return t.pts;
    const from = L.roomAt(...t.pts[0]);
    return [[from.x, from.z], ...t.pts];
  });
}

/** Seams on the room walls, never in the way through: common ore near the mouth, the rare ore in the deepest rooms. */
export function caveSeams(def: CaveDef): CaveSeam[] {
  const L = caveLayout(def), ways = caveWays(def), finds = caveFinds(def), lairs = caveSpawns({ ...def, posts: undefined }); // a post moved by hand never moves the ore
  const inTheWay = (x: number, z: number) => ways.some((w) => distToPolyline(x, z, w) < ORE_ROCK + WALKER + 0.25)
    || finds.some((f) => Math.hypot(f.x - x, f.z - z) < ORE_ROCK + 1.4)
    || !!def.keep?.some(([kx, kz]) => Math.hypot(kx - x, kz - z) < ORE_ROCK + 1)
    || lairs.some((m) => Math.hypot(m.x - x, m.z - z) < ORE_ROCK + 0.9);
  const r = rng(def.seed + 7);
  const rooms = L.rooms.filter((o) => o.role !== "mouth" && o.role !== "secret").sort((a, b) => a.depth - b.depth || a.i - b.i);
  const ores = [...def.ores].sort((a, b) => TIER[a[0]] - TIER[b[0]]);
  const out: CaveSeam[] = [];
  const taken: [number, number][] = [];
  ores.forEach(([ore, n], k) => {
    const t = ores.length > 1 ? k / (ores.length - 1) : 0.5;
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 200; tries++) {
        const pick = clamp(Math.round(t * (rooms.length - 1) + (r() - 0.5) * (1.6 + tries * 0.02)), 0, rooms.length - 1);
        const room = rooms[pick];
        const at = onRoomWall(L, room, r() * Math.PI * 2, 0.3); // set well into the wall, so there is no gap behind it to be caught in
        if (!at || L.water(at[0], at[1]) > 0 || L.tight(at[0], at[1]) || inTheWay(at[0], at[1]) || taken.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < 2 * (ORE_ROCK + WALKER) + 0.4)) continue; // room to walk between any two
        taken.push(at);
        out.push({ cave: def.id as CaveId, ore, x: Math.round(at[0] * 10) / 10, z: Math.round(at[1] * 10) / 10, i });
        break;
      }
    }
  });
  return out;
}

/** Who lives where. Keys are stable: `cv_<cave>_<n>`. Peaceful caves have none. */
export function caveSpawns(def: CaveDef): CaveSpawn[] {
  const L = caveLayout(def);
  const r = rng(def.seed + 13);
  const rooms = L.rooms.filter((o) => o.role !== "mouth" && o.role !== "secret");
  const nests = rooms.filter((o) => o.role === "nest");
  const out: CaveSpawn[] = [];
  let n = 0;
  for (const [kind, count] of def.mobs) {
    for (let k = 0; k < count; k++) {
      // spiders keep to their nests when there is one
      const pool = (kind === "cave_spider" && nests.length) ? nests : rooms;
      const room = pool[(k + n) % pool.length];
      let x = room.x, z = room.z;
      for (let tries = 0; tries < 20; tries++) {
        const a = r() * 6.28, d = r() * room.r * 0.55;
        const tx = room.x + Math.cos(a) * d, tz = room.z + Math.sin(a) * d;
        if (L.inside(tx, tz) && !L.water(tx, tz)) { x = tx; z = tz; break; }
      }
      [x, z] = def.posts?.[n] ?? [x, z];
      out.push({ key: `cv_${def.id.slice(5)}_${n}`, kind, cave: def.id as CaveId, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
      n++;
    }
  }
  return out;
}

/** The rune stone at the mouth, the hoard in the deepest room, and what lies up the crawl. */
export function caveFinds(def: CaveDef): CaveFind[] {
  const L = caveLayout(def);
  const out: CaveFind[] = [];
  const mouth = L.rooms[0];
  out.push({ id: `s_${def.id}`, cave: def.id as CaveId, x: mouth.x + 2.4, z: mouth.z + 1.2, kind: "stone", text: def.lore });
  const trunk = L.rooms.filter((o) => !o.branch && o.role !== "mouth");
  const deep = trunk[trunk.length - 1];
  out.push({ id: `c_${def.id}`, cave: def.id as CaveId, x: deep.x, z: deep.z + deep.r * 0.4, kind: "cache", loot: [...def.hoard], text: `A hoard in ${deep.name.replace(/^The /, "the ")} of ${def.name}. Whoever stacked it meant to come back.` });
  const secret = L.rooms.find((o) => o.role === "secret");
  if (secret && def.secret) out.push({ id: `c_${def.id}_secret`, cave: def.id as CaveId, x: secret.x, z: secret.z, kind: "cache", loot: [...def.secret], text: def.secretText ?? `Up a crawl nobody was meant to find: a cache in ${def.name}.` });
  if (def.left) out.push({ ...def.left, cave: def.id as CaveId, kind: "cache", loot: [...def.left.loot] });
  return out;
}
