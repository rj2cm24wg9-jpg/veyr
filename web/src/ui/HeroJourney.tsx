import { useMemo } from "react";
import { heroOf } from "../game/heroes";
import type { CharacterJson, WorldCard } from "../net/realm";
import { earned, firstGear, gearOf, journeyOf, lastSetOut, markOf, newJourney, type NextStep } from "./heroJourney.ts";
import { ItemIcon } from "./icons";
import { dayPart, resumeAt, type Seen } from "./leftOff.ts";

const Next = ({ label, next }: { label: string; next: NextStep }) => (
  <p className="vm-journey-next">
    <i>{label}</i>
    <b>{next.text}</b>
    <span>{next.sub}</span>
    {next.pays && <em>Pays {next.pays}</em>}
  </p>
);

/** The chosen character's progress on the character list: what the last visit earned, the level and the tally. What comes next is beside the hero (HeroPlate). */
export function HeroJourney({ c }: { c: CharacterJson }) {
  const j = useMemo(() => journeyOf(c), [c]);
  const news = useMemo(() => earned(lastSetOut(c.id), markOf(c)), [c]);
  const hero = heroOf(c.look.hero);
  const tally = [`${j.crowns.toLocaleString("en-GB")} crowns`, `${j.done.length} quest${j.done.length === 1 ? "" : "s"} done`, j.foes.length ? `Beaten: ${j.foes.join(", ")}` : ""].filter(Boolean).join(" · ");
  return (
    <div className="vm-journey">
      {hero && <p className="vm-journey-hero">{hero.name} · {hero.title}</p>}
      {news.length > 0 && <p className="vm-journey-news" role="status"><i>Since you set out</i>{news.join(" · ")}</p>}
      {j.xp && (
        <div className="vm-journey-xp" role="progressbar" aria-label={`Level ${j.level}`} aria-valuemin={0} aria-valuemax={j.xp.need} aria-valuenow={j.xp.have} aria-valuetext={`${j.xp.have} of ${j.xp.need} XP to level ${j.level + 1}`}>
          <u><s style={{ width: `${j.xp.part * 100}%` }} /></u>
          <span>{j.xp.have.toLocaleString("en-GB")} / {j.xp.need.toLocaleString("en-GB")} XP to level {j.level + 1}</span>
        </div>
      )}
      <p className="vm-journey-tally">{tally}</p>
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
  .vm-select .vm-select-plate .vm-plate-who { gap: 0 8px; padding-bottom: 3px; }
  .vm-select .vm-select-plate .vm-mbtn { margin-top: 2px; padding: 6px 8px; font-size: 13px; letter-spacing: 0.03em; line-height: 1.25; }
}`;

/** The same for the promise beside a new hero: all of it stands above Create without scrolling. */
const SHORT_FIRST = `
@media (orientation: landscape) and (max-height: 380px), (orientation: landscape) and (max-height: 480px) and (max-width: 700px) {
  .vm-hero-panel:has(.vm-first) .vm-hero-name { font-size: 20px; line-height: 1.1; }
  .vm-hero-panel:has(.vm-first) .vm-hero-title { line-height: 1.1; }
  .vm-hero-panel:has(.vm-first) { gap: 5px; }
  .vm-hero-panel:has(.vm-first) .vm-creator-actions { padding: 4px 0; }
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
export function HeroPlate({ c, worlds, seen, join, onResume, onChoose, onBegin, err }: { c: CharacterJson; worlds: WorldCard[]; seen: Seen | null; /** an invitation in hand comes first */ join: string; onResume: (w: WorldCard) => void; onChoose: () => void; /** when there is no world to choose between: straight in */ onBegin?: () => void; /** why the last press did not take them in */ err?: string }) {
  const next = useMemo(() => journeyOf(c).next, [c]);
  const gear = useMemo(() => gearOf(c), [c]);
  const at = join ? null : resumeAt(c, worlds, seen);
  return (
    <section className="vm-journey vm-select-plate" aria-label={`${c.name}: where they are`}>
      <style href="vm-plate-short" precedence="medium">{SHORT}</style>
      <div className="vm-plate-who">
        <b>{c.name}</b>
        <span>Level {c.level} · {c.weapon}</span>
        {gear.length > 0 && <p role="img" aria-label={`Wearing ${gear.map((g) => g.name).join(", ")}`}>{gear.map((g) => <ItemIcon key={g.item} id={g.item} size={22} />)}</p>}
      </div>
      {at && <p className="vm-plate-when"><b>Day {at.world.day}, {dayPart(at.world.hour)}</b><span>{at.world.name}</span></p>}
      {next && <Next label={at ? "Next" : "First in Hearthfen"} next={next} />}
      {err && <p className="vm-err" role="alert">{err}</p>}
      <button className="vm-mbtn primary" onClick={() => (at ? onResume(at.world) : join ? onChoose() : (onBegin ?? onChoose)())}>
        {at ? `Continue in ${at.place}` : join ? `Join world ${join}` : worlds.length ? "Choose a world" : "Begin in Hearthfen"}
      </button>
    </section>
  );
}

/** The hero picker's promise to a new character: the first thing to do in Hearthfen, and the gear the first session earns. */
export function FirstStep() {
  const { level, next } = newJourney();
  return next && (
    <section className="vm-journey vm-first" aria-label="Your first session in Hearthfen">
      <style href="vm-first-short" precedence="medium">{SHORT_FIRST}</style>
      <Next label={`First in Hearthfen · Starts at level ${level}`} next={next} />
      <ol className="vm-first-gear" aria-label="Gear you will earn, in order">
        {firstGear().map((g) => (
          <li key={g.item}><ItemIcon id={g.item} size={30} /><b>{g.name}</b><span>{g.how}</span></li>
        ))}
      </ol>
    </section>
  );
}
