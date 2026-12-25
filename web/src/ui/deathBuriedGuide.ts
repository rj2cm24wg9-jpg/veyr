/**
 * Line under the Much-Buried count on the death screen when nothing is earned yet.
 * The count and bar already show have/need. The journal names the next grant
 * on that same mark. Rank 0 has an empty boon, so the death screen showed the
 * count and said nothing about what it is climbing toward.
 * Once a boon is earned, that line is the status. At the last rank, next is empty.
 */
export function deathBuriedGuide(boon: string, next: string, rank: number, maxRank: number): string {
  const earned = typeof boon === "string" ? boon.trim() : "";
  if (earned) return "";
  if (!Number.isFinite(rank) || !Number.isFinite(maxRank) || rank >= maxRank) return "";
  const ahead = typeof next === "string" ? next.trim() : "";
  if (!ahead) return "";
  return `Next: ${ahead}`;
}
