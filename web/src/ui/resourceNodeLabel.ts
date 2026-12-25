/**
 * Prompt for a surface resource that is not a tree.
 * A tree says how many chops are left, or which axe it still wants.
 * An ore seam says the same for a pick. A rock, plant or ore pile
 * only said "Gather" and its name, so a full node and a thin one
 * looked alike, and copper you cannot break gave no reason until
 * the swing was refused.
 * A tier under 2 needs no tool. A seal is the story spoken on the
 * swing, so this does not retell it. A count that is not a finite
 * positive max stays the bare gather line. The line still starts
 * with Gather, which is what the prompt icon and the work hold read.
 */
export function resourceNodeLabel(node: {
  name: string;
  left: number;
  max: number;
  tier: number;
  toolTier: number;
  tool: string;
  sealed: boolean;
}): string {
  const what = node.name.trim() || "It";
  const ask = Number.isFinite(node.tier) ? node.tier : 0;
  const held = Number.isFinite(node.toolTier) ? node.toolTier : 0;
  if (node.sealed !== true && ask >= 2 && held < ask) {
    const kind = node.tool === "axe" ? "axe" : "pick";
    return `Gather ${what} · needs a tier ${ask} ${kind}`;
  }
  if (!Number.isFinite(node.left) || !Number.isFinite(node.max) || node.max <= 0) return `Gather ${what}`;
  const cap = Math.floor(node.max);
  const have = Math.max(0, Math.min(cap, Math.floor(node.left)));
  return `Gather ${what} · ${have}/${cap}`;
}
