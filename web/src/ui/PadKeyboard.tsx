import { useEffect, useState } from "react";
import { typeInto } from "../input/padMenu";
import { PadButton } from "./PadGlyph";
import { oskLimitLabel } from "./oskLimitLabel";

const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl'", "zxcvbnm-._"];

/** Letters for the controller, so naming a character or entering a world code needs no other keyboard. */
export function PadKeyboard({ field, close }: { field: HTMLInputElement; close: () => void }) {
  const [text, setText] = useState(field.value);
  const [caps, setCaps] = useState(!field.value);
  const label = field.labels?.[0]?.textContent || field.closest(".vm-field")?.querySelector("label")?.textContent || field.placeholder || "Text";
  const limit = oskLimitLabel(text.length, field.maxLength);
  const put = (next: string) => {
    if (field.maxLength > 0 && next.length > field.maxLength) return;
    typeInto(field, next);
    setText(field.value);
  };
  // the screen beneath may close (a realm answering late): the letters have nowhere to go then
  useEffect(() => {
    const t = setInterval(() => { if (!field.isConnected) close(); }, 300);
    return () => clearInterval(t);
  }, [field, close]);
  return (
    <div className="vm-osk" role="dialog" aria-modal="true" aria-label={limit ? `Keyboard: ${label}, ${limit}` : `Keyboard: ${label}`}>
      <div className="vm-osk-card">
        <label>
          {label}
          {limit && (
            <span className="vm-gold">
              <span aria-hidden="true"> · </span>
              <span role="status">{limit}</span>
            </span>
          )}
        </label>
        <output className="vm-osk-text" aria-live="polite">{text}<i aria-hidden="true" /></output>
        {ROWS.map((row) => (
          <div className="vm-osk-row" key={row}>
            {[...row].map((c) => {
              const k = caps ? c.toUpperCase() : c;
              return <button key={c} type="button" className="vm-osk-key" onClick={() => { put(text + k); setCaps(false); }}>{k}</button>;
            })}
          </div>
        ))}
        <div className="vm-osk-row">
          <button type="button" className="vm-osk-key is-wide" aria-pressed={caps} onClick={() => setCaps(!caps)}>Capitals</button>
          <button type="button" className="vm-osk-key is-wide" data-pad-y="" onClick={() => { put(text + " "); setCaps(true); }}>Space <PadButton code={3} /></button>
          <button type="button" className="vm-osk-key is-wide" data-pad-x="" onClick={() => put(text.slice(0, -1))}>Delete <PadButton code={2} /></button>
          <button type="button" className="vm-osk-key is-wide is-done" aria-label="Close keyboard" onClick={close}>Done <PadButton code={1} /></button>
        </div>
      </div>
    </div>
  );
}
