import { useEffect, useState, type ReactNode } from "react";
import type { Hud } from "../game/Game";
import { LOOP_PAY, LOOP_STEPS, firstLoop } from "../game/systems/first-loop.ts";
import { setLoopMark } from "../game/world/loop-mark-spot";
import { useBoardRead } from "./boardRead";
import { ItemIcon } from "./icons";
import "./first-loop.css";

const OPEN_KEY = "veyrmarch.quest.open"; // the tracker's own choice, shared
const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: it lasts for this visit */ } };

/**
 * In the quest tracker's place while a new character is on the first loop: the step in hand, where, and what is still
 * to gather. Anyone else gets the tracker passed in. Only this device remembers the board was read; saves are untouched.
 */
export function FirstLoopOr({ hud, children }: { hud: Hud; children: ReactNode }) {
  const who = `${hud.online?.code ?? ""}.${hud.name}`;
  const { state, mark } = useBoardRead(who);
  const [open, setOpen] = useState(() => load(OPEN_KEY) !== "0");
  const here = hud.zone === "over" && !!hud.online && !hud.home?.building;
  const card = here ? firstLoop({
    objective: hud.objective, ember: hud.ember, read: state !== "" && state !== "new", begun: state !== "" && state !== "over",
    count: (id) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0),
  }) : null;
  const stage = card?.stage;
  useEffect(() => { if (stage && stage !== "done" && (state === "" || state === "over")) mark("new"); }, [stage, state, mark]);
  // the good news stays a minute, or until the board is read again; then the next objective has its place back
  useEffect(() => {
    if (stage !== "done") return;
    const t = setTimeout(() => mark("over"), 60_000);
    return () => clearTimeout(t);
  }, [stage, mark]);
  const target = card?.mark ?? null;
  useEffect(() => { setLoopMark(target); }, [target]);
  useEffect(() => () => setLoopMark(null), []);
  if (!card) return <>{children}</>;
  const done = card.stage === "done";
  return (
    <div className={`vm-objective vm-tracker vm-loop${open ? "" : " is-collapsed"}${done ? " is-done" : ""}`}>
      <button type="button" className="vm-tracker-head" aria-expanded={open} aria-label={`${card.title}. ${done ? "First notice complete" : `Step ${card.step} of ${LOOP_STEPS}`}. ${open ? "Hide" : "Show"} the details`}
        onClick={() => { setOpen(!open); save(OPEN_KEY, open ? "0" : "1"); }}>
        <i className="vm-tracker-mark" aria-hidden="true" />
        <b>{card.title}</b>
        {!done && <small className="vm-loop-of">{card.step}/{LOOP_STEPS}</small>}
        <i className="vm-tracker-chev" aria-hidden="true" />
      </button>
      {open && (
        <div className="vm-loop-body">
          {done && <span className="vm-loop-pay">Earned {LOOP_PAY} and the ember</span>}
          <span>{card.where}</span>
          {card.needs.length > 0 && (
            <div className="vm-loop-needs">
              {card.needs.map((n) => (
                <em key={n.id} className={n.have >= n.n ? "is-got" : ""}><ItemIcon id={n.id} size={18} />{n.name} {n.have}/{n.n}</em>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="vm-loop-pips" aria-hidden="true">
        {Array.from({ length: LOOP_STEPS }, (_, i) => <i key={i} className={done || i + 1 < card.step ? "is-past" : i + 1 === card.step ? "is-now" : ""} />)}
      </div>
      <span className="vm-loop-sr" role="status">{done ? card.title : `Step ${card.step} of ${LOOP_STEPS}: ${card.title}`}</span>
    </div>
  );
}
