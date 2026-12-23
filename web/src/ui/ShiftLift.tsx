import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { GameApi, Hud } from "../game/Game";
import { LIFT, LIFT_ID, MARA_REPLY, MARA_SAYS, liftEntry, liftOpen, liftStep, maraHears } from "../game/systems/shift-lift.ts";
import "./shift-lift.css";

/** The lift at Lanternvein, wherever the HUD tells of it (game/systems/shift-lift.ts has the rules). */
const useLift = () => {
  const on = useSyncExternalStore(LIFT.listen, () => LIFT.view).endsWith("on");
  return { stage: liftOpen() ? LIFT.stage : ("" as const), on };
};

/** One line under the objective, in the lands it has to do with. It is also what says whose lift it is. */
export function ShiftLine({ hud }: { hud: Hud }) {
  const { stage, on } = useLift();
  const who = hud.online ? `${hud.online.code}.${hud.name}` : "";
  useEffect(() => LIFT.bind(who), [who]);
  const step = liftStep(stage);
  if (!step || !on || (hud.zone !== "mine" && hud.zone !== (stage === "lifted" ? "over" : "kingdom"))) return null;
  return <div className="vm-shift-line" role="status"><i aria-hidden="true" />{step.step}</div>;
}

/** Mara's part. She says it in place of an idle greeting, once; the reply is her own goodbye, in other words. */
export function ShiftTalk({ hud, children }: { hud: Hud; children: (hud: Hud) => ReactNode }) {
  const { stage } = useLift();
  const talk = hud.talk;
  const [said, setSaid] = useState<string | null>(null);
  const hears = !!talk && maraHears(stage, talk.name, talk.text);
  useEffect(() => {
    if (!hears) return;
    setSaid(talk.text);
    LIFT.reach("told");
  }, [hears, talk]);
  const mine = !!talk && (hears || said === talk.text), bye = talk?.choices?.at(-1);
  return <>{children(mine ? { ...hud, talk: { ...talk, text: MARA_SAYS, more: false, choices: bye ? [{ ...bye, text: MARA_REPLY }] : [] } } : hud)}</>;
}

/** Its entry in the Journal; Follow turns the line under the objective on and off. */
export function ShiftJournal({ api, hud, children }: { api: GameApi; hud: Hud; children: (api: GameApi, hud: Hud) => ReactNode }) {
  const { stage, on } = useLift();
  const entry = liftEntry(stage, on);
  if (!entry) return <>{children(api, hud)}</>;
  return <>{children({ ...api, follow: (id) => (id === LIFT_ID ? LIFT.follow() : api.follow(id)) }, { ...hud, journal: [...hud.journal, entry] })}</>;
}
