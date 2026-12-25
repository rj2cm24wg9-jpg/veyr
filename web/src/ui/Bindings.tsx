import { useState } from "react";
import { actions, BINDINGS, bindingIssue, codes, keyLabel, restoreIssue, saveBindings, type Binding, type Overrides } from "../game/bindings";
import { bindingChangeLabel, bindingCustomMark, bindingIsCustom, bindingKeyTitle } from "./bindingsCustom";
import { bindingCancelTitle, bindingDefaultsTitle, bindingResetTitle } from "./bindingsResetTitle";

const groups = [...new Set(actions.map(action => BINDINGS[action][0]))];
const grouped = groups.map(group => [group, actions.filter(action => BINDINGS[action][0] === group)] as const);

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
  const noCustoms = Object.keys(custom).length === 0;

  return <details className="vm-bindings" onToggle={event => { if (!event.currentTarget.open) { setEditing(null); setMessage(""); } }}>
    <summary>Keyboard bindings</summary>
    <p>Select an action, then press a key. Escape or Cancel stops. Rebinding needs a physical keyboard.</p>
    {grouped.map(([group, groupActions]) => <fieldset key={group}>
      <legend>{group}</legend>
      {groupActions.map(action => {
        const [, name, defaultCodes] = BINDINGS[action];
        const keys = codes(action, custom).map(keyLabel);
        const defaults = defaultCodes.map(keyLabel);
        const isEditing = editing === action;
        const rebound = bindingIsCustom(custom[action]);
        const mark = bindingCustomMark(rebound);
        return <div className="vm-binding-row" key={action}>
          <span>{name}</span>
          <button type="button" className="vm-mbtn small" title={bindingKeyTitle(defaults, rebound)} aria-label={isEditing ? `Press a key for ${name}, or Escape to cancel` : bindingChangeLabel(name, keys, rebound)}
            onClick={() => { setEditing(action); setMessage(""); }}
            onBlur={() => setEditing(current => current === action ? null : current)}
            onKeyDown={event => {
              if (!isEditing) return;
              event.preventDefault();
              event.stopPropagation();
              if (event.repeat) return;
              if (event.code === "Escape") { setEditing(null); setMessage(""); return; }
              const issue = event.ctrlKey || event.altKey || event.metaKey
                ? "Use a single key, not a shortcut." : bindingIssue(action, event.code, custom);
              if (issue) { setMessage(issue); return; }
              update({ ...custom, [action]: event.code });
              setEditing(null);
              setMessage(`${name} set to ${keyLabel(event.code)}.`);
            }}>
            {isEditing ? "Press a key…" : keys.join(" / ")}
            {!isEditing && mark ? <small>{mark}</small> : null}
          </button>
          {custom[action] && !isEditing && <button type="button" className="vm-mbtn small vm-binding-reset"
            title={bindingResetTitle(name, defaults)}
            aria-label={`Reset ${name} to ${defaults.join(" or ")}`}
            onClick={() => {
              const issue = restoreIssue(action, custom);
              if (issue) { setMessage(`${name} cannot go back to its default yet: ${issue}`); return; }
              const next = { ...custom };
              delete next[action];
              update(next);
              setMessage(`${name} reset to ${defaults.join(" / ")}.`);
            }}>Reset</button>}
          {isEditing && <button type="button" className="vm-mbtn small vm-binding-cancel" title={bindingCancelTitle(name)} aria-label={`Cancel changing ${name}`}
            onPointerDown={event => event.preventDefault()}
            onClick={() => { setEditing(null); setMessage(""); }}>Cancel</button>}
        </div>;
      })}
    </fieldset>)}
    <p>Fixed shortcuts: 1–9 and 0 select hotbar slots, Esc pauses or closes, and R locks a target (or swaps weapons when enabled). Drag to look; the mouse wheel cycles slots or targets.</p>
    <button type="button" className="vm-mbtn small" disabled={noCustoms} title={bindingDefaultsTitle(noCustoms)} aria-label={noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults"} onClick={() => {
      update({}); setEditing(null); setMessage("Default bindings restored.");
    }}>Reset to defaults</button>
    <p role="status">{message}</p>
  </details>;
}
