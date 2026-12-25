import { ITEMS } from "../game/data/items";
import { usePlatform } from "../input/usePad";
import { gearCompare, type Held } from "./gearCompare";
import { gearComparePadGuide } from "./gearComparePadGuide";
import { gearToneLabel } from "./gearToneLabel";

// the moss and red tokens are too dark for small text on the panel (3.1:1 and 2.2:1), so both are lifted toward parchment
const lift = (token: string) => `color-mix(in srgb, var(${token}) 55%, var(--parch))`;
const TONE = { up: lift("--c-good"), down: lift("--c-danger"), same: "var(--c-text-dim)" } as const;
const MARK = { up: "▲", down: "▼", same: "=" } as const;

/** One line under a piece of gear: its tier and what changing to it would do. */
export function GearCompare({ id, held, uid, tier = false }: { id: string; held: (Held & { uid: string })[]; uid?: string; tier?: boolean }) {
  // tier is set only on a shop row, which has Buy and no Equip control
  const guide = gearComparePadGuide(usePlatform(), tier);
  // the selected stack is left out, so a carried pick is not compared with itself
  const c = gearCompare(id, held.filter((h) => h.uid !== uid));
  if (!c) return null;
  const label = gearToneLabel(c.tone, c.text, tier ? ITEMS[id].tier : undefined);
  return (
    <>
      <span className="vm-gear-compare" style={{ display: "block", color: TONE[c.tone] }} role="img" aria-label={label} title={label}>
        {tier && `Tier ${ITEMS[id].tier} · `}<span aria-hidden>{MARK[c.tone]} </span>{c.text}
      </span>
      {guide && <span className="vm-gear-compare" style={{ display: "block", color: "var(--c-text-dim)" }}>{guide}</span>}
    </>
  );
}
