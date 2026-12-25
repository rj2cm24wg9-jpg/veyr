import { useState } from "react";
import { saveSubLook, showSubLook, subLook, type SubLook, type SubSize } from "./subtitleLook";

const SIZES: [SubSize, string][] = [["s", "Small"], ["m", "Medium"], ["l", "Large"]];

/** Settings > Subtitles, on the television only. Plain buttons, so the controller walks them like any other setting. */
export function SubtitleSettings() {
  const [look, setLook] = useState(subLook);
  if (document.documentElement.dataset.platform !== "xbox") return null;
  const change = (c: Partial<SubLook>) => {
    const next = saveSubLook(c);
    showSubLook(next, document.documentElement.dataset);
    setLook(next);
  };
  const choice = (label: string, options: [string, boolean, Partial<SubLook>][]) => (
    <div className="vm-seg" role="group" aria-label={label}>
      {options.map(([name, on, c]) => (
        <button key={name} className={on ? "on" : ""} aria-pressed={on} onClick={() => change(c)}>{name}</button>
      ))}
    </div>
  );
  return (
    <div className="vm-field">
      <label>Subtitles</label>
      {choice("Subtitle size", SIZES.map(([s, name]) => [name, look.size === s, { size: s }]))}
      {choice("Dark background behind subtitles", [["Background on", look.plate, { plate: true }], ["Background off", !look.plate, { plate: false }]])}
      <div className="vm-sub-sample" aria-hidden="true"><p>Mind the sparks.</p></div>
    </div>
  );
}
