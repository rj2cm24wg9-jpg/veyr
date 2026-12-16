import { useEffect, useState } from "react";
import type { GameApi, Hud } from "../game/Game";
import { ItemIcon } from "./icons";

function useMedia(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/** Item hotbar: 8 numbered slots over the inventory. Click (or keys 1-8 / mouse wheel) to select; weapons and tools equip, consumables use on a second press. Each slot shows its item icon, count and key number; consumables carry a green dot, and the selected item briefly appears in a name label above or below the bar. */
export function Hotbar({ api, hud }: { api: GameApi; hud: Hud }) {
  const bar = hud.hotbar;
  const selectedSlot = bar?.slots[bar.selected];
  const selectedId = selectedSlot?.id ?? "";
  const selectionKey = `${bar?.selected ?? -1}:${selectedId}`;
  const [visible, setVisible] = useState(false);
  const docked = useMedia("(pointer: coarse), (max-width: 720px)");
  const touch = useMedia("(pointer: coarse)");
  useEffect(() => {
    if (!selectedId) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 2500);
    return () => window.clearTimeout(timer);
  }, [selectionKey]);
  if (!bar || !bar.slots.some((s) => s.id)) return null;
  return (
    <div className="vm-hotbar" role="toolbar" aria-label="Hotbar">
      {bar.slots.map((s, i) => (
        <button key={i} type="button"
          className={`vm-hot-slot${s.selected ? " is-selected" : ""}${s.equipped ? " is-equipped" : ""}${!s.id ? " is-empty" : ""}${s.kind === "consumable" ? " is-consumable" : ""}`}
          aria-label={s.id ? `${s.name}${s.count > 1 ? ` ×${s.count}` : ""} (slot ${i + 1})${s.selected && s.kind === "consumable" ? " — press again to use" : ""}` : `Empty slot ${i + 1}`}
          aria-pressed={s.selected} title={s.id ? s.name : `Slot ${i + 1}`}
          onClick={() => api.hotbarSelect(i)}>
          <span className="vm-hot-key">{i + 1}</span>
          {s.id ? (
            <>
              <span className="vm-hot-icon"><ItemIcon id={s.id} size={30} /></span>
              <span className="vm-hot-name">{s.name}</span>
              {s.count > 1 && <span className="vm-hot-count">×{s.count}</span>}
            </>
          ) : null}
        </button>
      ))}
      {selectedSlot?.id && (
        <div className="vm-hot-label" aria-hidden="true" style={{
          position: "absolute",
          left: "50%",
          transform: docked ? "translate(-50%, -50%)" : "translateX(-50%)",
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
          opacity: visible ? 1 : 0,
          ...(docked ? { top: "50%" } : { bottom: "calc(100% + 6px)" }),
        }}>
          {selectedSlot.name}
          {selectedSlot.kind === "consumable" && (
            <>
              {" · "}
              <span style={{ color: "#b7cd8e" }}>
                {touch ? "Tap again to use" : `Press ${bar.selected + 1} again to use`}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
