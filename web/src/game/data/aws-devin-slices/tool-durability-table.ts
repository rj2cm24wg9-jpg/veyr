// ============================================================
// PROPOSAL DATA ONLY — not wired into the game.
// Awaiting main-lane approval before integration.
// Do NOT treat these values as canon.
// ============================================================

export interface ToolDurabilityEntry {
  id: string;
  tier: number;
  maxDurability: number;
  wearPerUse: number;
  proposal: true;
}

export const TOOL_DURABILITY_TABLE: ToolDurabilityEntry[] = [
  {
    id: "tool_rusty_gravespade",
    tier: 1,
    maxDurability: 80,
    wearPerUse: 4,
    proposal: true,
  },
  {
    id: "tool_iron_barrow_pick",
    tier: 2,
    maxDurability: 160,
    wearPerUse: 5,
    proposal: true,
  },
  {
    id: "tool_blacksteel_mattock",
    tier: 3,
    maxDurability: 300,
    wearPerUse: 6,
    proposal: true,
  },
  {
    id: "tool_doomforged_excavator",
    tier: 4,
    maxDurability: 500,
    wearPerUse: 7,
    proposal: true,
  },
];
