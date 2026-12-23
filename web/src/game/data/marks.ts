// Marks: the March has no classes. What a character does, often enough, leaves a mark on them,
// and each mark makes them a little better at the thing that earned it.
// Read from the codex (kept per character on this device), so an old save simply starts earning.
import { heroGuard, noteRolls } from "../combat/hero-guard.ts";
import type { Codex } from "./codex.ts";

export type MarkEffect = "vsBeast" | "vsUndead" | "vsMen" | "vsToys" | "parry" | "roll" | "guard" | "heavy" | "draught" | "sprint" | "ember" | "forage" | "bow";
export type MarkCtx = { c: Codex; deaths: number };
export type MarkDef = {
  id: string;
  name: string;
  /** what earns it */
  how: string;
  /** counts needed for ranks I, II and III */
  at: [number, number, number];
  /** bonus at each rank (fractions, or seconds for parry) */
  give: [number, number, number];
  effect: MarkEffect;
  /** the bonus in words; {n} is the amount */
  boon: string;
  /** what the count is read from; the realm reads the same source (vm_config 'marks', built by gen-seed.mjs) */
  src: MarkSrc;
  count: (x: MarkCtx) => number;
};
/** Where a mark's count comes from: kills of the listed kinds, or one of the plain counters. */
export type MarkSrc = { kills: string[] } | "bosses" | "parries" | "dodges" | "falls" | "crafts" | "zones" | "burns" | "gathers" | "arrows";
/**
 * Sources only the device counts; the realm is not told of these Marks. Empty since MARKS-02: the realm counts
 * gathers itself (vm_gather) and is told of burns and arrows (vm_mark_note), as it is of parries and dodges.
 */
export const DEVICE_SRC: MarkSrc[] = [];

export const BEAST_KINDS = ["wolf", "hound", "boar", "blackwolf", "kennel_hound", "croc", "deer", "rabbit", "boss_boe",
  "spider", "spiderling", "broodmother", "warg", "bear", "bat", "ooze", "oozeling"];
export const UNDEAD_KINDS = ["skeleton", "zombie", "ghost", "necromancer", "undead_knight", "standard_bearer", "grave_confessor", "crypt_dead", "drowned", "boss_grave_king",
  "gravewolf", "skel_archer", "wraith"];
export const MEN_KINDS = ["goblin", "redcap", "bandit", "deserter", "kennelmaster", "warlord", "witch", "black_guard", "keep_knight", "boss_finlay", "boss_bram", "boss_stevie"];
export const TOY_KINDS = ["soldier", "mouse", "horse", "boss_cookie"];

const sum = (c: Codex, kinds: string[]) => kinds.reduce((n, k) => n + (c.k[k] ?? 0), 0);
const bosses = (c: Codex) => Object.keys(c.k).filter((k) => k.startsWith("boss_") && c.k[k] > 0).length;

/** The count a source gives for this character. */
export function srcCount(src: MarkSrc, x: MarkCtx): number {
  if (typeof src === "object") return sum(x.c, src.kills);
  switch (src) {
    case "bosses": return bosses(x.c);
    case "parries": return x.c.parries;
    case "dodges": return x.c.dodges;
    case "falls": return Math.max(x.deaths, x.c.falls);
    case "crafts": return x.c.crafts;
    case "zones": return x.c.z.length;
    case "burns": return x.c.em ?? 0;
    case "gathers": return x.c.ga ?? 0;
    case "arrows": return x.c.bo ?? 0;
  }
}
const mark = (m: Omit<MarkDef, "count">): MarkDef => ({ ...m, count: (x) => srcCount(m.src, x) });

export const MARKS: MarkDef[] = [
  mark({ id: "beast", name: "Beast-Blooded", how: "Kill beasts of wood, hunt and mire.", at: [20, 80, 200], give: [0.08, 0.14, 0.2], effect: "vsBeast", boon: "Strikes land {n}% harder on beasts.", src: { kills: BEAST_KINDS } }),
  mark({ id: "grave", name: "Gravewise", how: "Put the dead back down.", at: [20, 80, 200], give: [0.08, 0.14, 0.2], effect: "vsUndead", boon: "Strikes land {n}% harder on the dead.", src: { kills: UNDEAD_KINDS } }),
  mark({ id: "men", name: "Manhunter", how: "Kill goblins, outlaws and the Keep's soldiers.", at: [20, 80, 200], give: [0.08, 0.14, 0.2], effect: "vsMen", boon: "Strikes land {n}% harder on men and goblins.", src: { kills: MEN_KINDS } }),
  mark({ id: "toys", name: "Nursery-Wise", how: "Break Cookie's toys.", at: [15, 50, 120], give: [0.08, 0.14, 0.2], effect: "vsToys", boon: "Strikes land {n}% harder on toys.", src: { kills: TOY_KINDS } }),
  mark({ id: "hand", name: "Still Hand", how: "Parry blows at the last moment.", at: [8, 35, 100], give: [0.03, 0.06, 0.09], effect: "parry", boon: "The parry window is {n} wider.", src: "parries" }),
  mark({ id: "step", name: "Ghoststep", how: "Roll through attacks that would have hit.", at: [12, 50, 150], give: [0.15, 0.25, 0.35], effect: "roll", boon: "Rolling costs {n}% less stamina.", src: "dodges" }),
  mark({ id: "buried", name: "Much-Buried", how: "Fall, and get back up.", at: [3, 10, 25], give: [0.03, 0.06, 0.09], effect: "guard", boon: "Blows that land hurt {n}% less.", src: "falls" }),
  mark({ id: "warden", name: "Warden's Bane", how: "Bring down the great foes of the March.", at: [1, 2, 4], give: [0.06, 0.12, 0.18], effect: "heavy", boon: "Heavy blows land {n}% harder.", src: "bosses" }),
  mark({ id: "maker", name: "Maker's Hands", how: "Craft things at hand, bench and forge.", at: [8, 30, 80], give: [0.1, 0.2, 0.3], effect: "draught", boon: "Food and draughts heal {n}% more.", src: "crafts" }),
  mark({ id: "way", name: "Wayfarer", how: "Walk new lands.", at: [3, 6, 9], give: [0.15, 0.3, 0.45], effect: "sprint", boon: "Running in a fight costs {n}% less stamina.", src: "zones" }),
  mark({ id: "ember", name: "Ember-Touched", how: "Burn foes with Ember.", at: [15, 60, 160], give: [0.06, 0.12, 0.18], effect: "ember", boon: "Ember burns {n}% hotter.", src: "burns" }),
  mark({ id: "trail", name: "Trail-Counted", how: "Gather from wood, field and hedgerow.", at: [40, 150, 400], give: [0.15, 0.3, 0.45], effect: "forage", boon: "Gathering by hand is {n}% quicker.", src: "gathers" }),
  mark({ id: "deadeye", name: "Deadeye", how: "Land arrows on foes.", at: [40, 160, 420], give: [0.05, 0.1, 0.15], effect: "bow", boon: "Arrows land {n}% harder.", src: "arrows" }),
];

/**
 * What the realm keeps of a character's deeds (vm_marks_json), laid over a device codex: wherever the realm
 * holds a count, the realm's count is the one a Mark is judged on.
 */
export type RealmMarks = {
  k: Record<string, number>; parries: number; dodges: number; falls: number; crafts: number; z: string[];
  /** MARKS-02 counts; absent from a realm with older SQL, where the device's own count stands */
  burns?: number; gathers?: number; arrows?: number;
};

/** Reads what a realm sent as a character's mark evidence; null if it sent none (an older realm). */
export function readRealmMarks(v: unknown): RealmMarks | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const int = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);
  const k: Record<string, number> = {};
  if (o.k && typeof o.k === "object" && !Array.isArray(o.k)) for (const [id, n] of Object.entries(o.k as Record<string, unknown>)) if (int(n) > 0) k[id] = int(n);
  const out: RealmMarks = { k, parries: int(o.parries), dodges: int(o.dodges), falls: int(o.falls), crafts: int(o.crafts), z: Array.isArray(o.z) ? o.z.filter((z): z is string => typeof z === "string") : [] };
  for (const f of ["burns", "gathers", "arrows"] as const) if (f in o) out[f] = int(o[f]);
  return out;
}

/**
 * Whether to tell the realm of the zone a heartbeat answered for. The realm records a zone only where it holds the
 * player standing, so it is asked only once the heartbeat's position was taken (`ok`) in that zone, and only for a
 * zone it has not recorded. Asked before that, it refuses, and was asked again at every beat: in single player each
 * of those calls was saved, a snapshot of the whole database every five seconds through the cold open.
 */
export function zoneToNote(h: { ok?: boolean; zone?: string } | null | undefined, here: string, recorded: ReadonlySet<string>): boolean {
  return !!h?.ok && (h.zone ?? here) === here && !recorded.has(here);
}

/** The codex as the Marks read it when a realm keeps the evidence. The device's own record is left as it is. */
export function realmCodex(c: Codex, r: RealmMarks | null): Codex {
  if (!r) return c;
  return { ...c, k: r.k, parries: r.parries, dodges: r.dodges, falls: r.falls, crafts: r.crafts, z: r.z, em: r.burns ?? c.em, ga: r.gathers ?? c.ga, bo: r.arrows ?? c.bo };
}

/** What a device hands a realm, once, so marks earned before the realm counted are kept (vm_progress_sync). */
export function progressPayload(c: Codex, deaths: number) {
  return { tal: c.tal ?? {}, k: c.k, z: c.z, parries: c.parries, dodges: c.dodges, falls: Math.max(deaths, c.falls), burns: c.em ?? 0, gathers: c.ga ?? 0, arrows: c.bo ?? 0 };
}

export const RANK_NAMES = ["", "I", "II", "III"];

export function markRank(m: MarkDef, n: number): number {
  return n >= m.at[2] ? 3 : n >= m.at[1] ? 2 : n >= m.at[0] ? 1 : 0;
}

const MAKER = MARKS.find((m) => m.id === "maker")!;

/**
 * Maker's Hands in whole percent for a craft count (0 below rank I). The realm's vm_maker_pct reads the
 * same ranks from vm_config 'mark_maker', which gen-seed.mjs builds from this mark.
 */
export function makerPct(crafts: number): number {
  const r = markRank(MAKER, crafts);
  return r ? Math.round(MAKER.give[r - 1] * 100) : 0;
}

/**
 * What a heal item heals with the Maker's Hands bonus earned by `crafts`. Whole percent, so
 * heal * (100 + pct) is exact and this rounds exactly as the realm's vm_use does.
 */
export function makerHeal(base: number, crafts: number): number {
  return Math.round((base * (100 + makerPct(crafts))) / 100);
}

/**
 * HP after the realm reports the heal it saved (`realmHeal`) for a use the client already showed as `shownHeal`,
 * starting from `before`. Moves the current HP by the difference the two heals made (each capped at max HP, as
 * the realm caps it), so damage taken meanwhile stands; never below 1 or above max.
 */
export function makerReconcile(hpNow: number, before: number, shownHeal: number, realmHeal: number, maxHp: number): number {
  const shown = Math.min(maxHp, before + shownHeal);
  const saved = Math.min(maxHp, before + realmHeal);
  return Math.max(1, Math.min(maxHp, hpNow + saved - shown));
}

export function markBoon(m: MarkDef, rank: number): string {
  if (rank <= 0) return "";
  const g = m.give[rank - 1];
  return m.boon.replace("{n}", m.effect === "parry" ? `${Math.round(g * 1000)} ms` : String(Math.round(g * 100)));
}

/** Every mark's bonus for this character: 0 where the mark is not yet earned. */
export function markBonuses(x: MarkCtx): Record<MarkEffect, number> {
  const out: Record<MarkEffect, number> = { vsBeast: 0, vsUndead: 0, vsMen: 0, vsToys: 0, parry: 0, roll: 0, guard: 0, heavy: 0, draught: 0, sprint: 0, ember: 0, forage: 0, bow: 0 };
  for (const m of MARKS) {
    const r = markRank(m, m.count(x));
    if (r > 0) out[m.effect] = m.give[r - 1];
    // the fight itself shows how far the next rank is, and how long a parry has (combat/hero-guard.ts)
    if (m.id === "hand") heroGuard.mark = { have: m.count(x), need: m.at[Math.min(r, 2)], rank: r, wider: out.parry };
    else if (m.id === "step") noteRolls(m.count(x), m.at[Math.min(r, 2)], r);
  }
  return out;
}

/** The bonus a strike gets against one kind of foe (bosses as boss_<id>). */
export function markVs(b: Record<MarkEffect, number>, kind: string): number {
  if (BEAST_KINDS.includes(kind)) return b.vsBeast;
  if (UNDEAD_KINDS.includes(kind)) return b.vsUndead;
  if (MEN_KINDS.includes(kind)) return b.vsMen;
  if (TOY_KINDS.includes(kind)) return b.vsToys;
  return 0;
}

export type MarkView = { id: string; name: string; how: string; rank: number; boon: string; next: string; have: number; need: number };

export function marksView(x: MarkCtx): MarkView[] {
  return MARKS.map((m) => {
    const have = m.count(x);
    const rank = markRank(m, have);
    return { id: m.id, name: m.name, how: m.how, rank, boon: markBoon(m, rank), next: rank < 3 ? markBoon(m, rank + 1) : "", have, need: rank < 3 ? m.at[rank] : m.at[2] };
  });
}
