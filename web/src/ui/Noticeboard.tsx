import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GameApi, Hud } from "../game/Game";
import { codes, keyLabel } from "../game/bindings";
import { boardTally, firstTen, type Notice } from "../game/systems/first-ten.ts";
import { capTime, sparePiece, wornPiece } from "../game/systems/cap-loop.ts";
import { CASTLE_ID } from "../game/systems/castle-loop.ts";
import { BRAMBLE_ID } from "../game/systems/bramble-loop.ts";
import { LOST, guided, pathLost } from "../game/systems/lost-path.ts";
import { PENN_ID } from "../game/systems/penn-loop.ts";
import { SWORD_ID } from "../game/systems/sword-loop.ts";
import { REACH, canRead } from "../game/world/noticeboard-sight";
import { boardRead, markBoard, nextRead, capOf, castleOf, copperOf, dawnOf, brambleOf, pennOf, swordOf, useBoardRead, wolvesOf } from "./boardRead";
import { Glyph, ItemIcon } from "./icons";
import { needChip } from "./needChip";
import { usePanelFocus } from "./usePanelFocus";
import { noticeActionLabel, noticeJournalLabel } from "./noticeActionLabel";
import "./noticeboard.css";

/**
 * Hearthfen's noticeboard. It opens as the Journal does (the same game mode, so the same quest data and the same close),
 * and draws the first ten minutes instead of the full book.
 */
const ask = { board: false };
function read(api: GameApi) {
  ask.board = true;
  api.journal();
}

/** The gold button (and the Interact key) while standing up to the board with nothing else in reach. */
export function NoticeboardPrompt({ api, hud }: { api: GameApi; hud: Hud }) {
  const [near, setNear] = useState(false);
  const first = !!hud.view.first;
  const there = hud.zone === "over" && !!hud.online;
  useEffect(() => {
    if (!there) return setNear(false);
    const t = setInterval(() => setNear(canRead(first ? REACH.first : innerHeight > innerWidth ? REACH.tall : REACH.wide, performance.now())), 150);
    return () => clearInterval(t);
  }, [there, first]);
  // not hidden "in combat": the game says so for as long as any foe is still after the player, even one stuck outside the stakes
  const show = near && there && !hud.prompt && !hud.home?.building && !hud.home?.chest;
  useEffect(() => {
    if (!show) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || !codes("interact").includes(e.code) || (e.target as HTMLElement)?.closest?.("input, textarea")) return;
      read(api);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [show, api]);
  if (!show) return null;
  return (
    <div className="vm-cluster vm-nb-cluster">
      <button type="button" className="vm-btn vm-prompt" onClick={() => read(api)}>
        <Glyph name="book" size={22} />
        <span>Read the noticeboard</span>
        {!hud.pad && <kbd aria-hidden="true">{keyLabel(codes("interact")[0])}</kbd>}
      </button>
    </div>
  );
}

/** In the Journal's place: the board if that is what was opened, otherwise the Journal passed in. */
export function NoticeboardOr({ api, hud, children }: { api: GameApi; hud: Hud; children: ReactNode }) {
  const [board, setBoard] = useState(() => ask.board);
  useEffect(() => { ask.board = false; }, []);
  return board ? <Noticeboard api={api} hud={hud} onJournal={() => setBoard(false)} /> : <>{children}</>;
}

const STAMP: Record<Notice["state"], string> = { done: "Done", now: "Start here", open: "Open", later: "Later" };

function Noticeboard({ api, hud, onJournal }: { api: GameApi; hud: Hud; onJournal: () => void }) {
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const solo = !!hud.online?.solo, road = hud.journal.find((j) => j.id === CASTLE_ID), worn = wornPiece(hud.items);
  const bare = !worn && !sparePiece(hud.items) && !!road && !road.done && capTime(hud.level, solo, road.stepN - 1);
  const notices = firstTen({ journal: hud.journal, level: hud.level, solo, bare, count: (id) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0) });
  const { done, of } = boardTally(notices);
  const next = notices.find((n) => n.state === "now");
  const who = `${hud.online?.code ?? ""}.${hud.name}`;
  // what the board says is settled as it opens, so reading it does not change the words under the reader
  const [closing] = useState(() => hud.ember && ["new", "read"].includes(boardRead(who)));
  const quiet = notices.some((n) => n.id === "q_wolves" && n.state === "done");
  const [second] = useState(() => quiet && ["new", "read", "done"].includes(boardRead(wolvesOf(who))));
  const paid = notices.some((n) => n.id === "q_mara" && n.state === "done");
  const [third] = useState(() => paid && ["new", "read", "done"].includes(boardRead(copperOf(who))));
  const armed = hud.items.some((i) => i.id === SWORD_ID);
  const [fourth] = useState(() => armed && ["new", "read", "done"].includes(boardRead(swordOf(who))));
  const cap = useBoardRead(capOf(who));
  const [dressed] = useState(() => !!worn && ["new", "read", "done"].includes(boardRead(capOf(who))));
  // the morning after the first supper: the castle notice is new, and taken from here
  const morning = useBoardRead(dawnOf(who));
  const [fresh] = useState(() => boardRead(dawnOf(who)) === "read" && quiet && notices.some((n) => n.id === CASTLE_ID && n.state !== "done"));
  const take = () => { morning.mark("done"); api.follow(CASTLE_ID); api.press("close"); };
  const beaten = notices.some((n) => n.id === CASTLE_ID && n.state === "done");
  const [sixth] = useState(() => beaten && ["new", "done"].includes(boardRead(castleOf(who))));
  const smoked = notices.some((n) => n.id === PENN_ID && n.state === "done");
  const [fifth] = useState(() => smoked && ["new", "read", "done"].includes(boardRead(pennOf(who))));
  const walked = notices.some((n) => n.id === BRAMBLE_ID && n.state === "done");
  const [seventh] = useState(() => walked && ["new", "read", "done"].includes(boardRead(brambleOf(who))));
  const errand: Record<string, ReturnType<typeof useBoardRead>> = { [PENN_ID]: useBoardRead(pennOf(who)), [BRAMBLE_ID]: useBoardRead(brambleOf(who)), q_wolves: useBoardRead(wolvesOf(who)), q_mara: useBoardRead(copperOf(who)), [CASTLE_ID]: useBoardRead(swordOf(who)) };
  const lost = pathLost(hud.journal) && !guided(hud.objective);
  // Tanic's knife comes before any errand; after that, each can be picked once it is open, one at a time. Sera's and Mara's work, and the sword,
  // are on the objective line by itself, until the player has been to the castle: then it can be put back from here
  const pick = (n: Notice) => {
    // the first armour comes by itself, and can be put back and taken up again
    if (n.arm === "cap") return { on: cap.state === "new" || cap.state === "read", set: (on: boolean) => cap.mark(on ? "new" : "over") };
    const own = errand[n.id];
    if (!own || (LOST[n.id] && !lost) || notices[0].state !== "done" || (n.id === CASTLE_ID ? n.arm !== "sword" : n.taken) || n.gate || n.state === "done") return undefined;
    return { on: own.state === "read", set: (on: boolean) => {
      if (on) for (const o of Object.values(errand)) if (o !== own && o.state === "read") o.mark("");
      own.mark(on ? "read" : "");
    } };
  };
  // its giver was spoken to while nobody was looking: it is under way, not still to be asked for
  const stale = Object.keys(errand).find((id) => id !== CASTLE_ID && errand[id].state === "read" && notices.some((n) => n.id === id && n.taken));
  useEffect(() => { if (stale) errand[stale].mark("new"); }, [stale]);
  useEffect(() => { if (smoked) markBoard(pennOf(who), "over"); }, [who, smoked]);
  useEffect(() => { if (walked) markBoard(brambleOf(who), "over"); }, [who, walked]);
  const news: [boolean, string, string][] = [ // the newest first; one is enough
    [seventh, "Timber over Stone answered.", "Captain Bramble has lit a watch-fire at the board's foot."],
    [sixth, "The castle is quiet.", "Cookie is beaten, and his hat sits on the board's roof."],
    [fifth, "Smoke and Bees answered.", "Old Penn has left a skep and honey on the board's shelf."],
    [dressed, "Dressed for the road.", "Your first armour is on."],
    [fourth, "Armed for the road.", "Your Copper Sword is made."],
    [third, "Third notice answered.", "Mara has hung a copper lantern by the board."],
    [second, "Second notice answered.", "Sera has hung a wolf's hide by the board."],
    [closing, "First notice answered.", "Tanic has seen your knife."],
  ];
  const won = news.find(([on]) => on);
  // answered on another device: the board catches up, and what was hung for it goes up here too
  useEffect(() => { if (quiet) markBoard(wolvesOf(who), "over"); }, [who, quiet]);
  useEffect(() => { if (paid) markBoard(copperOf(who), "over"); }, [who, paid]);
  useEffect(() => { if (fourth) markBoard(swordOf(who), "over"); }, [who, fourth]);
  useEffect(() => { if (dressed) markBoard(capOf(who), "over"); }, [who, dressed]);
  useEffect(() => { if (beaten) markBoard(castleOf(who), "over"); }, [who, beaten]);
  useEffect(() => markBoard(who, nextRead(boardRead(who), hud.ember)), [who, hud.ember]);
  const journalLabel = noticeJournalLabel();
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel wide vm-game-menu vm-nb" role="dialog" aria-modal="true" aria-label="Hearthfen noticeboard">
        <div className="vm-panel-head">
          <h2>Hearthfen noticeboard</h2>
          <button ref={closeRef} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        {won && <p className="vm-nb-won" role="status"><b>{won[1]}</b> {won[2]}{next && ` Next: ${next.title}, for ${next.giver}.`}</p>}
        <p className="vm-nb-lead">{done === of ? "Every notice here is answered. The road is yours." : `Work for a newcomer, in the order it is best done. ${done} of ${of} done.`}</p>
        <ol className="vm-nb-list vm-scroll">
          {notices.map((n) => <Pinned key={n.id} n={n} onFollow={() => api.follow(n.id)} pick={pick(n)} take={fresh && n.id === CASTLE_ID ? take : undefined} />)}
        </ol>
        <button type="button" className="vm-mbtn vm-nb-journal" onClick={onJournal} title={journalLabel} aria-label={journalLabel}>Open the Journal</button>
      </div>
    </div>
  );
}

/** `pick`: work off the main path, put on the objective line from here before its giver has been spoken to. */
function Pinned({ n, onFollow, pick, take }: { n: Notice; onFollow: () => void; pick?: { on: boolean; set: (on: boolean) => void }; take?: () => void }) {
  const at = useRef<HTMLLIElement>(null);
  // under the answered notices on a small screen: bring the new one into view
  useEffect(() => { if (take) at.current?.scrollIntoView({ block: "nearest" }); }, []);
  const live = n.state === "now" || n.begun || !!pick?.on;
  const step = n.steps.find((s) => s.state === "now");
  const takeLabel = noticeActionLabel("take", n.title);
  const showLabel = noticeActionLabel("show", n.title);
  const putLabel = noticeActionLabel("put", n.title);
  return (
    <li ref={at} className={`vm-nb-note is-${n.state}${take ? " is-fresh" : ""}`} aria-current={n.state === "now" ? "step" : undefined}>
      <div className="vm-nb-top">
        <b>{n.title}</b>
        <em className="vm-nb-stamp">{take ? "New this morning" : pick?.on ? "Picked" : n.begun ? "Under way" : STAMP[n.state]}</em>
      </div>
      {n.state !== "done" && <q>{n.plea}</q>}
      {live && (
        <ol className="vm-nb-steps">
          {n.steps.map((s) => (
            <li key={s.text} className={`is-${s.state}`}>
              <span>{s.text}{s.progress && <i>{s.progress}</i>}<span className="vm-nb-sr">{s.state === "done" ? ", done" : ""}</span></span>
              {s.state === "now" && <small>{s.where}</small>}
              {s.state === "now" && n.needs.length > 0 && (
                <span className="vm-nb-needs">
                  {n.needs.map((i) => {
                    const chip = needChip(i.name, i.have, i.n);
                    return <span key={i.id} className={i.have >= i.n ? "is-got" : ""} aria-label={chip.label}><ItemIcon id={i.id} size={22} />{i.name} {i.have}/{i.n}</span>;
                  })}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {take && <button type="button" className="vm-mbtn vm-nb-take" onClick={take} title={takeLabel} aria-label={takeLabel}>Take this work</button>}
      {!live && n.state !== "done" && step && <p className="vm-nb-go">{n.gate || `${step.text}. ${step.where}`}</p>}
      <div className="vm-nb-foot">
        <span>{n.giver}</span>
        <span>{n.pay}</span>
      </div>
      {pick && (pick.on
        ? <span className="vm-nb-track">On your objective line<button type="button" className="vm-mbtn small vm-nb-follow" onClick={() => pick.set(false)} title={putLabel} aria-label={putLabel}>Put it back</button></span>
        : <button type="button" className="vm-mbtn small vm-nb-follow" onClick={() => pick.set(true)} title={showLabel} aria-label={showLabel}>Show on objective line</button>)}
      {live && n.taken && !pick && (n.tracked
        ? <span className="vm-nb-track">On your objective line</span>
        : <button type="button" className="vm-mbtn small vm-nb-follow" onClick={onFollow} title={showLabel} aria-label={showLabel}>Show on objective line</button>)}
    </li>
  );
}
