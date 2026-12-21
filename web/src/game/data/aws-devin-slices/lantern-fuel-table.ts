// ⚠ PROPOSAL data only — not wired into the game engine.
// Awaiting main-lane approval before integration.
// Do not treat these values as canon.

export interface LanternFuel {
  readonly id: string;
  readonly name: string;
  readonly burnMinutes: number;
  readonly lightRadius: number;
  readonly proposal: true;
}

export const LANTERN_FUEL_TABLE: readonly LanternFuel[] = [
  {
    id: "fuel_tallow_wick",
    name: "Tallow Wick",
    burnMinutes: 30,
    lightRadius: 3,
    proposal: true,
  },
  {
    id: "fuel_rendered_fat",
    name: "Rendered Beast Fat",
    burnMinutes: 60,
    lightRadius: 4,
    proposal: true,
  },
  {
    id: "fuel_pitch_soaked_wrap",
    name: "Pitch-Soaked Wrap",
    burnMinutes: 45,
    lightRadius: 5,
    proposal: true,
  },
  {
    id: "fuel_blackmoss_oil",
    name: "Blackmoss Oil",
    burnMinutes: 90,
    lightRadius: 6,
    proposal: true,
  },
  {
    id: "fuel_crypt_resin",
    name: "Crypt Resin",
    burnMinutes: 120,
    lightRadius: 7,
    proposal: true,
  },
] as const;
