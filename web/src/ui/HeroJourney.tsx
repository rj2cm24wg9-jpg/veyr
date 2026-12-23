import { useMemo } from "react";
import { heroOf } from "../game/heroes";
import type { CharacterJson } from "../net/realm";
import { earned, journeyOf, lastSetOut, markOf, newJourney, type NextStep } from "./heroJourney.ts";

const Next = ({ label, next }: { label: string; next: NextStep }) => (
  <p className="vm-journey-next">
    <i>{label}</i>
    <b>{next.text}</b>
    <span>{next.sub}</span>
    {next.pays && <em>Pays {next.pays}</em>}
  </p>
);

/** The chosen character's progress on the character list: what the last visit earned, the level, and what comes next. */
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
      {j.next && <Next label="Next" next={j.next} />}
    </div>
  );
}

/** The hero picker's line for a new character: where they start, and the first thing worth earning. */
export function FirstStep() {
  const { level, next } = newJourney();
  return next && <div className="vm-journey"><Next label={`Starts at level ${level}`} next={next} /></div>;
}
