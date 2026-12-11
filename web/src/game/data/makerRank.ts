// Maker rank display (J1-3). Pure helper: no imports, no DOM, no network.
// The server (vm_char_json, J1-2) already returns maker_rank as a display name
// ("Unmarked" | "Apprentice Maker" | "Journeyman Maker" | "Master Maker") and
// maker_pct as a 0-100 integer. On old realms without J1-2 both fields are
// absent, so every function here treats a missing rank as "nothing to show".

/** Maker rank names, in ladder order, exactly as the server returns them. */
export const MAKER_RANKS = [
  "Unmarked",
  "Apprentice Maker",
  "Journeyman Maker",
  "Master Maker",
] as const;

export type MakerRankName = (typeof MAKER_RANKS)[number];

/** Clamp a maker percent to a whole percent in 0-100, or null when absent. */
export function makerPctClamped(pct: number | null | undefined): number | null {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return null;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/**
 * Tooltip for the maker rank pill, e.g. "Maker 42% — Journeyman Maker".
 * Returns just the rank name when there is no meaningful percent (0 or
 * absent), and null when there is no rank at all, so the caller can hide
 * the pill entirely.
 */
export function makerRankTitle(
  rank: string | null | undefined,
  pct: number | null | undefined,
): string | null {
  if (!rank) return null;
  const p = makerPctClamped(pct);
  if (p === null || p === 0) return rank;
  return `Maker ${p}% — ${rank}`;
}

/**
 * One-line maker rank for the marks tab, e.g. "Maker — Journeyman Maker (42%)".
 * The percent is omitted when it is 0 or absent. Null when there is no rank.
 */
export function makerRankLine(
  rank: string | null | undefined,
  pct: number | null | undefined,
): string | null {
  if (!rank) return null;
  const p = makerPctClamped(pct);
  return p === null || p === 0 ? `Maker — ${rank}` : `Maker — ${rank} (${p}%)`;
}
