import { useEffect, useState, type ReactNode } from "react";
import type { GameApi, Hud } from "../game/Game";
import { firstLoop } from "../game/systems/first-loop.ts";
import { wolfLoop, wolvesAnswered } from "../game/systems/wolf-loop.ts";
import { setHide, setLoopGoal, setLoopMark } from "../game/world/loop-mark-spot";
import { useBoardRead, wolvesOf } from "./boardRead";
import { Glyph, ItemIcon } from "./icons";
import "./first-loop.css";

const OPEN_KEY = "veyrmarch.quest.open"; // the tracker's own choice, shared
const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: it lasts for this visit */ } };

/**
 * In the quest tracker's place while a new character is on the first loop, or on Sera's wolves after it: the step in hand, where, and what is still
 * to gather. Anyone else gets the tracker passed in. Only this device remembers the board was read; saves are untouched.
 */
export function FirstLoopOr({ api, hud, onCraft, children }: { api: GameApi; hud: Hud; onCraft: () => void; children: ReactNode }) {
  const who = `${hud.online?.code ?? ""}.${hud.name}`;
  const { state, mark } = useBoardRead(who);
  const { state: hunt, mark: markHunt } = useBoardRead(wolvesOf(who));
  const [open, setOpen] = useState(() => load(OPEN_KEY) !== "0");
  const here = hud.zone === "over" && !!hud.online && !hud.home?.building;
  const blade = hud.weaponId === "wpn_fists" ? hud.items.filter((i) => i.kind === "weapon" && !i.equipped).sort((a, b) => b.dmg - a.dmg)[0] : undefined;
  const first = here ? firstLoop({
    sheathed: blade?.name,
    objective: hud.objective, ember: hud.ember, read: state !== "" && state !== "new", begun: state !== "" && state !== "over",
    count: (id) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0),
  }) : null;
  const wolves = here ? wolfLoop({ objective: hud.objective, sub: hud.objectiveSub, answered: hunt === "done", sheathed: blade?.name }) : null;
  // Tanic's good news gives way as soon as Sera's work is under way
  const card = wolves && wolves.stage !== "speak" ? wolves : first ?? wolves;
  const stage = first?.stage, beat = wolves?.stage;
  useEffect(() => { if (beat && beat !== "done" && hunt !== "new") markHunt("new"); }, [beat, hunt, markHunt]);
  const answered = hunt === "new" && wolvesAnswered(hud.banner);
  useEffect(() => { if (answered) markHunt("done"); }, [answered, markHunt]);
  useEffect(() => {
    if (beat !== "done") return;
    const t = setTimeout(() => markHunt("over"), 60_000);
    return () => clearTimeout(t);
  }, [beat, markHunt]);
  useEffect(() => { setHide(hunt === "done" || hunt === "over"); }, [hunt]);
  useEffect(() => { if (stage && stage !== "done" && (state === "" || state === "over")) mark("new"); }, [stage, state, mark]);
  // the good news stays a minute, or until the board is read again; then the next objective has its place back
  useEffect(() => {
    if (stage !== "done") return;
    const t = setTimeout(() => mark("over"), 60_000);
    return () => clearTimeout(t);
  }, [stage, mark]);
  const target = card?.mark ?? null;
  useEffect(() => { setLoopMark(target); }, [target]);
  useEffect(() => { if (target === "goal" && hud.bearing !== null) setLoopGoal({ ang: hud.bearing + hud.camYaw, dist: hud.dist }); }, [target, hud]);
  useEffect(() => () => setLoopMark(null), []);
  if (!card) return <>{children}</>;
  const done = card.stage === "done";
  return (
    <div className={`vm-objective vm-tracker vm-loop${open ? "" : " is-collapsed"}${done ? " is-done" : ""}`}>
      <button type="button" className="vm-tracker-head" aria-expanded={open} aria-label={`${card.title}. ${done ? "Notice complete" : `Step ${card.step} of ${card.of}`}. ${open ? "Hide" : "Show"} the details`}
        onClick={() => { setOpen(!open); save(OPEN_KEY, open ? "0" : "1"); }}>
        <i className="vm-tracker-mark" aria-hidden="true" />
        <b>{card.title}</b>
        {!done && <small className="vm-loop-of">{card.step}/{card.of}</small>}
        <i className="vm-tracker-chev" aria-hidden="true" />
      </button>
      {open && (
        <div className="vm-loop-body">
          {card.pay && <span className="vm-loop-pay">{card.pay}</span>}
          <span>{card.where}</span>
          {card.needs.length > 0 && (
            <div className="vm-loop-needs">
              {card.needs.map((n) => (
                <em key={n.name} className={n.have >= n.n ? "is-got" : ""}>{n.id ? <ItemIcon id={n.id} size={18} /> : <Glyph name="target" size={18} />}{n.name} {n.have}/{n.n}</em>
              ))}
            </div>
          )}
        </div>
      )}
      {card.act && (
        <button type="button" className="vm-loop-act" onClick={() => (card.act === "craft" ? onCraft() : blade && api.equip(blade.uid))}>
          <Glyph name={card.act === "craft" ? "bag" : "sword"} size={20} />{card.act === "craft" ? "Open crafting" : "Equip it"}
        </button>
      )}
      <div className="vm-loop-pips" aria-hidden="true">
        {Array.from({ length: card.of }, (_, i) => <i key={i} className={done || i + 1 < card.step ? "is-past" : i + 1 === card.step ? "is-now" : ""} />)}
      </div>
      <span className="vm-loop-sr" role="status">{done ? card.title : `Step ${card.step} of ${card.of}: ${card.title}`}</span>
    </div>
  );
}
