// The map: what a player may be shown of the land they stand in. Pure, so that what is and is not
// revealed can be tested without the game. Positions are zone-local metres; nothing here moves anything.
import { PORTALS, SHRINES, ZONES, ZONE_IDS, toLocal, zoneAt, type ZoneId } from "./zones.ts";
import { decodeSurvey, exploredPercent, pointRevealed } from "./discovery.ts";
import { sketchesSeen, type CaveSketch } from "./caveSketch.ts";
import { CAVES, CAVE_TIERS, isCave, levelText, type CaveTier } from "./caves.ts";
import { BURGER_GATE, WAYFARERS_REST } from "../world/burgerPlaces.ts";

export type ChartMark = { k: "shrine" | "way" | "goal" | "ally" | "npc" | "shop" | "place" | "cave"; x: number; z: number; label: string; tier?: CaveTier };
/** A cave in the journal: one the player has seen the mouth of or been inside. */
export type CaveNote = { id: string; name: string; land: string; tier: CaveTier; level: string; skulls: number; entered: boolean; here: boolean; sketches: CaveSketch[] };
export type Chart = {
  zone: ZoneId;
  name: string;
  survey: string;
  explored: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** the player, zone-local, with the way they face (radians, 0 = north) */
  me: { x: number; z: number; yaw: number };
  marks: ChartMark[];
  /** the objective when it lies in another land */
  goalElsewhere: string | null;
  /** companions in other lands */
  alliesElsewhere: { name: string; land: string }[];
  /** the nine lands in the order of the road; an unvisited land keeps its name hidden */
  lands: { id: ZoneId; name: string; level: number; here: boolean; visited: boolean }[];
  /** the cave journal: every cave whose mouth has been surveyed or that has been entered, nothing else */
  caves: CaveNote[];
};

export type ChartInput = {
  zone: ZoneId;
  /** world position and facing */
  me: { x: number; z: number; yaw: number };
  /** shrine ids the player has found */
  shrines: ReadonlySet<string>;
  /** zone ids the player has set foot in */
  visited: readonly string[];
  survey?: string;
  /** every land's survey, so the cave journal can list mouths seen in other lands */
  surveys?: Partial<Record<string, string>>;
  /** finds already taken (data/explore.ts), which some journal pages wait for */
  finds?: readonly string[];
  /** NPCs and shop counters in world coordinates. */
  places?: readonly { k: "npc" | "shop"; x: number; z: number; label: string }[];
  /** the tracked objective, world position; `land` when that position is only the way toward another land */
  objective: { x: number; z: number; text: string; land?: ZoneId } | null;
  /** companions, world positions */
  allies: { name: string; zone: string; x: number; z: number }[];
};

export function chartOf(i: ChartInput): Chart {
  const def = ZONES[i.zone];
  const survey = decodeSurvey(i.survey);
  const b = def.bounds;
  const marks: ChartMark[] = [];
  /** a cave mouth is on the map once the ground around it is surveyed (a hidden one only once entered) */
  const known = (c: (typeof CAVES)[number], survey?: string) => {
    if (i.visited.includes(c.id)) return true;
    if ("hidden" in c && c.hidden) return false;
    const s = c.host === i.zone ? survey : i.surveys?.[c.host];
    return pointRevealed(decodeSurvey(s), ZONES[c.host].bounds, c.x, c.z);
  };
  // only shrines already found: the map never reveals one
  for (const s of SHRINES) if (s.zone === i.zone && i.shrines.has(s.id)) marks.push({ k: "shrine", x: s.x, z: s.z, label: s.name });
  const seenWays = new Set<string>();
  for (const p of PORTALS) {
    if (p.from !== i.zone) continue;
    if (isCave(p.to)) {
      const c = CAVES.find((v) => v.id === p.to)!;
      if (!known(c, i.survey)) continue;
      const t = CAVE_TIERS[c.tier];
      const name = i.visited.includes(c.id) ? c.name : "A cave mouth";
      marks.push({ k: "cave", x: p.x, z: p.z, label: `${name} · ${t.name} · ${levelText(c)}`, tier: c.tier });
      continue;
    }
    // two doors to the same land a few metres apart are one mark
    const key = `${p.to}:${Math.round(p.x / 20)}:${Math.round(p.z / 20)}`;
    if (seenWays.has(key)) continue;
    seenWays.add(key);
    const to = ZONES[p.to];
    const gateName = p.from === "burger" ? BURGER_GATE.name
      : p.to === "burger" && pointRevealed(survey, b, p.x, p.z)
        ? BURGER_GATE.name + (i.visited.includes(p.to) ? ` · ${to.name}` : "") : null;
    marks.push({ k: "way", x: p.x, z: p.z, label: gateName ?? (i.visited.includes(p.to) ? to.name : "A way on") });
  }
  let goalElsewhere: string | null = null;
  if (i.objective) {
    const oz = i.objective.land ?? zoneAt(i.objective.x);
    if (oz === i.zone) marks.push({ k: "goal", x: toLocal(oz, i.objective.x, i.objective.z).x, z: i.objective.z, label: i.objective.text });
    else goalElsewhere = i.visited.includes(oz) ? ZONES[oz].name : "a land not yet reached";
  }
  const alliesElsewhere: Chart["alliesElsewhere"] = [];
  for (const a of i.allies) {
    if (a.zone === i.zone) marks.push({ k: "ally", x: toLocal(i.zone, a.x, a.z).x, z: a.z, label: a.name });
    else alliesElsewhere.push({ name: a.name, land: i.visited.includes(a.zone) && ZONES[a.zone as ZoneId] ? ZONES[a.zone as ZoneId].name : "another land" });
  }
  if (i.zone === "kingdom" && pointRevealed(survey, b, WAYFARERS_REST.x, WAYFARERS_REST.z)) {
    marks.push({ k: "place", x: WAYFARERS_REST.x, z: WAYFARERS_REST.z, label: WAYFARERS_REST.name });
  }
  for (const place of i.places ?? []) {
    const { x, z } = toLocal(i.zone, place.x, place.z);
    if (pointRevealed(survey, b, x, z)) marks.push({ ...place, x, z });
  }
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  for (const m of marks) {
    m.x = clamp(m.x, b.minX, b.maxX);
    m.z = clamp(m.z, b.minZ, b.maxZ);
  }
  const me = toLocal(i.zone, i.me.x, i.me.z);
  return {
    zone: i.zone,
    name: def.name,
    survey: i.survey ?? "",
    explored: exploredPercent(survey),
    bounds: b,
    me: { x: clamp(me.x, b.minX, b.maxX), z: clamp(me.z, b.minZ, b.maxZ), yaw: i.me.yaw },
    marks,
    goalElsewhere,
    alliesElsewhere,
    caves: CAVES.filter((c) => known(c, i.survey)).map((c) => ({
      id: c.id,
      name: i.visited.includes(c.id) ? c.name : "An unexplored cave",
      land: ZONES[c.host].name,
      tier: c.tier,
      level: levelText(c),
      skulls: CAVE_TIERS[c.tier].skulls,
      entered: i.visited.includes(c.id),
      here: c.id === i.zone,
      sketches: sketchesSeen(c.id, c.id === i.zone ? i.survey : i.surveys?.[c.id], i.finds),
    })),
    lands: ZONE_IDS.map((id) => ({ id, name: ZONES[id].name, level: ZONES[id].level, here: id === i.zone, visited: id === i.zone || i.visited.includes(id) })),
  };
}

/** Where a zone-local point falls in a w × h drawing with a margin. North (+z) is up; +x (east) is to the right, as on a real compass. */
export function chartPoint(b: Chart["bounds"], x: number, z: number, w: number, h: number, pad = 14): [number, number] {
  const k = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - pad * 2) / (b.maxZ - b.minZ));
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  return [w / 2 + (x - cx) * k, h / 2 - (z - cz) * k];
}
