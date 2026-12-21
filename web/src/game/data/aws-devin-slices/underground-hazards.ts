/**
 * PROPOSAL data only — not wired into the game.
 * Awaiting main-lane approval before integration.
 * Do not treat this as canon.
 */

export interface UndergroundHazard {
  id: string;
  minDepth: number;
  damagePerSecond: number;
  telegraphSeconds: number;
  proposal: true;
  description: string;
}

export const UNDERGROUND_HAZARDS: readonly UndergroundHazard[] = [
  {
    id: "hazard_creeping_blight",
    minDepth: 1,
    damagePerSecond: 3,
    telegraphSeconds: 2.0,
    proposal: true,
    description: "A sickly miasma seeps from cracked stone, withering flesh on contact.",
  },
  {
    id: "hazard_wailing_fissure",
    minDepth: 2,
    damagePerSecond: 6,
    telegraphSeconds: 1.5,
    proposal: true,
    description: "The earth screams before splitting apart in jets of scalding vapour.",
  },
  {
    id: "hazard_bone_spire_eruption",
    minDepth: 3,
    damagePerSecond: 10,
    telegraphSeconds: 1.0,
    proposal: true,
    description: "Calcified spires burst from the ground, impaling the unwary.",
  },
  {
    id: "hazard_abyssal_collapse",
    minDepth: 5,
    damagePerSecond: 15,
    telegraphSeconds: 0.8,
    proposal: true,
    description: "The floor gives way into a lightless chasm of gnashing stone.",
  },
] as const;
