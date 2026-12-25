import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { GameApi, Hud } from "../game/Game";
import { RESTED_TOAST, TAKEN_MS, dawnBegins, dawnCard, nightfall, nightPassed } from "../game/systems/first-dawn.ts";
import { firstLoop, type LoopCard } from "../game/systems/first-loop.ts";
import { CASTLE_ROAD, CASTLE_ID, castleLoop } from "../game/systems/castle-loop.ts";
import { capLoop, capTime, castleStep, sparePiece, wornPiece } from "../game/systems/cap-loop.ts";
import { copperLoop } from "../game/systems/copper-loop.ts";
import { BRAMBLE_ID, brambleLoop, brambleTaken } from "../game/systems/bramble-loop.ts";
import { copperLine, lostLine, lostMark, lostTaken, type LostWork } from "../game/systems/lost-path.ts";
import { PENN_ID, pennLoop, pennTaken } from "../game/systems/penn-loop.ts";
import { SWORD_ID, swordLoop } from "../game/systems/sword-loop.ts";
import { questAnswered, wolfLoop } from "../game/systems/wolf-loop.ts";
import { pathLost } from "../game/systems/lost-path.ts";
import { LIGHT } from "../game/data/second-bell.ts";
import { usePad } from "../input/usePad";
import { setFitting, setHung, setLoopGoal, setLoopMark, setWaymark, type Keepsake } from "../game/world/loop-mark-spot";
import { capOf, castleOf, copperOf, dawnOf, nightOf, brambleOf, pennOf, swordOf, useBoardRead, wolvesOf, type BoardRead } from "./boardRead";
import { Glyph, ItemIcon } from "./icons";
import { firstLoopNeedLabel } from "./firstLoopNeedLabel";
import { firstLoopPadGuide } from "./firstLoopPadGuide";
import { actionLabel } from "./PadGlyph";
import { ToyLead } from "./ToyLead";
import { SHORT_PHONE } from "./HudParts";
import { needShort } from "./trackerCount";
import { useFold } from "./useFold";
import "./first-loop.css";

const OPEN_KEY = "veyrmarch.quest.open"; // the tracker's own choice, shared
const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: it lasts for this visit */ } };

/** Keeps one giver's loop on this device: under way, answered (for a minute, or until the board is read), and its keepsake hung. */
function useBeat(over: boolean, state: BoardRead, mark: (v: BoardRead) => void, stage: string | undefined, keepsake?: Keepsake) {
  useEffect(() => { if (stage && stage !== "done" && state !== "new") mark("new"); }, [stage, state, mark]);
  const answered = (state === "new" || state === "read") && over;
  useEffect(() => { if (answered) mark("done"); }, [answered, mark]);
  useEffect(() => {
    if (stage !== "done") return;
    const t = setTimeout(() => mark("over"), 60_000);
    return () => clearTimeout(t);
  }, [stage, mark]);
  useEffect(() => { if (keepsake) setHung(keepsake, state === "done" || state === "over"); }, [keepsake, state]);
}

/** Good news gives way as soon as the work after it moves on: a step taken or more gathered. What was left over when that work appeared is not "more". */
function useGiveWay(next: LoopCard | null, state: BoardRead, mark: (v: BoardRead) => void) {
  const far = next ? next.step * 100 + next.needs.reduce((n, i) => n + i.have, 0) : -1, had = useRef(far);
  useEffect(() => { if (state === "done" && had.current >= 0 && far > had.current) mark("over"); had.current = far; }, [far, state, mark]);
}

/**
 * In the quest tracker's place while a new character is on the first loop, on Sera's wolves, on Mara's
 * copper, on the sword, the first armour and the castle road after those, or on Old Penn's or Captain Bramble's errand if they picked it off the board: the step in hand, where, and what is still to gather. Anyone else gets the
 * tracker passed in. Only this device remembers the board was read; saves are untouched.
 */
export function FirstLoopOr({ api, hud, onCraft, children }: { api: GameApi; hud: Hud; onCraft: () => void; children: ReactNode }) {
  const who = `${hud.online?.code ?? ""}.${hud.name}`;
  const { state, mark } = useBoardRead(who);
  const { state: hunt, mark: markHunt } = useBoardRead(wolvesOf(who));
  const { state: ore, mark: markOre } = useBoardRead(copperOf(who));
  const { state: edge, mark: markEdge } = useBoardRead(swordOf(who));
  const { state: cap, mark: markCap } = useBoardRead(capOf(who));
  const { state: keep, mark: markKeep } = useBoardRead(castleOf(who));
  const { state: bees, mark: markBees } = useBoardRead(pennOf(who));
  const { state: walk, mark: markWalk } = useBoardRead(brambleOf(who));
  const { state: dawn, mark: markDawn } = useBoardRead(dawnOf(who));
  const [wide, setWide] = useState(() => load(OPEN_KEY) !== "0");
  const here = hud.zone === "over" && !!hud.online && !hud.home?.building && !hud.prologue;
  const blade = hud.weaponId === "wpn_fists" ? hud.items.filter((i) => i.kind === "weapon" && !i.equipped).sort((a, b) => b.dmg - a.dmg)[0] : undefined;
  const count = (id: string) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0);
  const first = here ? firstLoop({
    sheathed: blade?.name,
    objective: hud.objective, ember: hud.ember, read: state !== "" && state !== "new", begun: state !== "" && state !== "over",
    count,
  }) : null;
  // put back on the objective line from the board, because an early walk to the castle had taken it off: the game's own goal is elsewhere then
  const line = (work: LostWork, on: BoardRead) => (on === "read" ? lostLine(work, count) : work === "copper" ? copperLine(hud.objective, count) : hud.objective);
  const place = (c: LoopCard | null, work: LostWork, on: BoardRead) => (c?.mark === "goal" && line(work, on) !== hud.objective ? { ...c, mark: lostMark(work, c.stage) } : c);
  const wolves = here ? place(wolfLoop({ objective: line("wolves", hunt), sub: hud.objectiveSub, answered: hunt === "done", sheathed: blade?.name }), "wolves", hunt) : null;
  const copper = here ? place(copperLoop({ objective: line("copper", ore), count, atBench: hud.station === "bench", answered: ore === "done" || ore === "over" ? ore : "" }), "copper", ore) : null;
  const solo = !!hud.online?.solo, worn = wornPiece(hud.items), spare = sparePiece(hud.items);
  // a first piece of armour, once the sword is made: by itself the first time, from the board after that
  const bare = here && !worn && (edge === "done" || edge === "over") && capTime(hud.level, solo, castleStep(hud.objective));
  const cover = here ? capLoop({ objective: hud.objective, solo, level: hud.level, count, atBench: hud.station === "bench", state: bare && cap === "" ? "new" : cap, spare: spare?.name, worn }) : null;
  const sword = here ? place(swordLoop({ objective: line("sword", edge), count, atForge: hud.station === "forge", made: edge === "done" || edge === "over" ? edge : "", next: cover && cover.stage !== "done" ? cover : undefined }), "sword", edge) : null;
  const inside = hud.zone === "castle";
  const castle = here || (inside && !!hud.online) ? castleLoop({ objective: hud.objective, inside, hunger: hud.hungerState, answered: keep === "done" }) : null;
  const penn = here ? pennLoop({ objective: hud.objective, count, picked: bees === "read", answered: bees === "done" }) : null;
  const bramble = here ? brambleLoop({ objective: hud.objective, picked: walk === "read", answered: walk === "done" }) : null;
  const road = wolves && wolves.stage !== "speak" ? wolves : first ?? wolves ?? copper ?? sword ?? cover ?? castle;
  // the errands are only ever here by the player's own choice: the one under way, else good news, else the one still to be asked for
  const errands = [penn, bramble].filter((c) => c !== null), rank = (c: LoopCard) => (c.stage === "speak" ? 2 : c.stage === "done" ? 1 : 0);
  // the morning after the first supper points up the castle road; work still in hand comes before it
  const castleAhead = !pathLost(hud.journal);
  const free = !road || road === castle || road.stage === "done";
  const morning = here && castleAhead && free ? dawnCard({ state: dawn, night: hud.night }) : null;
  const card = morning ?? errands.sort((a, b) => rank(a) - rank(b))[0] ?? road;
  // a phone on its side shows each step for a moment, then folds it: the folded line keeps the count; elsewhere the kept choice stands
  const fold = useFold(card ? card.title : null, SHORT_PHONE);
  const open = fold.phone ? fold.open : wide;
  const ate = hud.meal?.stage === "done";
  useEffect(() => { if (dawnBegins(dawn, ate, castleAhead)) markDawn("new"); }, [dawn, ate, castleAhead, markDawn]);
  // the board is next only once a night has passed
  const { state: seen, mark: markSeen } = useBoardRead(nightOf(who));
  const falling = dawn === "new" && nightfall(hud.hour);
  useEffect(() => { if (falling) markSeen("read"); }, [falling, markSeen]);
  const woke = dawn === "new" && nightPassed({ hour: hud.hour, night: hud.night, seen: seen === "read", slept: hud.toast === RESTED_TOAST });
  useEffect(() => { if (woke) markDawn("read"); }, [woke, markDawn]);
  useEffect(() => {
    if (dawn !== "done") return;
    const t = setTimeout(() => markDawn("over"), TAKEN_MS);
    return () => clearTimeout(t);
  }, [dawn, markDawn]);
  // the castle found without the board: nothing left to show
  const passed = dawn !== "" && dawn !== "over" && !castleAhead;
  useEffect(() => { if (passed) markDawn("over"); }, [passed, markDawn]);
  const stage = first?.stage;
  useBeat(questAnswered("q_wolves", hud.banner), hunt, markHunt, hunt === "read" ? undefined : wolves?.stage, "hide");
  useBeat(questAnswered("q_mara", hud.banner), ore, markOre, ore === "read" ? undefined : copper?.stage, "lantern");
  useBeat(count(SWORD_ID) > 0, edge, markEdge, edge === "read" ? undefined : sword?.stage);
  useEffect(() => { if (bare && cap === "") markCap("new"); }, [bare, cap, markCap]);
  const dressed = (cap === "new" || cap === "read") && !!worn;
  useEffect(() => { if (dressed) markCap("done"); }, [dressed, markCap]);
  useEffect(() => {
    if (cap !== "done") return;
    const t = setTimeout(() => markCap("over"), 60_000);
    return () => clearTimeout(t);
  }, [cap, markCap]);
  useBeat(questAnswered(CASTLE_ID, hud.banner), keep, markKeep, castle?.stage, "hat");
  useBeat(questAnswered(PENN_ID, hud.banner), bees, markBees, penn && penn.stage !== "speak" ? penn.stage : undefined, "honey");
  useBeat(questAnswered(BRAMBLE_ID, hud.banner), walk, markWalk, bramble && bramble.stage !== "speak" ? bramble.stage : undefined, "fire");
  // picked on the board and now taken: the objective line follows it, as the board said it would
  const taken = bees === "read" && pennTaken(hud.toast);
  useEffect(() => { if (taken) { markBees("new"); api.follow(PENN_ID); } }, [taken, markBees, api]);
  const sent = walk === "read" && brambleTaken(hud.toast);
  useEffect(() => { if (sent) { markWalk("new"); api.follow(BRAMBLE_ID); } }, [sent, markWalk, api]);
  const again = hunt === "read" || ore === "read" ? lostTaken(hud.toast) : null;
  useEffect(() => { if (again) { (again === "q_wolves" ? markHunt : markOre)("new"); api.follow(again); } }, [again, markHunt, markOre, api]);
  useGiveWay(wolves, stage === "done" ? "done" : state, mark);
  useGiveWay(copper, hunt, markHunt);
  useGiveWay(sword, ore, markOre);
  useGiveWay(cover, edge, markEdge);
  useGiveWay(castle, edge, markEdge);
  useGiveWay(castle, cap, markCap);
  useGiveWay(road, bees, markBees);
  useGiveWay(road, walk, markWalk);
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
  const sought = hud.objective === CASTLE_ROAD;
  useEffect(() => { setWaymark(sought); }, [sought]);
  useEffect(() => () => setWaymark(false), []);
  // the first real gear, shown off where it was made for as long as the news of it is fresh
  const armed = edge === "done", capped = cap === "done";
  useEffect(() => { setFitting("sword", armed); }, [armed]);
  useEffect(() => { setFitting("cap", capped); }, [capped]);
  useEffect(() => () => { setFitting("sword", false); setFitting("cap", false); }, []);
  const pad = usePad();
  // where the Second Bell's light stands, under whatever else is in hand: first-loop.css shows the one that is lit
  const light = Object.entries(LIGHT).map(([step, line]) => <span key={step} className="vm-lit-way" data-step={step}>{line}</span>);
  if (!card) return <>{children}{light}<ToyLead api={api} hud={hud} busy={!!((wolves?.stage === "speak" ? null : wolves) ?? copper ?? sword ?? cover)} /></>;
  const done = card.stage === "done", short = needShort(card.needs);
  // play bindings only: a menu, a chest or earthworks has taken the buttons by then
  const guide = pad && hud.mode === "play" && !hud.home?.chest && !hud.earth?.open
    ? firstLoopPadGuide({ stage: card.stage, title: card.title, act: card.act, mark: card.mark }, {
      attack: actionLabel("attack"),
      interact: actionLabel("interact"),
      craft: actionLabel("craft"),
      swap: actionLabel("swap"),
      gear: actionLabel("gear"),
    })
    : "";
  return (
    <>
    {morning && done && createPortal(<div className="vm-dawn-won" aria-hidden="true"><small>First dawn</small><b>Notice taken</b></div>, document.body)}
    <div className={`vm-objective vm-tracker vm-loop${open ? "" : " is-collapsed"}${done ? " is-done" : ""}`}>
      <button type="button" className="vm-tracker-head" aria-expanded={open} aria-label={`${card.title}. ${done ? "Complete" : `Step ${card.step} of ${card.of}`}. ${open ? "Hide" : "Show"} the details`}
        onClick={() => { if (fold.phone) return fold.toggle(); setWide(!open); save(OPEN_KEY, open ? "0" : "1"); }}>
        <i className="vm-tracker-mark" aria-hidden="true" />
        <b>{card.title}</b>
        {short && !open && <small className="vm-tracker-count">{short.id ? <ItemIcon id={short.id} size={16} /> : <Glyph name="target" size={16} />}{short.have}/{short.n}</small>}
        {!done && !short && <small className="vm-loop-of">{card.step}/{card.of}</small>}
        <i className="vm-tracker-chev" aria-hidden="true" />
      </button>
      {open && (
        <div className="vm-loop-body">
          {card.pay && <span className="vm-loop-pay">{card.pay}</span>}
          <span>{card.where}</span>
          {card.needs.length > 0 && (
            <div className="vm-loop-needs">
              {card.needs.map((n) => (
                <em key={n.name} className={n.have >= n.n ? "is-got" : ""} role="img" aria-label={firstLoopNeedLabel(n)}>{n.id ? <ItemIcon id={n.id} size={18} /> : <Glyph name="target" size={18} />}{n.name} {n.have}/{n.n}</em>
              ))}
            </div>
          )}
          {guide && <span>{guide}</span>}
        </div>
      )}
      {card.act && (
        <button type="button" className="vm-loop-act" onClick={() => (card.act === "craft" ? onCraft() : card.act === "wear" ? spare && api.equip(spare.uid) : blade && api.equip(blade.uid))}>
          <Glyph name={card.act === "equip" ? "sword" : "bag"} size={20} />{card.act === "craft" ? "Open crafting" : card.act === "wear" ? "Put it on" : "Equip it"}
        </button>
      )}
      <div className="vm-loop-pips" aria-hidden="true">
        {Array.from({ length: card.of }, (_, i) => <i key={i} className={done || i + 1 < card.step ? "is-past" : i + 1 === card.step ? "is-now" : ""} />)}
      </div>
      <span className="vm-loop-sr" role="status">{done ? card.title : `Step ${card.step} of ${card.of}: ${card.title}`}</span>
    </div>
    {light}
    <ToyLead api={api} hud={hud} busy={!!((wolves?.stage === "speak" ? null : wolves) ?? copper ?? sword ?? cover)} />
    </>
  );
}
