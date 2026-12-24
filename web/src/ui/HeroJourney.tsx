import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { codes, keyLabel } from "../game/bindings";
import { heroOf } from "../game/heroes";
import { ITEMS, RECIPES } from "../game/data/items.ts";
import { firstLoop } from "../game/systems/first-loop.ts";
import type { CharacterJson, WorldCard } from "../net/realm";
import { boardRead } from "./boardRead";
import { STARTS_WITH, carried, earned, firstGear, journeyOf, lastSetOut, markOf, newJourney, stepTo, type NextStep } from "./heroJourney.ts";
import { Glyph, ItemIcon } from "./icons";
import { dayPart, resumeAt, type Seen } from "./leftOff.ts";

const Next = ({ label, next }: { label: string; next: NextStep }) => (
  <p className="vm-journey-next">
    <i>{label}</i>
    <b>{next.text}</b>
    <span>{next.sub}</span>
    {next.pays && <em>Pays {next.pays}</em>}
  </p>
);

const KIT = `
.vm-kit { margin: 0; }
.vm-kit i { display: block; }
.vm-journey-next.vm-kit span { display: flex; flex-wrap: wrap; gap: 3px 12px; }
.vm-journey-next b.vm-kit-item { display: inline-flex; align-items: center; gap: 5px; font-family: inherit; font-weight: 600; font-size: var(--fs-small); color: var(--bone); white-space: nowrap; }
.vm-kit-item svg { width: 18px; height: 18px; color: var(--gold); }
.vm-journey-next b.vm-kit-item.part { font-weight: 400; color: #d8ccb8; }
.vm-beginning { display: grid; gap: 6px; }
/* a phone held upright, or a very small one: a row each where it fits, clear of New Character below */
@media (orientation: portrait) and (max-width: 480px), (orientation: landscape) and (max-height: 380px) {
  .vm-beginning p.vm-kit { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; }
  .vm-beginning .vm-kit i { letter-spacing: 0.04em; }
  .vm-beginning .vm-kit span { gap: 2px 8px; }
}
@media (orientation: landscape) and (max-height: 380px), (orientation: landscape) and (max-height: 480px) and (max-width: 700px) {
  .vm-journey-next.vm-kit span { gap: 1px 6px; }
  .vm-journey-next b.vm-kit-item, .vm-select .vm-select-plate b.vm-kit-item { font-size: 12px; gap: 3px; line-height: 1.2; }
  .vm-kit-item svg, .vm-first .vm-kit-item svg { width: 14px; height: 14px; }
}`;

/** Everything a hero wears and fights with, and how full the bag is. Once they wear too much to name, the weapon keeps its name and the rest are shown. */
const Kit = ({ label, items }: { label: string; items: Parameters<typeof carried>[0] }) => {
  const all = carried(items), last = all.length - 1, many = all.length > 4;
  return (
    <p className="vm-journey-next vm-kit">
      <style href="vm-kit" precedence="medium">{KIT}</style>
      <i>{label}</i>
      <span>
        {all.map((k, n) => {
          const icon = k.icon ? <ItemIcon id={k.icon} size={18} /> : <Glyph name="bag" size={18} />;
          return many && n > 0 && n < last
            ? <b key={k.text} className="vm-kit-item" role="img" aria-label={k.text} title={k.text}>{icon}</b>
            : <b key={k.text} className="vm-kit-item">{icon}{k.text}</b>;
        })}
      </span>
    </p>
  );
};

/** What every character has by the home door from the first morning (Game.ts: the bedroll and the chest). */
const Bedroll = () => (
  <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="6.5" cy="13" r="4.5" /><path d="M6.5 13a1.8 1.8 0 1 1 1.8 1.8M6.5 8.5H18a3.5 3.5 0 0 1 3.5 3.5v5.5h-15M13 8.5v9M17.5 8.5v9" />
  </svg>
);
const Chest = () => (
  <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 11V9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2zM3 11h18v8H3zM10 11v3.5h4V11" />
  </svg>
);

/** For a hero who has never set out: what waits for them, and the first tool they will make and what of. */
const KNIFE = RECIPES.find((k) => k.id === "recipe_stone_knife")!;
const Beginning = () => (
  <div className="vm-beginning">
    <p className="vm-journey-next vm-kit"><i>Yours in Hearthfen</i><span><b className="vm-kit-item"><Bedroll />Bedroll</b><b className="vm-kit-item"><Chest />Chest</b></span></p>
    <p className="vm-journey-next vm-kit">
      <i>First to make</i>
      <span>
        <b className="vm-kit-item"><ItemIcon id={KNIFE.out} size={18} />{KNIFE.name}</b>
        {KNIFE.inputs.map((n) => <b key={n.id} className="vm-kit-item part"><ItemIcon id={n.id} size={18} />{n.n} {ITEMS[n.id].name}</b>)}
      </span>
    </p>
  </div>
);

/** Alone and never set out: such a hero opens on the road, before Hearthfen. Game.ts asks the same before it plays that scene, and names it so. */
const onTheRoad = (c: CharacterJson, solo: boolean) => solo && !c.last_world && c.level <= 1 && !c.flags.talked && !c.marks?.falls && !Object.keys(c.marks?.k ?? {}).length;
const ROAD = { place: "The Kingsroad, at night", line: "Something dead is standing on the bridge." };

const BOARD = "Beside the road. It sends you to Tanic.";

/** The next step in the words the tracker will use in the world: a new hero is sent to the noticeboard before anyone. */
function stepOf(c: CharacterJson, world?: Pick<WorldCard, "code">): NextStep | null {
  const next = journeyOf(c).next;
  if (!next || (!world && c.last_world)) return next; // which board they have read depends on the world
  const read = world ? boardRead(`${world.code}.${c.name}`) : "";
  const card = firstLoop({ objective: next.text, count: (id) => c.items.reduce((n, i) => n + (i.def === id ? i.count : 0), 0), ember: !!c.flags.ember, read: read !== "" && read !== "new", begun: false });
  return card ? { text: card.title, sub: card.stage === "read" ? BOARD : card.where, pays: next.pays } : next;
}

const ARRIVAL = `
.vm-arrival { display: grid; gap: 10px; justify-items: center; text-align: center; padding: 2px 4px 6px; }
.vm-arrival p { margin: 0; }
.vm-arrival i { display: block; font-style: normal; font-family: var(--font-display); font-size: var(--fs-caption); letter-spacing: 0.12em; text-transform: uppercase; color: var(--gold); }
.vm-arrival b { display: block; font-family: var(--font-display); font-weight: 600; font-size: var(--fs-body-l); color: var(--bone); }
.vm-arrival .vm-arrival-where b { font-size: var(--fs-h3); letter-spacing: 0.06em; line-height: 1.15; }
.vm-arrival span { color: #d8ccb8; }
.vm-arrival .vm-kit span { justify-content: center; }
.vm-arrival b.vm-kit-item { font-size: var(--fs-small); }
.vm-arrival-keys { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 18px; }
.vm-arrival-keys span { display: inline-flex; align-items: center; gap: 8px; }
.vm-arrival-keys kbd { display: inline-grid; place-items: center; min-width: 34px; height: 34px; padding: 0 8px; border: 1px solid rgba(var(--gold-rgb), 0.6); border-radius: 17px; background: rgba(var(--gold-rgb), 0.16); color: var(--gold); font: 600 14px var(--font-display); }
.vm-arrival small { font-size: var(--fs-small); color: var(--muted); }
@media (max-height: 400px) {
  .vm-arrival { gap: 6px; padding: 0; }
  .vm-arrival .vm-arrival-where b { font-size: 20px; }
  .vm-arrival-keys kbd { height: 28px; min-width: 28px; }
}`;

/** While the world opens: where this hero is about to stand, what to do there first, and how to fight if that is what waits. */
export function Arrival({ c, solo, world, seen, note }: { c: CharacterJson; solo: boolean; world: WorldCard | null; seen: Seen | null; note: string }) {
  const road = onTheRoad(c, solo), at = world && resumeAt(c, [world], seen), next = stepOf(c, world ?? undefined);
  const where = road ? ROAD
    : at ? { place: at.place, line: `Day ${at.world.day}, ${dayPart(at.world.hour)}${at.place === at.world.name ? "" : ` · ${at.world.name}`}` }
    : !c.last_world ? { place: "Hearthfen", line: "You wake by the bell." }
    : world && { place: world.name, line: `Day ${world.day}, ${dayPart(world.hour)}` };
  const label = at ? "Next" : "First";
  const card = useRef({ c, where: "", label, next, road });
  card.current = { c, where: road ? "You wake as" : where ? `${where.place} ·` : "", label, next, road };
  useEffect(() => () => land(card.current), []); // turned away at the door, the list is back and the card goes without a word
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const key = (a: "attack" | "dodge") => <kbd>{touch ? <Glyph name={a === "attack" ? "sword" : "dodge"} size={18} /> : keyLabel(codes(a)[0])}</kbd>;
  return (
    <div className="vm-arrival" role="status">
      <style href="vm-arrival" precedence="medium">{ARRIVAL}</style>
      {where && <p className="vm-arrival-where"><b>{where.place}</b><span>{where.line}</span></p>}
      {road && <p className="vm-arrival-keys"><span>{key("attack")}Strike; hold for a heavy blow</span><span>{key("dodge")}Roll as its blow lands</span></p>}
      {next && <p><i>{road ? "Then, in Hearthfen" : label}</i><b>{next.text}</b><span>{next.sub}</span></p>}
      <Kit label="You carry" items={c.items} />
      <small>{note}</small>
    </div>
  );
}

const LANDED = `
.vm-landed { position: fixed; z-index: 10; left: calc(176px + var(--sal)); right: calc(270px + var(--sar)); bottom: calc(84px + var(--sab)); display: grid; justify-items: center; pointer-events: none; opacity: 0; transition: opacity 0.5s ease; }
.vm-landed.on { opacity: 1; }
.vm-landed > div { box-sizing: border-box; max-width: min(460px, 100%); display: grid; gap: 4px; justify-items: center; text-align: center; padding: 9px 18px 10px; border: 1px solid rgba(var(--gold-rgb), 0.45); border-radius: var(--r-panel, 10px); background: linear-gradient(180deg, rgba(38, 29, 36, 0.93), rgba(16, 13, 14, 0.93)); }
.vm-landed p { margin: 0; line-height: 1.25; }
.vm-landed i { font-style: normal; font-family: var(--font-display); font-size: var(--fs-caption); letter-spacing: 0.08em; text-transform: uppercase; color: var(--gold); }
.vm-landed .vm-landed-who b { font-family: var(--font-display); font-weight: 600; font-size: var(--fs-body-l); color: var(--bone); overflow-wrap: anywhere; }
.vm-landed .vm-kit > i { display: none; }
.vm-landed .vm-kit span { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 12px; }
.vm-landed b.vm-kit-item { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; font-size: var(--fs-small); color: var(--bone); white-space: nowrap; }
.vm-landed .vm-landed-next b { font-weight: 600; font-size: var(--fs-body); color: var(--bone); }
.vm-landed .vm-landed-next span { display: block; font-size: var(--fs-small); color: #d8ccb8; }
@media (orientation: landscape) and (max-height: 480px) {
  .vm-landed { left: calc(168px + var(--sal)); right: calc(254px + var(--sar)); bottom: calc(58px + var(--sab)); }
  .vm-landed > div { padding: 3px 12px 4px; gap: 0; }
  .vm-landed p { line-height: 1.2; }
  .vm-landed :is(.vm-landed-who, .vm-landed-next) b { font-size: 14px; }
  .vm-landed .vm-landed-next span { display: none; }
}
@media (orientation: landscape) and (max-height: 380px), (orientation: landscape) and (max-height: 480px) and (max-width: 700px) {
  .vm-landed { left: calc(98px + var(--sal)); right: calc(158px + var(--sar)); bottom: calc(8px + var(--sab)); }
}
@media (orientation: portrait) and (max-width: 700px) {
  .vm-landed { left: calc(12px + var(--sal)); right: calc(12px + var(--sar)); bottom: auto; top: calc(290px + var(--sat)); }
  .vm-landed.low { top: calc(420px + var(--sat)); } /* below the lead to the shelter */
}`;
/** What the game itself may put where the card stands: it always comes first. */
const FIRST = ".vm-toast, .vm-tip, .vm-prompt, .vm-toy, .vm-hotbar, .vm-boss, .vm-tracker";
const SHOWN_MS = 7000, LATE_MS = 30_000, ROAD_MS = 300_000;

/** In the world, the card they were chosen by: who has arrived, with what, and what to do first. A hero who begins on the road sees it when they wake in Hearthfen. */
function Landed({ c, where, label, next, road, done }: { c: CharacterJson; where: string; label: string; next: NextStep | null; road: boolean; done: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false), [low, setLow] = useState(false);
  useEffect(() => {
    const born = performance.now();
    let shown = 0, last = born, up = false, here = 0, off = 0;
    const arrived = () => {
      const q = (s: string) => document.querySelector<HTMLElement>(s);
      if (!q(".vm-hud") || q(".vm-banner") || Number(q(".vm-fade")?.style.opacity) > 0.05) return false;
      // on the road the tracker holds its tongue; it names the first step once they have woken
      return !road || !!q(".vm-tracker")?.textContent?.toLowerCase().includes(next?.text.toLowerCase() ?? "");
    };
    const clear = () => {
      if (document.querySelector(".vm-panel")) return false;
      const a = ref.current!.firstElementChild!.getBoundingClientRect();
      return ![...document.querySelectorAll(FIRST)].some((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; });
    };
    const tick = setInterval(() => {
      const now = performance.now();
      if (up) shown += Math.min(now - last, 400); // a stall while the world settles is not time spent reading
      last = now;
      const at = arrived();
      if (at && !here) here = now;
      // seen, too late to be news, or back at the menus
      if (shown > SHOWN_MS || (here ? now - here > LATE_MS : now - born > ROAD_MS) || document.querySelector(".vm-select, .vm-title")) { clearInterval(tick); setOn(false); setTimeout(done, 600); return; }
      const was = up;
      setOn((up = at && clear()));
      if (was && !up) off = now;
      // something of the game's stands here: try the other place, but never move while it can be seen
      if (at && !up && now - off > 600) setLow((l) => !l);
    }, 200);
    return () => clearInterval(tick);
  }, []);
  return (
    <div ref={ref} className={`vm-landed${on ? " on" : ""}${low ? " low" : ""}`} role="status" aria-hidden={!on}>
      <style href="vm-landed" precedence="medium">{LANDED}</style>
      <div>
        <p className="vm-landed-who"><i>{where}</i> <b>{c.name}</b></p>
        <Kit label="You carry" items={c.items} />
        {next && <p className="vm-landed-next"><i>{label}</i> <b>{next.text}</b><span>{next.sub}</span></p>}
      </div>
    </div>
  );
}

/** The menus are gone once the world is up, so the card stands on its own there, and takes itself down. */
let landing: (() => void) | null = null;
function land(card: Omit<Parameters<typeof Landed>[0], "done">) {
  landing?.();
  const at = document.body.appendChild(document.createElement("div")), root = createRoot(at);
  const done = () => { if (landing !== done) return; landing = null; root.unmount(); at.remove(); };
  landing = done;
  root.render(<Landed {...card} done={done} />);
}

/** The chosen character's progress on the character list: what the last visit earned, the level and the tally. What comes next is beside the hero (HeroPlate). */
export function HeroJourney({ c }: { c: CharacterJson }) {
  const j = useMemo(() => journeyOf(c), [c]);
  const news = useMemo(() => earned(lastSetOut(c.id), markOf(c)), [c]);
  const hero = heroOf(c.look.hero), fresh = !c.last_world && !j.done.length;
  const tally = [`${j.crowns.toLocaleString("en-GB")} crowns`, `${j.done.length} quest${j.done.length === 1 ? "" : "s"} done`, j.foes.length ? `Beaten: ${j.foes.join(", ")}` : ""].filter(Boolean).join(" · ");
  return (
    <div className="vm-journey">
      {fresh && <Beginning />}
      {hero && <p className="vm-journey-hero">{hero.name} · {hero.title}</p>}
      {news.length > 0 && <p className="vm-journey-news" role="status"><i>Since you set out</i>{news.join(" · ")}</p>}
      {j.xp && (
        <div className="vm-journey-xp" role="progressbar" aria-label={`Level ${j.level}`} aria-valuemin={0} aria-valuemax={j.xp.need} aria-valuenow={j.xp.have} aria-valuetext={`${j.xp.have} of ${j.xp.need} XP to level ${j.level + 1}`}>
          <u><s style={{ width: `${j.xp.part * 100}%` }} /></u>
          <span>{j.xp.have.toLocaleString("en-GB")} / {j.xp.need.toLocaleString("en-GB")} XP to level {j.level + 1}</span>
        </div>
      )}
      {!fresh && <p className="vm-journey-tally">{tally}</p>}
    </div>
  );
}

/** A phone on its side: the plate is never taller than the screen. On the smallest it is set closer, and its press always stays in view. */
const SHORT = `
.vm-select-plate .vm-err { overflow-wrap: anywhere; }
@media (orientation: landscape) and (max-height: 480px) {
  .vm-select .vm-select-plate { max-height: calc(100% - 20px - var(--sab)); overflow-y: auto; touch-action: pan-y; scrollbar-width: none; grid-template-columns: minmax(0, 1fr); }
  .vm-select .vm-select-plate .vm-mbtn { position: sticky; bottom: 0; }
}
@media (orientation: landscape) and (max-height: 380px), (orientation: landscape) and (max-height: 480px) and (max-width: 700px) {
  .vm-select .vm-select-panel .vm-panel-head h2 { font-size: 13px; }
  .vm-select .vm-select-plate { width: 172px; right: calc(8px + var(--sar)); bottom: calc(8px + var(--sab)); max-height: calc(100% - 16px - var(--sab)); padding: 7px 10px 8px; gap: 4px; }
  .vm-select .vm-select-plate :is(b, span, em, i, .vm-err) { line-height: 1.2; }
  .vm-select .vm-select-plate b { font-size: 14px; }
  .vm-select .vm-select-plate .vm-journey-next b { font-family: inherit; font-size: 13px; }
  .vm-select .vm-select-plate .vm-plate-who { gap: 0 8px; padding-bottom: 3px; }
  .vm-select .vm-select-plate .vm-mbtn { margin-top: 2px; padding: 6px 8px; font-size: 13px; letter-spacing: 0.03em; line-height: 1.25; }
}`;

/** With more than one hero, the plate steps through them: on a phone the others' cards are out of sight below the chosen one. */
const TURN = `
.vm-plate-who.many { display: grid; grid-template-columns: 40px minmax(0, 1fr) 40px; align-items: center; gap: 0 6px; }
.vm-plate-who.many > div { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 1px 8px; text-align: center; }
.vm-plate-who.many > div b { flex: 1 0 100%; }
.vm-plate-who em { font-style: normal; color: var(--gold); }
.vm-plate-turn { position: relative; width: 40px; height: 40px; padding: 0 0 4px; border-radius: var(--r-round); border: 1px solid rgba(var(--gold-rgb), 0.45); background: radial-gradient(circle at 50% 35%, rgba(46, 38, 30, 0.92), rgba(14, 12, 10, 0.92)); color: var(--gold); font-family: var(--font-display); font-size: 24px; line-height: 1; cursor: pointer; }
.vm-plate-turn::after { content: ""; position: absolute; inset: -5px; }
@media (orientation: landscape) and (max-height: 480px) {
  .vm-select .vm-select-plate:has(.many) { gap: 3px; }
}
.vm-plate-turn:hover, .vm-plate-turn:focus-visible { border-color: var(--gold); box-shadow: 0 0 12px rgba(var(--gold-rgb), 0.35); }
@media (orientation: landscape) and (max-height: 380px), (orientation: landscape) and (max-height: 480px) and (max-width: 700px) {
  .vm-select .vm-select-plate .vm-plate-who.many { grid-template-columns: 34px minmax(0, 1fr) 34px; gap: 0 4px; }
  .vm-plate-turn { width: 34px; height: 34px; font-size: 21px; }
  .vm-select .vm-select-plate:has(.many) { width: 180px; gap: 2px; }
  .vm-select .vm-select-plate .many b { font-family: inherit; font-size: 13px; line-height: 1.1; }
  .vm-select .vm-select-plate:has(.many) .vm-journey-next em { font-size: 11px; letter-spacing: -0.01em; }
}`;

/** The heroes in the list the plate stands beside, in its order, and the step to the one before or after. A step presses that hero's own card, so there is one way of choosing. */
function useHeroes(id: string) {
  const ref = useRef<HTMLElement>(null);
  const [heroes, setHeroes] = useState<{ at: number; names: string[] }>({ at: 0, names: [] });
  const cards = () => [...(ref.current?.closest(".vm-select")?.querySelectorAll<HTMLElement>(".vm-select-cards > .vm-card") ?? [])];
  // every redraw: a hero can be added or deleted while the plate stays
  useLayoutEffect(() => {
    const all = cards(), names = all.map((e) => e.querySelector(".vm-card-main b")?.textContent ?? ""), at = all.findIndex((e) => e.classList.contains("sel"));
    if (at >= 0 && (at !== heroes.at || names.join("\n") !== heroes.names.join("\n"))) setHeroes({ at, names });
  });
  // the chosen hero's card comes into view with them
  useEffect(() => {
    cards().find((e) => e.classList.contains("sel"))?.scrollIntoView({ block: "nearest" }); // newer browsers return a promise here: never hand it back as the clean-up
  }, [id]);
  const step = (d: number) => {
    const all = cards(), at = all.findIndex((e) => e.classList.contains("sel"));
    all[stepTo(at, d, all.length)]?.click();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      if (e.code === "ArrowLeft") step(-1);
      else if (e.code === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { ref, step, ...heroes };
}

/** The same for the promise beside a new hero: all of it stands above Create without scrolling. */
const SHORT_FIRST = `
.vm-hero-panel #vm-creator-name { outline-offset: -2px; }
@media (orientation: landscape) and (max-height: 480px), (orientation: portrait) and (max-width: 480px) {
  .vm-hero-panel:has(.vm-first) { gap: 6px; }
  .vm-hero-panel:has(.vm-first) .vm-hero-name { font-size: 24px; }
  .vm-hero-panel:has(.vm-first) .vm-hero-title { margin-top: -3px; }
  .vm-hero-panel .vm-first { padding: 6px 10px; gap: 3px; }
  .vm-first .vm-first-gear { padding-top: 4px; }
}
/* wide enough for the kit to stand beside the errand: the hero tabs then clear Create too */
@media (orientation: landscape) and (max-height: 480px) and (min-width: 701px) {
  .vm-hero-panel .vm-first { grid-template-columns: 172px minmax(0, 1fr); column-gap: 10px; padding: 6px 8px; }
  .vm-first > ol { grid-column: 1 / -1; }
  .vm-first i { letter-spacing: 0.03em; }
}
/* a laptop's height: the name box stays clear of Create */
@media (min-width: 900px) and (min-height: 481px) and (max-height: 760px) {
  .vm-hero-panel:has(.vm-first) { gap: 9px; }
  .vm-hero-panel .vm-first { gap: 4px; }
}
@media (orientation: landscape) and (max-height: 380px), (orientation: landscape) and (max-height: 480px) and (max-width: 700px) {
  .vm-hero-panel:has(.vm-first) .vm-hero-name { font-size: 20px; line-height: 1.1; }
  .vm-hero-panel:has(.vm-first) .vm-hero-title { line-height: 1.1; }
  .vm-hero-panel:has(.vm-first) { gap: 5px; }
  .vm-hero-panel:has(.vm-first) .vm-creator-actions { padding: 4px 0; }
  .vm-hero-panel:has(.vm-first) .vm-creator-actions .vm-mbtn { padding: 8px 11px; letter-spacing: 0.03em; }
  .vm-hero-panel .vm-first { padding: 5px 8px; gap: 3px; }
  .vm-first :is(b, span, em, i) { line-height: 1.15; }
  .vm-first i { font-size: 11px; letter-spacing: 0.04em; }
  .vm-first .vm-journey-next b { font-size: 14px; }
  .vm-first .vm-first-gear { padding-top: 3px; }
  .vm-first .vm-first-gear li { line-height: 1.1; }
  .vm-first .vm-first-gear svg { width: 20px; height: 20px; }
  .vm-first .vm-first-gear b { font-size: 12px; }
  .vm-first .vm-first-gear span { font-size: 11px; }
}`;

/** Beside the chosen hero: who they are and what they carry, their world and its hour, their next step, and the one press that takes them back to it. */
export function HeroPlate({ c, solo, worlds, seen, join, onResume, onChoose, onBegin, err }: { c: CharacterJson; solo: boolean; worlds: WorldCard[]; seen: Seen | null; /** an invitation in hand comes first */ join: string; onResume: (w: WorldCard) => void; onChoose: () => void; /** when there is no world to choose between: straight in */ onBegin?: () => void; /** why the last press did not take them in */ err?: string }) {
  const at = join ? null : resumeAt(c, worlds, seen), next = stepOf(c, at?.world), road = onTheRoad(c, solo), fresh = !at && !c.last_world;
  const heroes = useHeroes(c.id), of = heroes.names.length;
  const turn = (d: -1 | 1) => (
    <button className="vm-plate-turn" onClick={() => heroes.step(d)} aria-label={`${d < 0 ? "Previous" : "Next"} character, ${heroes.names[stepTo(heroes.at, d, of)]}`}>{d < 0 ? "‹" : "›"}</button>
  );
  const who = (
    <>
      <b aria-live="polite">{c.name}</b>
      <span>Level {c.level}</span>
      {of > 1 && <em aria-label={`Character ${heroes.at + 1} of ${of}`}>{heroes.at + 1} / {of}</em>}
    </>
  );
  return (
    <section ref={heroes.ref} className="vm-journey vm-select-plate" aria-label={`${c.name}: where they are`}>
      <style href="vm-plate-short" precedence="medium">{SHORT}</style>
      <style href="vm-plate-turn" precedence="medium">{TURN}</style>
      {/* the evening light on the list is set for dark leathers; on the Unmarked's pale cloth and face it would burn to white */}
      {!heroOf(c.look.hero) && <style>{".vm-select-light { opacity: 0.3; }"}</style>}
      {of > 1 ? <div className="vm-plate-who many">{turn(-1)}<div>{who}</div>{turn(1)}</div> : <div className="vm-plate-who">{who}</div>}
      {at && <p className="vm-plate-when"><b>Day {at.world.day}, {dayPart(at.world.hour)}</b><span>{at.world.name}</span></p>}
      {!err && <Kit label="You carry" items={c.items} />}
      {road && <p className="vm-journey-next"><i>You start on</i><b>{ROAD.place}</b><span>{ROAD.line}</span></p>}
      {next && <Next label={at ? "Next" : road ? "Then, in Hearthfen" : "First in Hearthfen"} next={next} />}
      {err && <p className="vm-err" role="alert">{err}</p>}
      <button className="vm-mbtn primary" onClick={() => (at ? onResume(at.world) : join ? onChoose() : (onBegin ?? onChoose)())}>
        {at ? `Continue in ${at.place}` : join ? `Join world ${join}` : worlds.length ? "Choose a world" : road ? "Begin on the Kingsroad" : "Begin in Hearthfen"}
      </button>
    </section>
  );
}

/** The hero picker's promise to a new character: the first thing to do in Hearthfen, and the gear the first session earns. */
export function FirstStep() {
  const { level, next: quest } = newJourney();
  const card = quest && firstLoop({ objective: quest.text, count: () => 0, ember: false, read: false, begun: false });
  const next = quest && card ? { text: card.title, sub: BOARD, pays: quest.pays } : quest;
  return next && (
    <section className="vm-journey vm-first" aria-label="Your first session in Hearthfen">
      <style href="vm-first-short" precedence="medium">{SHORT_FIRST}</style>
      <Kit label={`You start at level ${level} with`} items={STARTS_WITH} />
      <Next label="First in Hearthfen" next={next} />
      <ol className="vm-first-gear" aria-label="Gear you will earn, in order">
        {firstGear().map((g) => (
          <li key={g.item}><ItemIcon id={g.item} size={30} /><b>{g.name}</b><span>{g.how}</span></li>
        ))}
      </ol>
    </section>
  );
}
