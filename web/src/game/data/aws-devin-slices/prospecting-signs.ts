// ⚠ PROPOSAL data only — not wired into the game.
// Awaiting main-lane approval; do not claim canon.

export interface ProspectingSign {
  id: string;
  name: string;
  reliability: number;
  proposal: true;
}

export const PROSPECTING_SIGNS: ProspectingSign[] = [
  {
    id: "sign_ironbloom",
    name: "Ironbloom Discolouration",
    reliability: 0.7,
    proposal: true,
  },
  {
    id: "sign_blackvein",
    name: "Blackvein Seepage",
    reliability: 0.55,
    proposal: true,
  },
  {
    id: "sign_ashroot",
    name: "Ashroot Withering",
    reliability: 0.4,
    proposal: true,
  },
  {
    id: "sign_hollowstone",
    name: "Hollowstone Resonance",
    reliability: 0.85,
    proposal: true,
  },
];
