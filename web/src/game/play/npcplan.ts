import type { HumanLook } from "../engine/rig";

/**
 * How one named NPC is dressed on the KayKit adventurer bodies: which body and head, which stock
 * pieces stay on, how the body is proportioned, and which worn or carried props are added.
 *
 * This is the data half and has no three.js in it, so it runs under `node --test`. The mesh half is
 * `engine/npcdress.ts`. Nothing here reads or changes spawns, stats, quests or saves: a plan is
 * derived from an NPC's existing `look`, `role` and `id` and nothing else.
 */

/** The first five are the KayKit Adventurers 1.0 bodies already in the game; the last three are Adventurers 2.0 (Rig_Medium). */
export type BodyKey = "knight" | "rogue" | "hooded" | "barbarian" | "mage" | "druid" | "ranger" | "engineer";
/** Gobkit bodies (CC0), worn only behind the `gobkit` flag: see `gobFor` */
export type GobKey = "footman" | "captain" | "vendor" | "militia" | "shepherd";
export type ClassicBody = "knight" | "rogue" | "hooded" | "barbarian" | "mage";

/** the 1.0 body that stands in for a 2.0 one on the Low tier, where the lighter bodies are kept */
const CLASSIC: Record<BodyKey, ClassicBody> = { knight: "knight", rogue: "rogue", hooded: "hooded", barbarian: "barbarian", mage: "mage", druid: "mage", ranger: "rogue", engineer: "barbarian" };

/** stock pieces on the 2.0 bodies that are shown only when the role calls for them */
export type Extra = "Backpack" | "Goggles" | "Quiver";

export type PropKind =
  | "beard"
  | "strawHat"
  | "coif"
  | "apron"
  | "tabard"
  | "satchel"
  | "pack"
  | "pouches"
  | "basket"
  | "staff"
  | "lantern"
  | "mantle";

export type Prop = { kind: PropKind; color: number };

export type NpcPlan = {
  /** the Gobkit body for this person; worn instead of `body` when the `gobkit` flag is on (Medium and High) */
  gob: GobKey;
  /** the body mesh and rig this NPC wears */
  body: BodyKey;
  /** the 1.0 body worn instead on the Low tier */
  lowBody: ClassicBody;
  /** a different 1.0 body's bare head grafted on to the lowBody (null keeps its own) */
  head: ClassicBody | null;
  /** which of the body's four colourways (the pack's base and alt A, B, C) the 2.0 body wears */
  colourway: number;
  /** stock pieces that stay visible; every other hat, helmet and cape on the model is hidden */
  stock: { helmet: boolean; cape: boolean; extras: Extra[] };
  /** the model is `height` metres tall; `width` and `depth` scale it sideways and front to back */
  height: number;
  width: number;
  depth: number;
  /** head scale on the model's oversized stock head */
  headScale: number;
  child: boolean;
  props: Prop[];
};

/** The input a plan needs. NpcDef satisfies it. */
export type PlanInput = { id: string; role: string; look: HumanLook; hold?: string };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const lum = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
const sat = (c: number) => Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255) - Math.min((c >> 16) & 255, (c >> 8) & 255, c & 255);
/** darker or lighter copy of a colour */
export function shade(c: number, k: number) {
  const f = (v: number) => clamp(Math.round(v * k), 0, 255);
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

/**
 * Which of the five Gobkit people suits a role: the guard's captain or footman, a trader's vendor, a field or water
 * worker's militia peasant, and the old, healers and keepers of animals the shepherd. Everyone else varies by id.
 */
export function gobFor(def: PlanInput): GobKey {
  const text = (def.role + " " + def.id).toLowerCase();
  const L = def.look;
  if (/captain|sergeant|reeve|marshal/.test(text) || (L.armour && L.armour.head)) return "captain";
  if (L.armour || /guard|watch|soldier/.test(text)) return "footman";
  if (/trader|peddl|merchant|vendor|market|stall|innkeep|shopkeep|baker|laund/.test(text)) return "vendor";
  if (/shepherd|herd|bee|gammer|widow|elder|^old |old |mother|infirm|sister|brother|herb/.test(text) || (lum(L.hair) > 150 && sat(L.hair) < 40)) return "shepherd";
  if (/farmer|hunter|carter|fisher|net|eel|boat|smith|wright|miner|mender|labour/.test(text) || L.kit) return "militia";
  return (["militia", "vendor", "shepherd", "militia"] as const)[hash(def.id) % 4];
}

const HEAD_BY_STYLE: Record<HumanLook["hairStyle"], ClassicBody | null> = {
  short: "knight", tied: "rogue", long: "barbarian", bald: "mage", hood: null,
  // the hero styles (players only) map to their nearest classic head, should an NPC ever use one
  crop: "knight", topknot: "rogue", crown: "rogue", mane: "barbarian", braids: "barbarian",
};

export function planNpc(def: PlanInput): NpcPlan {
  const L = def.look;
  const role = def.role.toLowerCase();
  const h = hash(def.id);
  const height = L.height ?? 1.75;
  const child = height < 1.45;
  const grey = lum(L.hair) > 150 && sat(L.hair) < 40;
  const worker = L.apron !== undefined || /smith|armour|carter|farmer|trader|fisher|mender|laund|keeper|boat/.test(role);
  const guard = !!L.armour || /guard|watch|sergeant|captain/.test(role);

  // body: armour wears the knight's, robes the mage's; hoods, the church and healers the druid's (robes, herb pack);
  // workshop and forge people the engineer's; hunters, carters and fishers the ranger's; the rest vary by id
  const healer = /infirm|sister|brother|church|sacrist|mother|widow|gammer|herb|bee|lamp/.test(role + " " + def.id);
  const rural = /hunter|carter|boat|fisher|net|eel|farmer|watchwoman/.test(role) || !!L.kit;
  let body: BodyKey;
  if (L.armour) body = "knight";
  else if (L.coatLong && L.hairStyle !== "hood" && !healer) body = "mage";
  else if (L.hairStyle === "hood" || healer) body = "druid";
  else if (worker && /smith|armour|wright|workshop|trader|laund|mender|keeper/.test(role) || (L.apron !== undefined && !rural)) body = "engineer";
  else if (rural) body = "ranger";
  else body = (["rogue", "ranger", "engineer", "rogue", "barbarian"] as const)[h % 5];
  const lowBody = CLASSIC[body] === "mage" && L.hairStyle === "hood" ? "hooded" : CLASSIC[body];

  // head (1.0 bodies only): the hair style picks a bare head; a hood keeps the hooded body's own, armour keeps its own
  const head = lowBody === "hooded" || guard ? null : HEAD_BY_STYLE[L.hairStyle] === lowBody ? null : HEAD_BY_STYLE[L.hairStyle];
  const colourway = ((h >>> 5) + (child ? 1 : 0)) % 4;

  const frame = L.frame ?? 1;
  const width = clamp(frame, 0.8, 1.22) * (child ? 0.96 : 1);
  const depth = clamp(0.9 + (width - 0.9) * 0.9, 0.86, 1.14);
  // the stock head is large; adults are shrunk toward real proportions (about 1 in 7.5), children keep more of it
  const headScale = child ? 0.64 : clamp(0.57 + (grey ? 0.015 : 0) + ((h >>> 3) % 5) * 0.004 - (guard ? 0.01 : 0), 0.55, 0.6);

  const extras: Extra[] = [];
  if ((body === "druid" || body === "engineer") && /trader|boat|carter|herb|infirm|bee|peddl|farmer/.test(role)) extras.push("Backpack");
  if (body === "engineer" && /smith|armour|workshop|wright/.test(role)) extras.push("Goggles");
  if (body === "ranger" && /hunter/.test(role)) extras.push("Quiver");
  const props: Prop[] = [];
  if (L.beard) props.push({ kind: "beard", color: shade(L.hair, 0.92) });
  if (L.hat === "straw") props.push({ kind: "strawHat", color: 0xb89c5a });
  else if (!child && !guard && (L.hairStyle === "tied" || L.hairStyle === "long") && L.apron !== undefined) {
    props.push({ kind: "coif", color: shade(L.shirt, 0.96) });
  }
  if (L.apron !== undefined && !guard) props.push({ kind: "apron", color: L.apron });
  if (L.armour && !L.armour.chest) props.push({ kind: "tabard", color: L.coat });
  if (!child) {
    if (/trader|boat|peddl/.test(role) && !extras.includes("Backpack")) props.push({ kind: "pack", color: shade(L.coat, 0.8) });
    else if (L.kit || /hunter|carter|farmer|fisher|net|eel/.test(role)) props.push({ kind: "satchel", color: shade(L.coat, 0.75) });
    if (L.belt !== undefined && !L.armour) props.push({ kind: "pouches", color: shade(L.belt, 1.6) });
    if (/laund|farmer|eel|gather/.test(role) && !def.hold) props.push({ kind: "basket", color: 0x8a6a3a });
    if (/lamp/.test(role)) props.push({ kind: "lantern", color: 0xffb25a });
    else if ((grey || /^old |gammer|widow|mother/i.test(def.id + " " + role)) && !def.hold && !L.armour) props.push({ kind: "staff", color: 0x5a4430 });
    if (L.cape !== undefined && !L.armour && body !== "knight") props.push({ kind: "mantle", color: L.cape });
  }

  return {
    gob: gobFor(def),
    body,
    lowBody,
    head,
    colourway,
    stock: { helmet: !!L.armour?.head, cape: L.cape !== undefined || (!!L.armour && body === "knight"), extras },
    height,
    width,
    depth,
    headScale,
    child,
    props,
  };
}

/** A short stable label for logs and tests: the parts that make two NPCs read differently. */
export function silhouette(p: NpcPlan) {
  return [p.body, p.head ?? "-", p.stock.helmet ? "helm" : "", p.stock.cape ? "cape" : "", p.child ? "child" : "", p.width.toFixed(2), p.height.toFixed(2), ...p.props.map((x) => x.kind)].join("|");
}
