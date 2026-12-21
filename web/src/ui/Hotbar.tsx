import { useEffect, useState } from "react";
import { REF_LAYOUT, useMedia } from "./useMedia";
import type { GameApi, Hud } from "../game/Game";
import { ItemIcon } from "./icons";
import { hotbarKey } from "./hotbarKey";

/** Item hotbar: 10 numbered slots (1-9, then 0) over the inventory. Click (or the number keys / mouse wheel) to select; weapons and tools equip, consumables use on a second press. Each slot shows its item icon, count and key number; consumables carry a green dot, and the selected item briefly appears in a name label above or below the bar. */
export function Hotbar({ api, hud }: { api: GameApi; hud: Hud }) {
  const bar = hud.hotbar;
  const selected = bar?.selected ?? -1;
  const slots = bar?.slots ?? [];
  const selectedSlot = slots[selected];
  const selectedId = selectedSlot?.id ?? "";
  const selectedName = selectedSlot?.name ?? "";
  const selectedConsumable = selectedSlot?.kind === "consumable";
  const selectionKey = `${selected}:${selectedId}`;
  const [visible, setVisible] = useState(!!selectedId);
  const [prevKey, setPrevKey] = useState(selectionKey);
  // Reset visibility during render, not in an effect, so the new
  // name is announced by the live region in the same commit and
  // the faded label can leave the accessibility tree.
  if (prevKey !== selectionKey) {
    setPrevKey(selectionKey);
    setVisible(!!selectedId);
  }
  const top = useMedia("(pointer: coarse), (max-width: 720px)");
  const ref = useMedia(REF_LAYOUT);
  /** the bar sits along the top on phones, so its name label hangs over the bar instead of above it */
  const docked = top && !ref;
  const touch = useMedia("(pointer: coarse)");
  const useHint = touch ? "Tap again to use" : `Press ${hotbarKey(selected)} again to use`;
  const labelTransform = docked ? "translate(-50%, -50%)" : "translateX(-50%)";
  const labelOpacity = visible ? 1 : 0;
  useEffect(() => {
    if (!selectedId) return;
    const timer = window.setTimeout(() => setVisible(false), 2500);
    return () => window.clearTimeout(timer);
  }, [selectionKey]);
  if (!bar || !slots.some((s) => s.id)) return null;
  return (
    <div className="vm-hotbar" role="toolbar" aria-label="Hotbar">
      {slots.map((s, i) => {
        const k = hotbarKey(i);
        const { id, name, count, selected: slotSelected, equipped, kind } = s;
        const isConsumable = kind === "consumable";
        const many = count > 1;
        const filled = !!id;
        const slotClass = ["vm-hot-slot", slotSelected && "is-selected", equipped && "is-equipped", !filled && "is-empty", isConsumable && "is-consumable"].filter(Boolean).join(" ");
        const countText = `×${count}`;
        const slotLabel = filled ? `${name}${many ? ` ${countText}` : ""}${equipped ? ", equipped" : ""}${isConsumable ? ", consumable" : ""} (slot ${k})${slotSelected && isConsumable ? " — press again to use" : ""}` : `Empty slot ${k}`;
        const slotTitle = filled ? name : `Slot ${k}`;
        return (
        <button key={i} type="button" disabled={!filled}
          className={slotClass}
          aria-label={slotLabel}
          aria-pressed={slotSelected} title={slotTitle}
          onClick={() => api.hotbarSelect(i)}>
          <span className="vm-hot-key">{k}</span>
          {filled ? (
            <>
              <span className="vm-hot-icon"><ItemIcon id={id} size={30} /></span>
              <span className="vm-hot-name">{name}</span>
              {many && <span className="vm-hot-count">{countText}</span>}
            </>
          ) : null}
        </button>
        );
      })}
      {selectedId && (
        <div className="vm-hot-label" role="status" aria-hidden={!visible} style={{
          position: "absolute",
          left: "50%",
          transform: labelTransform,
          whiteSpace: "nowrap",
          pointerEvents: "none",
          zIndex: 1,
          padding: "3px 10px",
          color: "#f0e2c1",
          background: "#211b16e0",
          border: "1px solid #725a39",
          borderRadius: "var(--r-md-l)",
          fontSize: "var(--fs-caption)",
          transition: "opacity .25s",
          opacity: labelOpacity,
          ...(docked ? { top: "50%" } : { bottom: "calc(100% + 6px)" }),
        }}>
          {selectedName}
          {selectedConsumable && (
            <>
              {" · "}
              <span style={{ color: "#b7cd8e" }}>
                {useHint}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
