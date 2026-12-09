import { BOSSES } from "./bosses.ts";
import { BEASTS } from "./codex.ts";
import { MARKS, markBoon, markRank, type MarkCtx } from "./marks.ts";
import { PORTALS, SHRINES, ZONES, type ZoneId } from "./zones.ts";

export type WakeKind = "bed" | "shrine" | "door";

export type WakeTarget = {
  place: string;
  region: string;
  zone: ZoneId;
  kind: WakeKind;
};

export type WakeInput = {
  diedZone: ZoneId;
  flagsEntered: boolean;
  flagsCookie: boolean;
  flagsShrine: boolean;
  respawnShrine: boolean;
  lastShrine: string | null;
  hasZone: (z: ZoneId) => boolean;
  zoneUnloadSolo: boolean;
};

/**
 * Mirrors Game.ts `wake()` destination selection without changing any respawn rule.
 */
export function resolveWakeTarget(i: WakeInput): WakeTarget {
  const door = ZONES[i.diedZone].indoor && i.diedZone !== "castle"
    ? PORTALS.find((p) => p.to === i.diedZone && !ZONES[p.from].indoor)
    : undefined;
  const atDoor = i.diedZone === "castle" ? i.flagsEntered && !i.flagsCookie : !!door;
  if (door) {
    return { place: `Outside ${ZONES[i.diedZone].name}`, region: ZONES[door.from].name, zone: door.from, kind: "door" };
  }
  if (atDoor) {
    return { place: "Castle door", region: ZONES.over.name, zone: "over", kind: "door" };
  }
  if (i.lastShrine && i.lastShrine !== "forest" && i.lastShrine !== "hearthfen") {
    const sh = SHRINES.find((x) => x.id === i.lastShrine);
    if (sh && (i.zoneUnloadSolo || i.hasZone(sh.zone))) {
      return { place: sh.name, region: ZONES[sh.zone].name, zone: sh.zone, kind: "shrine" };
    }
  }
  if (i.respawnShrine && i.flagsShrine) {
    const forest = SHRINES.find((x) => x.id === "forest");
    return { place: forest?.name ?? "Ruined shrine", region: ZONES.over.name, zone: "over", kind: "shrine" };
  }
  const hearth = SHRINES.find((x) => x.id === "hearthfen");
  return { place: hearth?.name ?? "Hearthfen bedroll", region: ZONES.over.name, zone: "over", kind: "bed" };
}

/**
 * Resolves a human-readable killer name from a damage source id or mob kind.
 * Returns "" for unknown/test sources so the UI never displays raw internal ids.
 */
export function resolveKillerName(src?: string, mobKind?: string): string {
  if (mobKind && BEASTS[mobKind]) return BEASTS[mobKind].name;
  if (!src) return "";
  if (BOSSES[src]) return BOSSES[src].name;
  if (BEASTS[src]) return BEASTS[src].name;
  if (BEASTS["boss_" + src]) return BEASTS["boss_" + src].name;
  if (src === "rite") return "A dark rite";
  if (src === "trap") return "A dungeon trap";
  const stripped = src.replace(/^[a-z]+_/, "").replace(/_\d+$/, "");
  if (stripped && BEASTS[stripped]) return BEASTS[stripped].name;
  return "";
}

export type BuriedProgress = {
  rank: number;
  have: number;
  need: number;
  boon: string;
  next: string;
};

export function buriedProgress(ctx: MarkCtx): BuriedProgress {
  const m = MARKS.find((x) => x.id === "buried")!;
  const have = m.count(ctx);
  const rank = markRank(m, have);
  return {
    rank,
    have,
    need: rank < 3 ? m.at[rank] : m.at[2],
    boon: markBoon(m, rank),
    next: rank < 3 ? markBoon(m, rank + 1) : "",
  };
}
