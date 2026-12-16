import { memo, useMemo } from "react";
import { Hammer } from "lucide-react";
import type { GameApi, Hud } from "../../game/Game";
import { Glyph, ItemIcon } from "../icons";
import { pressProps } from "./Controls";

type Slot = Hud["hotbar"]["slots"][number];

/**
 * Hotbar: only the filled slots, as icon tiles. The selected one is raised and named above the bar.
 * Tap (or keys 1-8, or the wheel) to select; weapons and tools equip, consumables use on a second press.
 * On narrow landscape screens the bar folds to one tile with arrows (hud.css).
 */
export const Hotbar = memo(function Hotbar({ api, slots, selected }: { api: GameApi; slots: Slot[]; selected: number }) {
  const filled = useMemo(() => slots.map((s, i) => ({ ...s, i })).filter((s) => s.id), [slots]);
  if (!filled.length) return null;
  const shown = filled.find((s) => s.i === selected) ?? filled[0];
  const use = shown.kind === "consumable";
  return (
    <div className="vm-rail" role="toolbar" aria-label="Hotbar">
      <div className="vm-rail-label" aria-live="polite" key={shown.i + shown.id}>
        <b>{shown.name}</b>
        {shown.count > 1 && <span>×{shown.count}</span>}
        {use && shown.i === selected && <em>tap again to use</em>}
      </div>
      <div className="vm-rail-row">
        {filled.length > 1 && (
          <button type="button" className="vm-rail-step" onClick={() => api.hotbarCycle(-1)} aria-label="Previous item">
            <i className="vm-arrow left" />
          </button>
        )}
        {filled.map((s) => (
          <button
            key={s.i}
            type="button"
            className={`vm-hot-slot${s.selected ? " is-selected" : ""}${s.equipped ? " is-equipped" : ""}${s === shown ? " is-shown" : ""}`}
            aria-label={`${s.name}${s.count > 1 ? ` ×${s.count}` : ""} (slot ${s.i + 1})`}
            aria-pressed={s.selected}
            title={s.name}
            onClick={() => api.hotbarSelect(s.i)}
          >
            <span className="vm-hot-key">{s.i + 1}</span>
            <ItemIcon id={s.id} size={30} />
            {s.count > 1 && <span className="vm-hot-count">{s.count}</span>}
          </button>
        ))}
        {filled.length > 1 && (
          <button type="button" className="vm-rail-step" onClick={() => api.hotbarCycle(1)} aria-label="Next item">
            <i className="vm-arrow right" />
          </button>
        )}
      </div>
    </div>
  );
});

/** The pill that appears beside whatever can be used: talk, gather, enter, open. One tap, or its key. */
export const Prompt = memo(function Prompt({ api, text, pad, touch }: { api: GameApi; text: string; pad: boolean; touch: boolean }) {
  const icon = text.startsWith("Talk") ? "speak" : text.startsWith("Gather") ? "gather" : /Enter|Leave|Out|door|Gate/i.test(text) ? "door" : "hand";
  return (
    <button type="button" className="vm-btn vm-prompt" key={text} {...pressProps(api, "interact")}>
      <Glyph name={icon as "hand"} size={20} />
      <span>{text}</span>
      {!touch && <kbd className="vm-key vm-key-inline">{pad ? "A" : "E"}</kbd>}
    </button>
  );
});

/** The way into build mode, parked beside the hotbar. */
export const BuildEntry = memo(function BuildEntry({ api, pad }: { api: GameApi; pad: boolean }) {
  return (
    <button type="button" className="vm-build-entry" onClick={() => api.build("toggle")} aria-label={`Homestead (${pad ? "L3" : "B"})`} title={`Homestead (${pad ? "L3" : "B"})`}>
      <Hammer size={18} aria-hidden="true" />
    </button>
  );
});
