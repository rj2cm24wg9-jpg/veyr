// Visible HUD helper – item rarity labels, wire-ready.

interface RarityLabel {
  name: string;
  colour: string;
}

const TIERS: RarityLabel[] = [
  { name: "Common",    colour: "#b0b0b0" },
  { name: "Uncommon",  colour: "#1eff00" },
  { name: "Rare",      colour: "#0070dd" },
  { name: "Epic",      colour: "#a335ee" },
  { name: "Legendary", colour: "#ff8000" },
];

export function rarityLabel(tier: number): RarityLabel {
  const clamped = Math.max(0, Math.min(tier, TIERS.length - 1));
  return TIERS[clamped];
}
