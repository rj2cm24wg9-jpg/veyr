import { ZONES } from "../../data/zones.ts";
import type { NpcDef, Stop } from "../../play/npcs";

/**
 * The Wasteland's living: Brother Caldus at the last rites camp. Kept apart from world/zones/waste.ts
 * so the objective can name him and point the way to him without loading the zone's builder.
 * Stops are written in the Wasteland's local coordinates and shifted to world x (ZONES.waste.ox + x).
 */

const X = ZONES.waste.ox;
const S = (x: number, z: number, wait: number, face?: number): Stop => ({ x: X + x, z, wait, act: "none", face });

export const WASTE_NPCS: NpcDef[] = [
  {
    id: "caldus", name: "Brother Caldus", role: "Priest of the last rites",
    look: { skin: 0xc8a888, hair: 0x9a9690, hairStyle: "hood", shirt: 0x5a5448, coat: 0x2e2a26, coatLong: true, trousers: 0x2a2620, boots: 0x1c1814, belt: 0xc8a040, frame: 1.0, height: 1.76 },
    stops: [S(-28, -104, 24, 0.4), S(-33, -101, 10, -1.2), S(-22, -97, 12, 2.6)],
    night: "stay",
    speed: 0.7,
    zone: "waste",
    lines: [
      "Speak softly. They hear names, and they come to them.",
      "I bury what will stay buried. The rest I name, and hope.",
      "The towers call the dead up faster than I can put them down. Break the towers.",
      "Tallow and grave dust. Bring me those and the censer will keep burning.",
      "The king in the Citadel was a good king once. That is the worst kind of dead.",
    ],
    after: { flag: "grave_king", lines: ["Silence. Real silence. I had forgotten its weight.", "The salt road runs south-west from here. Whatever that shard wants, it wants it there."] },
  },
];
