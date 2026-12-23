import type { Cell } from "./digField.ts";
import { cellKey } from "./digField.ts";
import { HILL, VILLAGE } from "./layout.ts";
import { protectedVolumeIds } from "./protectedVolumes.ts";

/** Protected places rest on this much ground, so nothing ever hangs over a dug-out foundation. */
export const FOOTING = 8;
type Site = {
  height: (x: number, z: number) => number;
  water: (x: number, z: number) => number;
  plot: (x: number, z: number, pad: number) => boolean;
};

const reason = (id: string) => /^(route|road|path|street|lane|track)/.test(id) || /road|route|path/.test(id) ? "This road must be kept whole."
  : /^bridge/.test(id) ? "The bridge stands on this ground."
  : /foundation|castle|gate|structure|settlement/.test(id) ? "Walls stand on this ground."
  : "This place is not to be broken.";

/** The keep and its yard: nothing under them may be hollowed out, however deep. */
export const CASTLE_GROUND = 28;
/** Boss grounds, quest sites and the castle are whole all the way down; a road or a house only rests on its footing. */
const WHOLE = /^(boss|quest|castle)/;

/** Why a block of the Hearthfen country may not be changed, or null. Below its footing, everything may be tunnelled. */
export function landRefusal({ height, water, plot }: Site) {
  const known = new Map<number, string | null>();
  const wet = (i: number, l: number) => [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => water(i + a, l + b) > 0.1);
  return (c: Cell): string | null => {
    const k = cellKey(...c);
    let why = known.get(k);
    if (why === undefined) {
      const [i, j, l] = c, h = height(i + 0.5, l + 0.5);
      if (Math.hypot(i + 0.5 - HILL.x, l + 0.5 - HILL.z) < CASTLE_GROUND) why = "The castle stands on this ground.";
      else if (h - j > FOOTING + 3) {
        const at = protectedVolumeIds("over", { min: [i, h - 0.5, l], max: [i + 1, h + 1, l + 1] }, height).find((id) => WHOLE.test(id));
        why = at ? reason(at) : null;
      } else if (Math.hypot(i + 0.5 - VILLAGE.x, l + 0.5 - VILLAGE.z) < VILLAGE.r) why = "Hearthfen stands on this ground. Dig beyond its fence.";
      else if (plot(i + 0.5, l + 0.5, 1.5)) why = "This is your homestead. Build here from the build menu (B).";
      else if (wet(i, l)) why = "The water would come in.";
      else {
        const id = protectedVolumeIds("over", { min: [i, Math.min(j, h - 0.5), l], max: [i + 1, Math.max(j + 1, Math.min(h, j + 1 + FOOTING)), l + 1] }, height)[0];
        why = id ? reason(id) : null;
      }
      if (known.size > 20000) known.clear();
      known.set(k, why);
    }
    return why;
  };
}
