import { useEffect, useLayoutEffect } from "react";
import type { Hud } from "../game/Game";
import { guardLine, heroGuard, noteHealth } from "../game/combat/hero-guard";
import { type Box, keepClear } from "../game/systems/combat/struck";
import { RIPOSTE_WINDOW } from "../game/systems/combat/riposte";
import "./guard-read.css";

/** What the fight's own words and numbers may not cross. */
const KEEP = ".vm-vitals, .vm-topright, .vm-compass, .vm-tracker, .vm-place, .vm-boss, .vm-minimap-button, .vm-toast, .vm-banner > *, .vm-guard-read, .vm-tip, .vm-prompt, .vm-lock, .vm-block, .vm-attack, .vm-dodge, .vm-stick, .vm-eye, .vm-home-toggle, .vm-hot-slot:not(.is-empty)";
function keepHud() {
  const boxes: Box[] = [];
  for (const e of document.querySelectorAll(KEEP)) {
    const r = e.getBoundingClientRect();
    // a little air: a word swells by a tenth as it lands, and a blow you took is in larger type
    if (r.width && getComputedStyle(e).visibility !== "hidden") boxes.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width + 4, h: r.height + 12 });
  }
  keepClear(boxes);
  // a quest's count that found no room over the fight: the plaque says it instead
  for (const e of document.querySelectorAll<HTMLElement>(".vm-float-info")) {
    if (e.style.visibility || !/ \d+\/\d+$/.test(e.textContent ?? "") || e.getBoundingClientRect().top < innerHeight) continue;
    e.style.visibility = "hidden"; // said once
    tally.text = e.textContent!;
    tally.at = heroGuard.clock;
  }
}
/** The last such count, and when; `TALLIED` seconds is as long as the word itself would have stood. */
const tally = { text: "", at: -9 };
const TALLIED = 1.6;

/** The parry loop in words, under the fight: strike now, what the riposte did, how far Still Hand has come. Drawn anew with each HUD snapshot. */
export function GuardRead({ hud }: { hud: Hud }) {
  heroGuard.stamina = hud.stam / (hud.maxStam || 1);
  noteHealth(hud.hp);
  useLayoutEffect(keepHud); // ten times a second, with the HUD's own snapshot
  useEffect(() => () => keepClear([]), []);
  const line = guardLine(heroGuard, RIPOSTE_WINDOW);
  // a blow is in the air: the stylesheet makes whatever would lie over its star or cross step back
  const cue = heroGuard.clock - heroGuard.call.at < 0.12 && <i className="vm-cue-live" hidden />;
  const since = heroGuard.clock - tally.at, count = since >= 0 && since < TALLIED && <em>{tally.text}</em>;
  if (!line) return count ? <>{cue}<div className="vm-guard-read is-count" role="status">{count}</div></> : cue || null;
  return (<>
    {cue}
    <div className={`vm-guard-read is-${line.tone}${(hud.prompt?.length ?? 0) > 13 ? " by-long-prompt" : ""}`} role="status">
      <strong>{line.title}</strong>
      {line.tone !== "miss" && <i><b style={{ transform: `scaleX(${line.fill.toFixed(3)})` }} /></i>}
      {count || <span>{line.note}</span>}
    </div>
  </>);
}
