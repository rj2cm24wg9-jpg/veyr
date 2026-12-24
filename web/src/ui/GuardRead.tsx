import type { Hud } from "../game/Game";
import { guardLine, heroGuard, noteHealth } from "../game/combat/hero-guard";
import { RIPOSTE_WINDOW } from "../game/systems/combat/riposte";
import "./guard-read.css";

/** The parry loop in words, under the fight: strike now, what the riposte did, how far Still Hand has come. Drawn anew with each HUD snapshot. */
export function GuardRead({ hud }: { hud: Hud }) {
  heroGuard.stamina = hud.stam / (hud.maxStam || 1);
  noteHealth(hud.hp);
  const line = guardLine(heroGuard, RIPOSTE_WINDOW);
  // a blow is in the air: the stylesheet makes whatever would lie over its star or cross step back
  const cue = heroGuard.clock - heroGuard.call.at < 0.12 && <i className="vm-cue-live" hidden />;
  if (!line) return cue || null;
  return (<>
    {cue}
    <div className={`vm-guard-read is-${line.tone}${(hud.prompt?.length ?? 0) > 13 ? " by-long-prompt" : ""}`} role="status">
      <strong>{line.title}</strong>
      {line.tone !== "miss" && <i><b style={{ transform: `scaleX(${line.fill.toFixed(3)})` }} /></i>}
      <span>{line.note}</span>
    </div>
  </>);
}
