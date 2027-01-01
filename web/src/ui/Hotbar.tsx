import { memo, useEffect, useState } from "react";
import { REF_LAYOUT, useMedia } from "./useMedia";
import type { GameApi, Hud } from "../game/Game";
import { ItemIcon } from "./icons";
import { actionLabel } from "./PadGlyph";
import { GuardRead } from "./GuardRead";
import { hotbarKey } from "./hotbarKey";
import { hotbarCount } from "./hotbarCount";
import { hotbarSlotTitle } from "./hotbarSlotTitle";
import { hotbarPadHint } from "./hotbarPadHint";

type Slot = Hud["hotbar"]["slots"][number];
/** The snapshot makes every slot anew, so a slot is drawn again only when something in it is not what it was. */
const HotSlot = memo(function HotSlot({ s, i, api }: { s: Slot; i: number; api: GameApi }) {
  const k = hotbarKey(i);
  const count = hotbarCount(s);
  return (
    <button type="button" disabled={!s.id}
      className={`vm-hot-slot${s.selected ? " is-selected" : ""}${s.equipped ? " is-equipped" : ""}${!s.id ? " is-empty" : ""}${s.kind === "consumable" ? " is-consumable" : ""}`}
      aria-label={s.id ? `${s.name}${count.phrase}${s.equipped ? ", equipped" : ""}${s.kind === "consumable" ? ", consumable" : ""} (slot ${k})${s.selected && s.kind === "consumable" ? " — press again to use" : ""}` : `Empty slot ${k}`}
      aria-pressed={s.selected} title={s.id ? hotbarSlotTitle(s) : `Slot ${k}`}
      onClick={() => api.hotbarSelect(i)}>
      <span className="vm-hot-key">{k}</span>
      {s.id ? (
        <>
          <span className="vm-hot-icon"><ItemIcon id={s.id} size={30} /></span>
          <span className="vm-hot-name">{s.name}</span>
          {count.text && <span className={`vm-hot-count${count.last ? " is-last" : ""}`}>{count.text}</span>}
        </>
      ) : null}
    </button>
  );
}, (a, b) => a.api === b.api && a.i === b.i && (Object.keys(a.s) as (keyof Slot)[]).every((k) => a.s[k] === b.s[k]));

/** Item hotbar: 10 numbered slots (1-9, then 0) over the inventory. Click (or the number keys / mouse wheel) to select; weapons and tools equip, consumables use on a second press. Each slot shows its item icon, count and key number; a last consumable shows ×1 and titles it as the last one, consumables carry a green dot, and the selected item briefly appears in a name label above or below the bar. On a controller that label names the buttons that switch items and, for a consumable, the button that uses it. */
export function Hotbar({ api, hud }: { api: GameApi; hud: Hud }) {
  const bar = hud.hotbar;
  const selected = bar?.selected ?? -1;
  const selectedSlot = bar?.slots[selected];
  const selectedId = selectedSlot?.id ?? "";
  const selectionKey = `${selected}:${selectedId}`;
  const [visible, setVisible] = useState(false);
  const top = useMedia("(pointer: coarse), (max-width: 720px)");
  const ref = useMedia(REF_LAYOUT);
  /** a phone held sideways has the bar along its foot (phoneHud.css), with room above it for the label */
  const sideways = useMedia("(orientation: landscape) and (max-height: 460px) and (min-width: 601px)");
  /** otherwise the bar sits along the top on phones, so its name label hangs over the bar instead of above it */
  const docked = top && !ref && !sideways;
  const touch = useMedia("(pointer: coarse)");
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    if (!selectedId) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 2500);
    return () => window.clearTimeout(timer);
  }, [selectionKey]);
  useEffect(() => {
    if (!hud.pad) {
      setNotice(false);
      return;
    }
    // the same notice button pad play gives the use press, which is not on the hud
    const look = () => {
      const next = !!document.querySelector(".vm-nb-cluster .vm-prompt");
      setNotice((prev) => (prev === next ? prev : next));
    };
    look();
    const timer = window.setInterval(look, 150);
    return () => window.clearInterval(timer);
  }, [hud.pad]);
  if (!bar || !bar.slots.some((s) => s.id)) return <GuardRead hud={hud} />;
  const padLine = hud.pad
    ? hotbarPadHint({
        previous: actionLabel("hotPrevious"),
        next: actionLabel("hotNext"),
        use: actionLabel("interact"),
        filled: bar.slots.filter((s) => s.id).length,
        selected,
        kind: selectedSlot?.kind ?? "",
        prompt: !!hud.prompt || notice,
        menu: !!hud.earth?.open,
      })
    : "";
  return (<>
    <GuardRead hud={hud} />
    <div className="vm-hotbar" role="toolbar" aria-label="Hotbar">
      {bar.slots.map((s, i) => <HotSlot key={i} s={s} i={i} api={api} />)}
      {selectedSlot?.id && (
        <div className="vm-hot-label" role="status" style={{
          position: "absolute",
          left: "50%",
          transform: docked ? "translate(-50%, -50%)" : "translateX(-50%)",
          whiteSpace: "nowrap",
          pointerEvents: "none",
          zIndex: 1,
          padding: "3px 10px",
          color: "var(--bone)",
          background: "var(--sk-solid)",
          border: "1px solid var(--sk-line)",
          borderRadius: "var(--r-sm)",
          fontSize: "var(--fs-caption)",
          transition: "opacity .25s",
          opacity: visible ? 1 : 0,
          ...(docked ? { top: "50%" } : { bottom: "calc(100% + 6px)" }),
        }}>
          {selectedSlot.name}
          {hud.pad
            ? padLine && (
              <>
                {" · "}
                <span style={{ color: "#b7cd8e" }}>{padLine}</span>
              </>
            )
            : selectedSlot.kind === "consumable" && (
              <>
                {" · "}
                <span style={{ color: "#b7cd8e" }}>
                  {touch ? "Tap again to use" : `Press ${hotbarKey(selected)} again to use`}
                </span>
              </>
            )}
        </div>
      )}
    </div>
  </>);
}
