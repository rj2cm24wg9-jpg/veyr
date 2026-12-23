import { ITEMS } from "../game/data/items";
import { gearCompare, type Held } from "./gearCompare";

// the moss and red tokens are too dark for small text on the panel (3.1:1 and 2.2:1), so both are lifted toward parchment
const lift = (token: string) => `color-mix(in srgb, var(${token}) 55%, var(--parch))`;
const TONE = { up: lift("--c-good"), down: lift("--c-danger"), same: "var(--c-text-dim)" } as const;
const MARK = { up: "▲", down: "▼", same: "=" } as const;

/** One line under a piece of gear: its tier and what changing to it would do. */
export function GearCompare({ id, held, tier = false }: { id: string; held: Held[]; tier?: boolean }) {
  const c = gearCompare(id, held);
  if (!c) return null;
  return (
    <span className="vm-gear-compare" style={{ display: "block", color: TONE[c.tone] }}>
      {tier && `Tier ${ITEMS[id].tier} · `}<span aria-hidden>{MARK[c.tone]} </span>{c.text}
    </span>
  );
}
