import { useState } from "react";
import { actions, BINDINGS, bindingIssue, codes, keyLabel, restoreIssue, saveBindings, type Binding, type Overrides } from "../game/bindings";

const groups = [...new Set(actions.map(action => BINDINGS[action][0]))];

export function Bindings() {
  const [editing, setEditing] = useState<Binding | null>(null);
  const [message, setMessage] = useState("");
  const [custom, setCustom] = useState<Overrides>(() => Object.fromEntries(actions.flatMap(action => {
    const current = codes(action);
    return current === BINDINGS[action][2] ? [] : [[action, current[0]]];
  })));
  const update = (next: typeof custom) => {
    saveBindings(next);
    setCustom(next);
  };

  return <details className="vm-bindings" onToggle={event => { if (!event.currentTarget.open) { setEditing(null); setMessage(""); } }}>
    <summary>Keyboard bindings</summary>
    <p>Select an action, then press a key. Escape or Cancel stops. Rebinding needs a physical keyboard.</p>
    {groups.map(group => <fieldset key={group}>
      <legend>{group}</legend>
      {actions.filter(action => BINDINGS[action][0] === group).map(action =>
        <div className="vm-binding-row" key={action}>
          <span>{BINDINGS[action][1]}</span>
          <button type="button" className="vm-mbtn small" aria-label={editing === action ? `Press a key for ${BINDINGS[action][1]}, or Escape to cancel` : `Change ${BINDINGS[action][1]}: ${codes(action, custom).map(keyLabel).join(" or ")}`}
            onClick={() => { setEditing(action); setMessage(""); }}
            onBlur={() => setEditing(current => current === action ? null : current)}
            onKeyDown={event => {
              if (editing !== action) return;
              event.preventDefault();
              event.stopPropagation();
              if (event.repeat) return;
              if (event.code === "Escape") { setEditing(null); setMessage(""); return; }
              const issue = event.ctrlKey || event.altKey || event.metaKey
                ? "Use a single key, not a shortcut." : bindingIssue(action, event.code, custom);
              if (issue) { setMessage(issue); return; }
              update({ ...custom, [action]: event.code });
              setEditing(null);
              setMessage(`${BINDINGS[action][1]} set to ${keyLabel(event.code)}.`);
            }}>
            {editing === action ? "Press a key…" : codes(action, custom).map(keyLabel).join(" / ")}
          </button>
          {custom[action] && editing !== action && <button type="button" className="vm-mbtn small vm-binding-reset"
            aria-label={`Reset ${BINDINGS[action][1]} to ${BINDINGS[action][2].map(keyLabel).join(" or ")}`}
            onClick={() => {
              const issue = restoreIssue(action, custom);
              if (issue) { setMessage(`${BINDINGS[action][1]} cannot go back to its default yet: ${issue}`); return; }
              const next = { ...custom };
              delete next[action];
              update(next);
              setMessage(`${BINDINGS[action][1]} reset to ${BINDINGS[action][2].map(keyLabel).join(" / ")}.`);
            }}>Reset</button>}
          {editing === action && <button type="button" className="vm-mbtn small vm-binding-cancel" aria-label={`Cancel changing ${BINDINGS[action][1]}`}
            onPointerDown={event => event.preventDefault()}
            onClick={() => { setEditing(null); setMessage(""); }}>Cancel</button>}
        </div>)}
    </fieldset>)}
    <p>Fixed shortcuts: 1–9 and 0 select hotbar slots, Esc pauses or closes, and R locks a target (or swaps weapons when enabled). Drag to look; the mouse wheel cycles slots or targets.</p>
    <button type="button" className="vm-mbtn small" disabled={Object.keys(custom).length === 0} aria-label={Object.keys(custom).length === 0 ? "Reset to defaults, no custom bindings" : "Reset to defaults"} onClick={() => {
      update({}); setEditing(null); setMessage("Default bindings restored.");
    }}>Reset to defaults</button>
    <p role="status">{message}</p>
  </details>;
}
