import { useState } from "react";
import { cuesOn, saveCuesOn, saveSubLook, showSubLook, subLook, type SubLook, type SubSize } from "./subtitleLook";

const SIZES: [SubSize, string][] = [["s", "Small"], ["m", "Medium"], ["l", "Large"]];

/** Settings > Subtitles, on the television only. Plain buttons, so the controller walks them like any other setting. */
export function SubtitleSettings() {
  const [look, setLook] = useState(subLook);
  const [cues, setCues] = useState(cuesOn);
  if (document.documentElement.dataset.platform !== "xbox") return null;
  const change = (c: Partial<SubLook>) => {
    const next = saveSubLook(c);
    showSubLook(next, document.documentElement.dataset);
    setLook(next);
  };
  const turnCues = (on: boolean) => {
    saveCuesOn(on);
    if (!on) for (const line of document.querySelectorAll(".vm-cues p")) line.remove();
    setCues(on);
  };
  const choice = (label: string, options: [string, boolean, () => void][]) => (
    <div className="vm-seg" role="group" aria-label={label}>
      {options.map(([name, on, pick]) => (
        <button key={name} className={on ? "on" : ""} aria-pressed={on} onClick={pick}>{name}</button>
      ))}
    </div>
  );
  return (
    <div className="vm-field">
      <label>Subtitles</label>
      {choice("Subtitle size", SIZES.map(([s, name]) => [name, look.size === s, () => change({ size: s })]))}
      {choice("Dark background behind subtitles", [["Background on", look.plate, () => change({ plate: true })], ["Background off", !look.plate, () => change({ plate: false })]])}
      {choice("Sound captions", [["Sound captions on", cues, () => turnCues(true)], ["Sound captions off", !cues, () => turnCues(false)]])}
      <div className="vm-sub-sample" aria-hidden="true"><p>Mind the sparks.</p></div>
    </div>
  );
}
