import { ITEMS } from "../game/data/items";
import { gearCompare, type Held } from "./gearCompare";

const TONE = { up: "var(--c-good)", down: "var(--c-danger)", same: "var(--c-text-dim)" } as const;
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
