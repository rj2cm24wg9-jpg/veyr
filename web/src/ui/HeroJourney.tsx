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

/** Beside the chosen hero: who they are and what they carry, their world and its hour, their next step, and the one press that takes them back to it. */
export function HeroPlate({ c, worlds, seen, join, onResume, onChoose, onBegin }: { c: CharacterJson; worlds: WorldCard[]; seen: Seen | null; /** an invitation in hand comes first */ join: string; onResume: (w: WorldCard) => void; onChoose: () => void; /** when there is no world to choose between: straight in */ onBegin?: () => void }) {
  const next = useMemo(() => journeyOf(c).next, [c]);
  const gear = useMemo(() => gearOf(c), [c]);
  const at = join ? null : resumeAt(c, worlds, seen);
  return (
    <section className="vm-journey vm-select-plate" aria-label={`${c.name}: where they are`}>
      <div className="vm-plate-who">
        <b>{c.name}</b>
        <span>Level {c.level} · {c.weapon}</span>
        {gear.length > 0 && <p role="img" aria-label={`Wearing ${gear.map((g) => g.name).join(", ")}`}>{gear.map((g) => <ItemIcon key={g.item} id={g.item} size={22} />)}</p>}
      </div>
      {at && <p className="vm-plate-when"><b>Day {at.world.day}, {dayPart(at.world.hour)}</b><span>{at.world.name}</span></p>}
      {next && <Next label={at ? "Next" : "First in Hearthfen"} next={next} />}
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
      <Next label={`First in Hearthfen · Starts at level ${level}`} next={next} />
      <ol className="vm-first-gear" aria-label="Gear you will earn, in order">
        {firstGear().map((g) => (
          <li key={g.item}><ItemIcon id={g.item} size={30} /><b>{g.name}</b><span>{g.how}</span></li>
        ))}
      </ol>
    </section>
  );
}
