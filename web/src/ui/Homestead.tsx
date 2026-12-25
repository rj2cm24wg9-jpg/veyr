import { Axe, Hammer, RotateCw, X } from "lucide-react";
import { BUILD_GLYPHS } from "./homesteadGlyphs";
import { capacityLabel, costLabel, pieceLabel, settlementLabel, undiscoveredLabel } from "./buildHelp";
import { capacityAnnounced, capacityState, capacitySuffix } from "./capacityState";
import { CHEST_FULL_TEXT, chestFull, depositBlocked, depositLabelSuffix } from "./chestFull";
import { salvageEmptyText } from "./salvageEmpty";
import { settlementNeedMet, settlementNeedText } from "./settlementNeed";
import { materialHint, type Seeker } from "./materialHint";
import { aimHint, shortfall } from "./padBench";
import { useEffect, useRef } from "react";
import { PLAY_ITEMS } from "../game/data/items";
import type { GameApi, Hud } from "../game/Game";
import { BUILD, pieceKinds, price } from "../game/systems/homestead";
import { actionLabel } from "./PadGlyph";
import { codes, keyLabel, type Binding } from "../game/bindings";
import { usePanelFocus } from "./usePanelFocus";

const key = (action: Binding) => keyLabel(codes(action)[0]);

// Capacity readout (builder pieces, chest slots): count / limit,
// announced with what the numbers mean. The visible suffix warns
// when the readout is full or nearly full. capacityLabel already
// says ", full" at the limit, so the accessible name says it once.
function Capacity({ count, limit, unit }: { count: number; limit: number; unit: string }) {
  const state = capacityState(count, limit);
  const suffix = capacitySuffix(state);
  const label = capacityAnnounced(capacityLabel(count, limit, unit), state);
  return <span role="img" aria-label={label} title={label}>{count} / {limit}{suffix}</span>;
}


export function Homestead({ home, api, pad, seeker }: { home: NonNullable<Hud["home"]>; api: GameApi; pad: boolean; seeker?: Seeker }) {
  // LB and RB can pick a piece the list has scrolled past: bring it back into sight
  const picker = useRef<HTMLElement>(null);
  const { kind: picked, building: open } = home;
  useEffect(() => {
    if (pad) picker.current?.parentElement?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pad, picked, open]);
  if (home.chest) return <ChestPanel home={home} api={api} />;
  if (!home.enabled) return <aside className="vm-home-entry">Personal homesteads are available in Single Player and do not sync to online realms.</aside>;
  if (!home.building) return <button className="vm-home-entry vm-home-toggle" aria-label="Open homestead building" onClick={() => api.build("toggle")}><Hammer size={17} /> Homestead <kbd>{pad ? actionLabel("build") : key("build")}</kbd></button>;
  const { removing, valid, busy, status, kind: selected, count, limit, known, cost } = home;
  const kinds = pieceKinds();
  const knownSet = new Set(known);
  const undiscovered = undiscoveredLabel(kinds.length, known.length);
  const piece = BUILD[selected].name;
  const emptySalvage = salvageEmptyText(removing, cost.length);
  const settlement = home.settlement;
  const next = settlement.next;
  // by controller there is no pointer to ask with, so the panel says outright what is short and where it is
  const ids = price(selected);
  const fetch = pad && !removing ? shortfall(cost.map((c, i) => ({ ...c, id: ids[i]?.id ?? "" })), (id) => materialHint(id, seeker)) : "";
  return (
    <>
      <div className={`vm-home-reticle ${valid ? "is-valid" : "is-invalid"}`} aria-hidden="true" />
      {home.first && <div className={`vm-build-aim ${valid ? "is-valid" : "is-invalid"}`} aria-hidden="true">
        <strong><b>{valid ? "✓" : "✕"}</b> {removing ? "Salvage" : piece}{status ? ` · ${status}` : ""}</strong>
        <span>{pad ? aimHint(removing) : `Click ${removing ? "remove" : "place"} · ${key("rotate")} rotate · Wheel pick · ${key("salvage")} ${removing ? "build" : "salvage"}`}</span>
      </div>}
      <section className="vm-home-panel vm-builder" aria-label="Homestead building" data-piece-count={count} data-valid={valid}>
        <header>
          <div><small>VEYRMARCH · HOMESTEAD</small><h2>Homestead <Capacity count={count} limit={limit} unit="pieces placed" /></h2></div>
          <button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>
        </header>
        <div className="vm-build-picker" role="group" aria-label="Building pieces">
          <i ref={picker} hidden />
          {kinds.filter((kind) => knownSet.has(kind) || kind === selected).map((kind) => {
            const Glyph = BUILD_GLYPHS[kind] ?? Hammer;
            const def = BUILD[kind];
            return <button key={kind} aria-label={pieceLabel(def.name, def.cost, (id) => PLAY_ITEMS[id]?.name)} aria-pressed={kind === selected && !removing}
              onClick={() => api.build("select", kind)}><Glyph size={17} /><span>{def.name}</span></button>;
          })}
        </div>
        <div className="vm-settlement" role="img" aria-label={settlementLabel(settlement.name, next?.name ?? null, next?.needs ?? [])} data-tier={settlement.tier}>
          <strong>{settlement.name}</strong>
          {next && <span>Next: {next.name} · {next.needs.map((n) =>
            <em key={n.label} className={settlementNeedMet(n.have, n.need) ? "is-met" : ""}>{settlementNeedText(n.label, n.have, n.need)}</em>)}</span>}
        </div>
        {undiscovered && <small className="vm-build-help">{undiscovered}</small>}
        <div className="vm-build-read">
        <div className="vm-build-pricing" role="group" aria-label={removing ? "Salvage returns" : `${piece} cost`} title={removing ? "Half of each material, rounded down" : "Available / needed"}>
          <strong>{removing ? "Salvage" : piece}</strong>
          {cost.map(({ name, n, have }) => <span key={name} role="img" aria-label={costLabel(name, n, have, removing)} className={!removing && have < n ? "is-invalid" : ""}>{name} {removing ? `+${n}` : `${have}/${n}`}</span>)}
          {emptySalvage && <span>{emptySalvage}</span>}
        </div>
        <p aria-live="polite" className={`vm-build-status ${valid ? "is-valid" : ""}`}>{status || (removing ? "Ready to salvage" : "Ready to place")}</p>
        {fetch && <p className="vm-craft-where need vm-build-fetch">{fetch}</p>}
        </div>
        <div className="vm-build-actions">
          <button aria-label={`Rotate ${piece}`} onClick={() => api.build("rotate")}><RotateCw size={15} /> Rotate <kbd>{pad ? "Y" : key("rotate")}</kbd></button>
          <button aria-label={removing ? "Leave salvage mode" : "Enter salvage mode"} aria-pressed={removing} onClick={() => api.build("removal")}><Axe size={15} /> Salvage {!pad && <kbd>{key("salvage")}</kbd>}</button>
          <button aria-label={`${removing ? "Remove piece" : `Place ${piece}`}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`} disabled={!valid || busy} onClick={() => api.build("place")}>{removing ? "Remove" : "Place"} <kbd>{pad ? "A" : key("place")}</kbd></button>
        </div>
        <small className="vm-build-help">{pad ? "Right stick to aim · D-pad up and down for distance · LB / RB to pick" : (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? `Tap the ground to aim, then Place` : `${home.first ? "Look" : "Aim"} and click to place · ${key("previous")} / ${key("next")} pick`)}</small>
      </section>
    </>
  );
}

function ChestPanel({ home, api }: { home: NonNullable<Hud["home"]>; api: GameApi }) {
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const chest = home.chest;
  if (!chest) return null;
  const { busy } = home;
  const { stock, bag } = chest;
  const full = chestFull(stock.length, chest.slots);
  return (
    <div className="vm-home-modal" role="dialog" aria-modal="true" aria-label={chest.name}>
      <section className="vm-home-panel vm-storage vm-scroll" onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.target !== (event.shiftKey ? first : last)) return;
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }}>
        <header><div><small>VEYRMARCH · HOMESTEAD</small><h2>{chest.name} <Capacity count={stock.length} limit={chest.slots} unit="slots used" /></h2>{full && <p>{CHEST_FULL_TEXT}</p>}</div><button ref={closeRef} aria-label={`Close ${chest.name}`} onClick={() => api.build("closeChest")}><X size={18} /></button></header>
        <p>Transfer one item at a time. Equipped, modified and key items stay with you.</p>
        <div className="vm-storage-columns">
          <section aria-label="Chest contents"><h3>In the chest</h3>{stock.length === 0 && <p>Nothing stored yet.</p>}
            {stock.map(({ id, name, n }) => <button key={id} disabled={busy} onClick={() => api.chest("withdraw", id)} aria-label={`Take ${name}, ${n} stored${busy ? ", busy" : ""}`}>{name} <span>×{n} ↗</span></button>)}
          </section>
          <section aria-label="Bag contents"><h3>In your bag</h3>{full && <p>{CHEST_FULL_TEXT}</p>}{bag.length === 0 && <p>No storable items.</p>}
            {bag.map(({ id, name }) => {
              const blocked = depositBlocked(full, stock.find((s) => s.id === id)?.n);
              const depositSuffix = depositLabelSuffix(blocked);
              return <button key={id} disabled={busy || blocked} onClick={() => api.chest("deposit", id)} aria-label={`Store ${name}${busy ? ", busy" : ""}${depositSuffix}`}>{name}<span>↙</span></button>;
            })}
          </section>
        </div>
      </section>
    </div>
  );
}
