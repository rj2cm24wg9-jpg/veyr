import { useRef, useState, type DragEvent } from "react";
import { X } from "lucide-react";
import type { GameApi, Hud } from "../game/Game";
import { BAG_SLOTS } from "../game/rules";
import { CHEST_STACK } from "../game/systems/homestead";
import { ItemIcon } from "./icons";
import { Capacity } from "./Capacity";
import { hotbarKey } from "./hotbarKey";
import { usePanelFocus } from "./usePanelFocus";

type Pick = { side: "bag"; uid: string } | { side: "chest"; id: string; mod: string | null };
/** what a drag carries: the side it left and the key of its slot */
const DRAG = "application/x-veyr-slot";

const sameKind = (a: { id: string; mod: string | null }, id: string, mod: string | null) => a.id === id && (a.mod ?? null) === (mod ?? null);

/**
 * The storage screen at a homestead chest. Three rows, all of them slots:
 * the 20-slot backpack, the chest's own slots, and the 7-slot hotbar. Pick a
 * slot, then move one or the whole stack; or drag a stack across. A bag item
 * that suits the hotbar goes on it with a tap on a hotbar slot, and a tap on a
 * filled hotbar slot takes it off again (the item never left the backpack).
 * Every transfer runs through the realm, which refuses a full side with the
 * reason, so nothing here can lose or copy an item.
 *
 * The screen mounts when the chest opens and unmounts when it closes, so the
 * shared panel-focus hook puts focus on Close and hands it back afterwards.
 */
export function Storage({ home, hud, api }: { home: NonNullable<Hud["home"]>; hud: Hud; api: GameApi }) {
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const [pick, setPick] = useState<Pick | null>(null);
  const [over, setOver] = useState<"bag" | "chest" | null>(null);
  /** toasts from before the chest opened are not this screen's news */
  const firstToast = useRef(hud.toastId);
  const chest = home.chest;
  if (!chest) return null;
  const { busy } = home;
  const { stock, bag } = chest;
  const news = hud.toastId !== firstToast.current ? hud.toast : "";

  // a picked stack that has gone (all of it moved) simply matches nothing, so nothing is selected
  const bagItem = pick?.side === "bag" ? bag.find((s) => s.uid === pick.uid) ?? null : null;
  const chestItem = pick?.side === "chest" ? stock.find((s) => sameKind(s, pick.id, pick.mod)) ?? null : null;

  const bagUsed = hud.bagUsed;
  const chestFull = stock.length >= chest.slots;
  const roomInChest = (id: string, mod: string | null) => {
    const slot = stock.find((s) => sameKind(s, id, mod));
    return slot ? CHEST_STACK - slot.n : chestFull ? 0 : CHEST_STACK;
  };

  const store = (uid: string, all: boolean) => {
    const s = bag.find((b) => b.uid === uid);
    if (!s || !s.storable || busy) return;
    api.chest("deposit", s.id, all ? s.n : 1, { uid: s.uid });
  };
  const take = (id: string, mod: string | null, all: boolean) => {
    const s = stock.find((b) => sameKind(b, id, mod));
    if (!s || busy) return;
    api.chest("withdraw", s.id, all ? s.n : 1, { mod: s.mod });
  };

  const dragStart = (event: DragEvent, key: string) => {
    event.dataTransfer.setData(DRAG, key);
    event.dataTransfer.effectAllowed = "move";
  };
  const dropOn = (side: "bag" | "chest") => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    const key = event.dataTransfer.getData(DRAG);
    if (side === "chest" && key.startsWith("bag:")) store(key.slice(4), true);
    if (side === "bag" && key.startsWith("chest:")) {
      const [id, mod] = key.slice(6).split("|");
      take(id, mod || null, true);
    }
  };
  const dragOver = (side: "bag" | "chest") => (event: DragEvent) => {
    if (!event.dataTransfer.types.includes(DRAG)) return;
    event.preventDefault();
    setOver(side);
  };

  const hotPick = bagItem?.hot ? bagItem : null;
  const hotSlotOf = hotPick ? hud.hotbar.slots.findIndex((s) => s.id === hotPick.id) : -1;
  const hotTap = (i: number) => {
    const slot = hud.hotbar.slots[i];
    if (hotPick) {
      if (hotSlotOf === i) api.hotbarClear(i);
      else api.hotbarAssign(i, hotPick.id);
    } else if (slot.id) api.hotbarClear(i);
  };

  const sel = bagItem ?? chestItem;
  const name = sel?.name ?? "";
  const n = sel?.n ?? 0;
  const selRoom = bagItem ? Math.min(bagItem.n, roomInChest(bagItem.id, bagItem.mod)) : 0;

  return (
    <div className="vm-home-modal" role="dialog" aria-modal="true" aria-label={chest.name}>
      <section className="vm-home-panel vm-storage vm-scroll" data-busy={busy} onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.target !== (event.shiftKey ? first : last)) return;
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }}>
        <header>
          <div><small>VEYRMARCH · HOMESTEAD</small><h2>{chest.name}</h2></div>
          <button ref={closeRef} aria-label={`Close ${chest.name}`} onClick={() => api.build("closeChest")}><X size={18} /></button>
        </header>

        <div className="vm-store-panes">
          <section className={`vm-store-pane${over === "bag" ? " is-over" : ""}`} aria-label="Backpack"
            onDragOver={dragOver("bag")} onDragLeave={() => setOver(null)} onDrop={dropOn("bag")}>
            <h3>Backpack <span className={`vm-store-count${bagUsed >= BAG_SLOTS ? " is-full" : ""}`} data-testid="bag-count"><Capacity count={Math.min(bagUsed, BAG_SLOTS)} limit={BAG_SLOTS} unit="backpack slots used" /> slots</span></h3>
            <div className="vm-store-grid vm-store-bag">
              {bag.map((s) => (
                <button key={s.uid} type="button" draggable={s.storable && !busy}
                  className={`vm-store-slot${pick?.side === "bag" && pick.uid === s.uid ? " on" : ""}${s.storable ? "" : " is-locked"}`}
                  aria-label={`${s.name}${s.n > 1 ? ` ×${s.n}` : ""}${s.mod ? " (runed)" : ""} in your backpack${s.storable ? "" : ", stays with you"}`}
                  aria-pressed={pick?.side === "bag" && pick.uid === s.uid} title={s.name}
                  onDragStart={(e) => dragStart(e, `bag:${s.uid}`)}
                  onClick={(e) => (e.shiftKey && s.storable ? store(s.uid, true) : setPick({ side: "bag", uid: s.uid }))}>
                  <ItemIcon id={s.id} size={34} />
                  {s.n > 1 && <b>{s.n}</b>}
                  {s.mod && <i className="vm-store-rune" aria-hidden>✦</i>}
                  <span className="vm-store-name">{s.name}</span>
                </button>
              ))}
              {Array.from({ length: Math.max(0, BAG_SLOTS - bag.length) }, (_, k) => (
                <div key={`b${k}`} className="vm-store-slot is-empty" aria-hidden />
              ))}
            </div>
            {bagUsed > BAG_SLOTS && <p className="vm-sub">Over the limit by {bagUsed - BAG_SLOTS}: store some before picking up more.</p>}
          </section>

          <section className={`vm-store-pane${over === "chest" ? " is-over" : ""}`} aria-label="Chest"
            onDragOver={dragOver("chest")} onDragLeave={() => setOver(null)} onDrop={dropOn("chest")}>
            <h3>In the chest <span className={`vm-store-count${chestFull ? " is-full" : ""}`} data-testid="chest-count"><Capacity count={stock.length} limit={chest.slots} unit="slots used" /> slots</span></h3>
            <div className="vm-store-grid vm-store-chest">
              {stock.map((s) => {
                const on = pick?.side === "chest" && sameKind(s, pick.id, pick.mod);
                return (
                  <button key={`${s.id}|${s.mod ?? ""}`} type="button" draggable={!busy}
                    className={`vm-store-slot${on ? " on" : ""}`}
                    aria-label={`${s.name}${s.n > 1 ? ` ×${s.n}` : ""}${s.mod ? " (runed)" : ""} in the chest`} aria-pressed={on} title={s.name}
                    onDragStart={(e) => dragStart(e, `chest:${s.id}|${s.mod ?? ""}`)}
                    onClick={(e) => (e.shiftKey ? take(s.id, s.mod, true) : setPick({ side: "chest", id: s.id, mod: s.mod }))}>
                    <ItemIcon id={s.id} size={34} />
                    {s.n > 1 && <b>{s.n}</b>}
                    {s.mod && <i className="vm-store-rune" aria-hidden>✦</i>}
                    <span className="vm-store-name">{s.name}</span>
                  </button>
                );
              })}
              {Array.from({ length: Math.max(0, chest.slots - stock.length) }, (_, k) => (
                <div key={`c${k}`} className="vm-store-slot is-empty" aria-hidden />
              ))}
            </div>
          </section>
        </div>

        <div className="vm-store-actions" aria-live="polite">
          {sel ? (
            <>
              <span className="vm-store-sel"><ItemIcon id={sel.id} size={26} /> <b>{name}</b> ×{n}</span>
              {bagItem && (bagItem.storable ? (
                <>
                  <button type="button" disabled={busy || selRoom < 1} onClick={() => store(bagItem.uid, false)}
                    aria-label={`Store 1 ${name}, ${n} carried${selRoom < 1 ? ", no room in this chest" : ""}${busy ? ", busy" : ""}`}>Store 1</button>
                  <button type="button" disabled={busy || selRoom < 1} onClick={() => store(bagItem.uid, true)}
                    aria-label={`Store all ${name}, ${n} carried${selRoom < 1 ? ", no room in this chest" : ""}${busy ? ", busy" : ""}`}>Store all{n > 1 ? ` (${n})` : ""}</button>
                  {selRoom < 1 && <em>No room in this chest ({stock.length}/{chest.slots} slots).</em>}
                </>
              ) : <em>Key items and heirlooms stay with you.</em>)}
              {chestItem && (
                <>
                  <button type="button" disabled={busy} onClick={() => take(chestItem.id, chestItem.mod, false)}
                    aria-label={`Take 1 ${name}, ${n} stored${busy ? ", busy" : ""}`}>Take 1</button>
                  <button type="button" disabled={busy} onClick={() => take(chestItem.id, chestItem.mod, true)}
                    aria-label={`Take all ${name}, ${n} stored${busy ? ", busy" : ""}`}>Take all{n > 1 ? ` (${n})` : ""}</button>
                </>
              )}
            </>
          ) : <em>Pick a slot, then store or take it. Drag a stack across, or shift-click, to move all of it.</em>}
        </div>

        <p className="vm-store-news" role="status" key={hud.toastId}>{news}</p>
        <section className="vm-store-hot" aria-label="Hotbar">
          <h3>Hotbar <span className="vm-store-count">{hud.hotbar.slots.filter((s) => s.id).length}/{hud.hotbar.slots.length}</span></h3>
          <div className="vm-store-hotrow" role="group" aria-label="Hotbar slots">
            {hud.hotbar.slots.map((s, i) => (
              <button key={i} type="button"
                className={`vm-store-slot vm-store-hotslot${s.id ? "" : " is-free"}${hotSlotOf === i ? " on" : ""}`}
                disabled={!hotPick && !s.id}
                aria-label={hotPick
                  ? (hotSlotOf === i ? `Take ${hotPick.name} off hotbar slot ${i + 1}` : `Put ${hotPick.name} in hotbar slot ${i + 1}${s.id ? ` (now ${s.name})` : ""}`)
                  : s.id ? `Take ${s.name} off hotbar slot ${i + 1}` : `Empty hotbar slot ${i + 1}`}
                title={s.id ? s.name : `Slot ${i + 1}`} onClick={() => hotTap(i)}>
                <span className="vm-store-key">{hotbarKey(i)}</span>
                {s.id && <ItemIcon id={s.id} size={30} />}
                {s.count > 1 && <b>{s.count}</b>}
              </button>
            ))}
          </div>
          <small className="vm-sub">{hotPick
            ? `Tap a slot to put ${hotPick.name} there${hotSlotOf >= 0 ? `, or slot ${hotSlotOf + 1} to take it off` : ""}.`
            : bagItem ? "Only weapons, tools and consumables go on the hotbar."
            : "Pick a weapon, tool or consumable in your backpack, then tap a slot. Tap a filled slot to take it off; the item stays in your backpack."}</small>
        </section>

      </section>
    </div>
  );
}
