import { Fragment, useState, type ReactNode } from "react";
import type { BagCat } from "./bagCategory";
import { arrangeBag, BAG_SORTS, bagCountText, bagEmptyText, bagPrefsKey, decodeBagPrefs, togglePin, type BagPrefs } from "./bagArrange";

type Item = { uid: string; id: string; name: string; kind: string };

function PinGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
      <path d="M8 3h8l-1.4 6.2 3.4 3.3v1.7H6v-1.7l3.4-3.3z" /><path d="M12 14.5V21" fill="none" />
    </svg>
  );
}

/**
 * The backpack's pockets: a sort bar, the pin button for the selected item, and the grid. `shown` is what the
 * chosen category lets through; the caller draws each tile. Sort and pins are kept per character name on this device.
 */
export function BagGrid<T extends Item>({ owner, cat, shown, total, cells, selected, onShowAll, children }: {
  owner: string; cat: BagCat; shown: readonly T[]; total: number; cells: number; selected: Item | null; onShowAll: () => void; children: (item: T) => ReactNode;
}) {
  const [prefs, setPrefs] = useState<BagPrefs>(() => {
    try { return decodeBagPrefs(localStorage.getItem(bagPrefsKey(owner))); } catch { return decodeBagPrefs(null); }
  });
  const change = (next: BagPrefs) => {
    setPrefs(next);
    try { localStorage.setItem(bagPrefsKey(owner), JSON.stringify(next)); } catch { /* private mode: the layout lasts for this visit */ }
  };
  const list = arrangeBag(shown, prefs);
  const pinned = list.filter((i) => prefs.pins.includes(i.id)).length;
  const isPinned = !!selected && prefs.pins.includes(selected.id);
  return (
    <div className="vm-bagbox">
      <div className="vm-bagbar">
        <div className="vm-bagsort" role="group" aria-label="Sort backpack">
          {BAG_SORTS.map(([sort, label, title]) => (
            <button key={sort} type="button" className={prefs.sort === sort ? "on" : ""} aria-pressed={prefs.sort === sort} aria-label={title} onClick={() => change({ ...prefs, sort })}>{label}</button>
          ))}
        </div>
        <button type="button" className={`vm-bagpin${isPinned ? " on" : ""}`} disabled={!selected}
          aria-label={selected ? `${isPinned ? "Unpin" : "Pin"} ${selected.name}` : "Pin, select an item first"} onClick={() => selected && change(togglePin(prefs, selected.id))}>
          <PinGlyph size={18} /><span>{isPinned ? "Unpin" : "Pin"}</span>
        </button>
        <p className="vm-bagcount" role="status">{bagCountText(list.length, total, pinned)}</p>
      </div>
      <div className="vm-grid vm-scroll">
        {list.length === 0 && (
          <div className="vm-bagnone">
            <p>{bagEmptyText(cat, total)}</p>
            {total > 0 && <button type="button" className="vm-mbtn small" onClick={onShowAll}>Show all {total}</button>}
          </div>
        )}
        {list.map((i) => prefs.pins.includes(i.id) ? (
          <div key={i.uid} className="vm-bagcell">
            {children(i)}
            <i className="vm-bagpinned" role="img" aria-label={`${i.name} is pinned`}><PinGlyph size={12} /></i>
          </div>
        ) : <Fragment key={i.uid}>{children(i)}</Fragment>)}
        {list.length > 0 && Array.from({ length: Math.max(0, cells - list.length) }, (_, k) => (
          <div key={`e${k}`} className="vm-item vm-item-empty" aria-hidden />
        ))}
      </div>
    </div>
  );
}
