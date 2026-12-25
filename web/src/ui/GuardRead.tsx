import { useEffect, useLayoutEffect } from "react";
import type { Hud } from "../game/Game";
import { guardLine, heroGuard, lightFor, noteBounty, noteHealth, noteSpoil, spoilsLine } from "../game/combat/hero-guard";
import { usePlatform } from "../input/usePad";
import { guardFillMeter } from "./guardFill";
import { guardReadPadGuide } from "./guardReadPadGuide";
import { actionLabel } from "./PadGlyph";
import { type Box, keepClear } from "../game/systems/combat/struck";
import { RIPOSTE_WINDOW } from "../game/systems/combat/riposte";
import "./guard-read.css";

/** What the fight's own words and numbers may not cross. */
const KEEP = ".vm-vitals, .vm-topright, .vm-compass, .vm-tracker, .vm-place, .vm-boss, .vm-minimap-button, .vm-toast, .vm-banner > *, .vm-guard-read, .vm-tip, .vm-prompt, .vm-lock, .vm-block, .vm-attack, .vm-dodge, .vm-stick, .vm-eye, .vm-home-toggle, .vm-hot-slot:not(.is-empty)";
const boxOf = (r: DOMRect): Box => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width + 4, h: r.height + 12 });
/** Where the plaque opens on this screen, measured once for each layout with one that is never painted. */
const lane = { for: "", box: null as Box | null };
function plaqueLane(): Box | null {
  const key = `${innerWidth}x${innerHeight}${document.querySelector(".has-party") ? "+party" : ""}${document.querySelector(".vm-boss") ? "+boss" : ""}`, hud = document.querySelector(".vm-hud")?.parentElement;
  if (lane.for === key || !hud) return lane.box;
  const probe = document.createElement("div");
  probe.className = "vm-guard-read is-open";
  probe.style.visibility = "hidden";
  probe.innerHTML = "<strong>Strike now</strong><i></i><span>Parried: your next light blow hits harder</span>";
  hud.append(probe);
  lane.box = boxOf(probe.getBoundingClientRect());
  lane.for = key;
  probe.remove();
  return lane.box;
}
function keepHud() {
  const boxes: Box[] = [];
  for (const e of document.querySelectorAll(KEEP)) {
    const r = e.getBoundingClientRect();
    // a little air: a word swells by a tenth as it lands, and a blow you took is in larger type
    if (r.width && getComputedStyle(e).visibility !== "hidden") boxes.push(boxOf(r));
  }
  // a blow is in the air: the plaque opens as it lands, so its first word starts clear of there
  if (heroGuard.clock - heroGuard.call.at < 0.3 && !document.querySelector(".vm-guard-read")) {
    const box = plaqueLane();
    if (box) boxes.push(box);
  }
  keepClear(boxes);
  // what was won, or a quest's count, and found no room over the fight: the plaque says it instead
  for (const e of document.querySelectorAll<HTMLElement>(".vm-float-info, .vm-float-heal")) {
    if (e.style.visibility || !/^\+\d+ \S| \d+\/\d+$/.test(e.textContent ?? "")) continue;
    const seen = glimpsed.get(e) ?? { here: 0, away: 0 };
    glimpsed.set(e, seen);
    if (!seen.here && !seen.away) {
      outdate(e.textContent!);
      noteSpoil(e.textContent!);
    }
    if (e.getBoundingClientRect().top < innerHeight) seen.here++;
    else if (++seen.away > 1 && seen.here < 6) {
      e.style.visibility = "hidden"; // said once
      waiting.push({ text: e.textContent!, at: heroGuard.clock });
    }
  }
  const age = heroGuard.clock - said.at;
  if (age >= 0 && age < SAID) return;
  said.text = "";
  while (waiting.length && !(heroGuard.clock - waiting[0].at < STALE && heroGuard.clock >= waiting[0].at)) waiting.shift();
  if (waiting.length && !URGENT.has(guardLine(heroGuard, RIPOSTE_WINDOW)?.tone ?? "")) {
    said.text = nextWords();
    said.at = heroGuard.clock;
  }
}
/** How many snapshots each word has been on screen, and out of sight: half a second of it has been read. */
const glimpsed = new WeakMap<Element, { here: number; away: number }>();
const waiting: { text: string; at: number }[] = [];
/** What the plaque says of them now, and since when; a line stands `SAID` seconds, and news waits `STALE` at most. */
const said = { text: "", at: -9 };
const SAID = 1.4, STALE = 6;
/** A new count makes the quest's last one old news. */
function outdate(text: string) {
  const name = text.replace(/\d+\/\d+$/, "");
  if (name !== text) for (let i = waiting.length; i--;) if (waiting[i].text !== text && waiting[i].text.replace(/\d+\/\d+$/, "") === name) waiting.splice(i, 1);
}
/** The plaque's own note is worth more than any loot while it says what to do about this blow. */
const URGENT = new Set(["open", "flee", "miss"]);
/** As many as fit the note's line, like added to like: "Thin the Pack 2/5 · +2 Bone". */
function nextWords(): string {
  const line: { n: number; name: string }[] = [];
  const text = () => line.map((l) => (l.n ? `+${l.n} ${l.name}` : l.name)).join(" · ");
  while (waiting.length) {
    const [, n, name] = /^\+(\d+) (.+)$/.exec(waiting[0].text) ?? ["", "0", waiting[0].text];
    const same = line.find((l) => l.name === name && l.n);
    if (same) same.n += +n;
    else {
      line.push({ n: +n, name });
      if (line.length > 1 && text().length > 40) { line.pop(); break; }
    }
    waiting.shift();
  }
  return text();
}

/** The parry loop in words, under the fight: strike now, what the riposte did, how far Still Hand has come. Drawn anew with each HUD snapshot. */
export function GuardRead({ hud }: { hud: Hud }) {
  heroGuard.stamina = hud.stam / (hud.maxStam || 1);
  noteHealth(hud.hp);
  noteBounty(hud.banner);
  useLayoutEffect(keepHud); // ten times a second, with the HUD's own snapshot
  useEffect(() => () => keepClear([]), []);
  const platform = usePlatform();
  const line = guardLine(heroGuard, RIPOSTE_WINDOW);
  const spoils = URGENT.has(line?.tone ?? "") ? null : spoilsLine();
  if (spoils) waiting.length = 0; // it says them all
  // a blow is in the air: the stylesheet makes whatever would lie over its star or cross step back
  const cue = heroGuard.clock - heroGuard.call.at < 0.12 && <i className={`vm-cue-live ${lightFor(heroGuard)}`} hidden />;
  const guide = guardReadPadGuide(platform, actionLabel("block"), lightFor(heroGuard), line?.note ?? "");
  const hint = guide ? <span>{guide}</span> : null;
  const since = heroGuard.clock - said.at, won = !!said.text && since >= 0 && since < SAID && !URGENT.has(line?.tone ?? "") && <em>{said.text}</em>;
  if (spoils) return <>{cue}<div className={`vm-guard-read is-won is-spoils${(hud.prompt?.length ?? 0) > 13 ? " by-long-prompt" : ""}`} role="status"><strong>{spoils.title}</strong><span>{spoils.note}</span>{hint}</div></>;
  if (!line) {
    if (won) return <>{cue}<div className="vm-guard-read is-count" role="status">{won}{hint}</div></>;
    if (hint) return <>{cue}<div className="vm-guard-read" role="status">{hint}</div></>;
    return cue || null;
  }
  // strike and dodge: the bar's width is the time left, which the line does not say
  const meter = guardFillMeter(line.tone, line.fill);
  return (<>
    {cue}
    <div className={`vm-guard-read is-${line.tone}${(hud.prompt?.length ?? 0) > 13 ? " by-long-prompt" : ""}`} role="status">
      <strong>{line.title}</strong>
      {line.tone !== "miss" && (
        <i role={meter ? "meter" : undefined} aria-label={meter?.name} aria-valuemin={meter ? 0 : undefined} aria-valuemax={meter ? 100 : undefined} aria-valuenow={meter?.now} aria-valuetext={meter?.value}>
          <b style={{ transform: `scaleX(${line.fill.toFixed(3)})` }} />
        </i>
      )}
      {won || <span>{line.note}</span>}
      {hint}
    </div>
  </>);
}
