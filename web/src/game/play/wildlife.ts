/**
 * Wildlife variants (Asset Upgrade 4). The wolf, deer and horse a player meets are seeded
 * individuals, not clones: each spawn gets a deterministic coat shade (and, for the
 * code-built fallback body, antlers/size) from its mob id, so the same world always shows
 * the same animals.
 *
 * Visuals only: spawn logic, stats, collision radii and combat are untouched. The GLB
 * bodies the mobs already wear take the tint shade; the rig fallback takes the full
 * variant. Nothing here changes how many animals spawn or where.
 */
/** Kinds the seeded variants apply to; kept as a plain union so tests need not load mobs.ts. */
export type WildlifeKind = "wolf" | "deer" | "horse";

export type WildlifeVariant = {
  /** multiply the base coat tint by this (0.85–1.15, deterministic per animal) */
  shade: number;
  /** size factor for the code-built fallback body only (the GLB keeps its own scale) */
  size: number;
  /** deer only: whether the fallback body grows antlers */
  antlers: boolean;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WILDLIFE: ReadonlySet<WildlifeKind> = new Set(["wolf", "deer", "horse"]);

/** Deterministic per-animal variant. Non-wildlife kinds get the neutral variant. */
export function wildlifeVariant(kind: string, seed: number): WildlifeVariant {
  if (!WILDLIFE.has(kind as WildlifeKind)) return { shade: 1, size: 1, antlers: false };
  const rng = mulberry32(seed * 2654435761 + 97);
  return {
    shade: 0.85 + rng() * 0.3,
    size: 0.92 + rng() * 0.16,
    antlers: kind === "deer" ? rng() < 0.5 : false,
  };
}

/** Shade a hex coat colour by a variant (clamped so coats never go black or blown out). */
export function shadeTint(hex: number, shade: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * shade)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * shade)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * shade)));
  return (r << 16) | (g << 8) | b;
}

/** Tones for figures who stand in company: as painted, then a little warmer, colder, paler and older. */
const COMPANY = [0xffffff, 0xeae0d4, 0xdfe4ea, 0xf6eee4, 0xd8d0cc];
/** Five of a kind are not cast in one mould: `hex` as the foe with this id wears it. */
export function companyTint(hex: number, id: number): number {
  const tone = COMPANY[id % COMPANY.length], c = (at: number) => Math.round((((hex >> at) & 0xff) * ((tone >> at) & 0xff)) / 0xff) << at;
  return c(16) | c(8) | c(0);
}
