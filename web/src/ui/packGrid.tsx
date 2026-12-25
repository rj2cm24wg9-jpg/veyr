import type { KeyboardEvent } from "react";
import { RARITY_COLOR, type Rarity } from "../game/data/items";
import type { Hud } from "../game/Game";
import { usePlatform } from "../input/usePad";
import { GearCompare } from "./GearCompare";
import { packGridPadGuide } from "./packGridPadGuide";

export type PackItem = Hud["items"][number];
export type PackTip = { uid: string; x: number; y: number } | null;

const RANK: Record<string, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, unique: 5 };

/** Rarity counted in notches, so it does not rest on colour alone. Nothing for common things. */
export function Pips({ rarity }: { rarity: string }) {
  const n = RANK[rarity] ?? 0;
  return n ? <i className="vm-pips" aria-hidden="true" style={{ width: n * 5 - 3, color: RARITY_COLOR[rarity as Rarity] }} /> : null;
}

/** Arrow keys, Home and End walk the pockets the way a pad would; Tab still leaves the grid. */
export function walkGrid(e: KeyboardEvent<HTMLElement>) {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button.vm-item")];
  const at = all.indexOf(e.target as HTMLElement);
  if (at < 0) return;
  const row = all.filter((b) => b.offsetTop === all[0].offsetTop).length;
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + row, ArrowUp: at - row, Home: 0, End: all.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  all[Math.max(0, Math.min(all.length - 1, to))].focus();
}

/** Where the card goes: beside the pocket, on whichever side has the room. */
export function tipAt(el: HTMLElement, uid: string): PackTip {
  const r = el.getBoundingClientRect();
  return { uid, x: r.right + 244 < innerWidth ? r.right + 8 : r.left - 240, y: Math.max(8, Math.min(innerHeight - 190, r.top)) };
}

/** The card beside a pocket: what it is, what it does, and how it stands against what is worn. */
export function ItemTip({ tip, items }: { tip: PackTip; items: PackItem[] }) {
  const guide = packGridPadGuide(usePlatform());
  const it = tip ? items.find((i) => i.uid === tip.uid) : undefined;
  if (!it && !guide) return null;
  return (
    <>
      {guide && <p id="vm-pack-guide" className="vm-sub">{guide}</p>}
      {it && tip && (
        <div className="vm-itemtip" aria-hidden="true" style={{ left: tip.x, top: tip.y }}>
          <b style={{ color: RARITY_COLOR[it.rarity as Rarity] }}>{it.name}</b>
          <span className="vm-rarity"><Pips rarity={it.rarity} />{it.rarity} · tier {it.tier}{it.equipped ? " · equipped" : ""}</span>
          {it.dmg > 0 && <i><span>Damage</span>{it.dmg}</i>}
          {it.def > 0 && <i><span>Defence</span>{it.def}</i>}
          {it.food > 0 && <i><span>Food</span>{it.food}</i>}
          {!it.equipped && <GearCompare id={it.id} held={items} uid={it.uid} />}
          {it.desc && <small>{it.desc}</small>}
        </div>
      )}
    </>
  );
}
