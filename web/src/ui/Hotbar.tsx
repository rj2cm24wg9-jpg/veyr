import type { GameApi, Hud } from "../game/Game";
import { ItemIcon } from "./icons";

/** Item hotbar: 8 numbered slots over the inventory. Click (or keys 1-8 / mouse wheel) to select; weapons and tools equip, consumables use on a second press. Each slot shows its item icon, count and key number; consumables carry a green dot so they read apart from weapons at a glance. */
export function Hotbar({ api, hud }: { api: GameApi; hud: Hud }) {
  const bar = hud.hotbar;
  if (!bar || !bar.slots.some((s) => s.id)) return null;
  return (
    <div className="vm-hotbar" role="toolbar" aria-label="Hotbar">
      {bar.slots.map((s, i) => (
        <button key={i} type="button"
          className={`vm-hot-slot${s.selected ? " is-selected" : ""}${s.equipped ? " is-equipped" : ""}${!s.id ? " is-empty" : ""}${s.kind === "consumable" ? " is-consumable" : ""}`}
          aria-label={s.id ? `${s.name}${s.count > 1 ? ` ×${s.count}` : ""} (slot ${i + 1})` : `Empty slot ${i + 1}`}
          aria-pressed={s.selected} title={s.id ? s.name : `Slot ${i + 1}`}
          onClick={() => api.hotbarSelect(i)}>
          <span className="vm-hot-key">{i + 1}</span>
          {s.id ? (
            <>
              <span className="vm-hot-icon"><ItemIcon id={s.id} size={30} /></span>
              <span className="vm-hot-name">{s.name}</span>
              {s.count > 1 && <span className="vm-hot-count">×{s.count}</span>}
            </>
          ) : <span className="vm-hot-name">—</span>}
        </button>
      ))}
    </div>
  );
}
