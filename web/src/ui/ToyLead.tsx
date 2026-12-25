import { PadGlyph } from "./PadGlyph";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { GameApi, Hud } from "../game/Game";
import { codes, keyLabel } from "../game/bindings";
import { PICK_DONE_MS, pickCard, pickNext, pickStep, type PickState } from "../game/systems/pick-lead.ts";
import { HOME_TOAST_MS, shelterCard, shelterNext, type ShelterState } from "../game/systems/shelter-lead.ts";
import { heard } from "../game/data/second-bell.ts";
import { BOX_TOAST, FOUND_MS, opened, soldierLies, toyCard, type ToyState } from "../game/systems/toy-lead.ts";
import { SPOTS, setToy, toyWay } from "../game/world/toy-way";
import { pickOf, shelterOf, toyOf, useBoardRead } from "./boardRead";
import { Glyph } from "./icons";
import { toyDistLabel } from "./toyDistLabel";
import { toyLeadPadGuide } from "./toyLeadPadGuide";
import { useFold } from "./useFold";
import "./toy-lead.css";

/** A newcomer's side leads, one card at a time: the chest by the home door, and the soldier on the road with the box it points to. */
/** `busy`: Sera's wolves (once taken), Mara's copper, the sword or the armour is in hand, and one task shows at a time. */
export function ToyLead({ api, hud, busy }: { api: GameApi; hud: Hud; busy: boolean }) {
  const who = `${hud.online?.code ?? ""}.${hud.name}`;
  const { state: kept, mark } = useBoardRead(toyOf(who));
  const state = (kept === "read" || kept === "done" || kept === "over" ? kept : "") as ToyState;
  const here = hud.zone === "over" && !!hud.online && !hud.home?.building && !hud.prologue;
  // for the Journal: Tanic has seen the knife (game/world/second-bell.ts takes it from here)
  // and whether there is a pick to carry to the copper, for the light over it
  useEffect(() => {
    heard.edge = hud.ember;
    heard.pick = hud.items.some((i) => i.id.endsWith("_pick") && i.count > 0);
  });
  const lies = here && soldierLies(state, hud);
  const seeking = here && state === "read";

  // the shelter: the bedroll and chest by the home door
  const { state: homeKept, mark: markHome } = useBoardRead(shelterOf(who));
  const shelter = (homeKept === "read" || homeKept === "done" || homeKept === "over" ? homeKept : "") as ShelterState;
  useEffect(() => {
    if (!here) return;
    const next = shelterNext(shelter, { ember: hud.ember, level: hud.level, open: hud.homeChest });
    if (next !== shelter) markHome(next);
  }, [here, shelter, hud.ember, hud.level, hud.homeChest, markHome]);
  useEffect(() => {
    if (shelter !== "done") return;
    const t = setTimeout(() => markHome("over"), HOME_TOAST_MS);
    return () => clearTimeout(t);
  }, [shelter, markHome]);
  // one side card at a time: a soldier picked up is followed first, and the supper card has the place while it is up
  const atHome = here && !seeking && state !== "done" && !hud.meal ? shelterCard(shelter) : null;
  // then the first stone pick, from what the chest held to the first stone
  const { state: pickKept, mark: markPick } = useBoardRead(pickOf(who));
  const picking = (pickKept === "read" || pickKept === "done" || pickKept === "over" ? pickKept : "") as PickState;
  const carried = {
    hasPick: hud.items.some((i) => i.id.endsWith("_pick") && i.count > 0),
    count: (id: string) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0),
  };
  const step = pickStep(carried);
  useEffect(() => {
    if (!here) return;
    const next = pickNext(picking, { ...carried, ember: hud.ember, level: hud.level, chest: hud.homeChest });
    if (next !== picking) markPick(next);
  });
  useEffect(() => {
    if (picking !== "done") return;
    const t = setTimeout(() => markPick("over"), PICK_DONE_MS);
    return () => clearTimeout(t);
  }, [picking, markPick]);
  // made on Mara's say-so: the errand carries on from there, with no detour to stone
  const overtaken = busy && picking === "read" && carried.hasPick;
  useEffect(() => { if (overtaken) markPick("over"); }, [overtaken, markPick]);
  const atBench = hud.station === "bench";
  const trail = here && !busy && !seeking && state !== "done" && !atHome && !hud.meal ? pickCard(picking, carried, atBench) : null;

  const spots = atHome && !atHome.done ? SPOTS.chest : trail && !trail.done && step ? SPOTS[step] : null;

  const first = hud.view.first, wide = innerWidth >= innerHeight;
  const [way, setWay] = useState<ReturnType<typeof toyWay>>(null);
  useEffect(() => {
    if (!lies && !seeking && !spots) return setWay(null);
    // while nothing is being drawn the last reading stands
    const t = setInterval(() => { const w = toyWay({ first, wide }, performance.now(), spots ?? []); if (w) setWay(w); }, 150);
    return () => clearInterval(t);
  }, [lies, seeking, spots, first, wide]);

  // the box opened, whether or not anyone was looking for it
  const found = hud.toast === BOX_TOAST;
  useEffect(() => { if (found) mark(opened(state)); }, [found, state, mark]);
  useEffect(() => {
    if (state !== "done") return;
    const t = setTimeout(() => mark("over"), FOUND_MS);
    return () => clearTimeout(t);
  }, [state, mark]);
  // standing on the spot with nothing to open: it was emptied before the soldier was found
  const empty = seeking && !!way && way.box.dist < 1.6 && !hud.prompt;
  useEffect(() => {
    if (!empty) return;
    const t = setTimeout(() => mark("over"), 4_000);
    return () => clearTimeout(t);
  }, [empty, mark]);

  const near = lies && !!way && way.toy.dist < 2.4 && !hud.prompt && !hud.home?.chest;
  useEffect(() => {
    if (!near) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || !codes("interact").includes(e.code) || (e.target as HTMLElement)?.closest?.("input, textarea")) return;
      mark("read");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [near, mark]);

  // the supper card has this place on the screen while it is up
  const toy = here && !hud.meal ? toyCard(state) : null;
  const card = toy ?? atHome ?? trail;
  const { phone, open, toggle } = useFold(card ? card.title : null);
  // the last reading may be for the step before this one: show none until it has caught up
  const to = toy ? way?.box : way?.goal && spots?.some((p) => p === way.goal!.at) ? way.goal : undefined;
  // the pickup button already shows interact; this is only how to walk the arrow
  const guide = toyLeadPadGuide(hud.pad, !!(toy && !toy.done && to));
  const aim = to && !toy ? (to as NonNullable<typeof way>["goal"]).at : null;
  useEffect(() => { setToy({ lies, seeking, goal: aim, listening: !!spots }); return () => setToy({ lies: false, seeking: false, goal: null, listening: false }); }, [lies, seeking, aim, !!spots]);
  // out of the tracker's column: the button and the card take the places the game's own do
  return createPortal(
    <>
      {near && (
        <div className="vm-cluster vm-nb-cluster">
          <button type="button" className="vm-btn vm-prompt" onClick={() => mark("read")}>
            <Glyph name="bag" size={22} />
            <span>Pick up the toy soldier</span>
            {hud.pad ? <PadGlyph action="interact" /> : <kbd aria-hidden="true">{keyLabel(codes("interact")[0])}</kbd>}
          </button>
        </div>
      )}
      {card && (
        <div className={`vm-toy${card.done ? " is-done" : ""}${open ? "" : " is-folded"}`} role="status">
          {phone && <button type="button" className="vm-fold" aria-expanded={open} aria-label={`${card.title}. ${open ? "Hide" : "Show"} the details`} onClick={toggle} />}
          <b>{card.title}</b>
          <span>{card.sub}</span>
          {!card.done && to && !(card === trail && step === "make" && atBench) && (
            <em>
              <i style={{ transform: `rotate(${to.turn}rad)` }} aria-hidden="true">▲</i>
              {toyDistLabel(to.dist)}
            </em>
          )}
          {guide && <span>{guide}</span>}
        </div>
      )}
    </>,
    document.querySelector(".vm-root") ?? document.body,
  );
}
