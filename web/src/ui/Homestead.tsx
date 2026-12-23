import { Axe, Hammer, RotateCw, X } from "lucide-react";
import { BUILD_GLYPHS } from "./homesteadGlyphs";
import { costLabel, pieceLabel, settlementLabel, undiscoveredLabel } from "./buildHelp";
import { PLAY_ITEMS } from "../game/data/items";
import type { GameApi, Hud } from "../game/Game";
import { BUILD, pieceKinds } from "../game/systems/homestead";
import { codes, keyLabel, type Binding } from "../game/bindings";
import { Storage } from "./Storage";
import { Capacity } from "./Capacity";

const key = (action: Binding) => keyLabel(codes(action)[0]);

export function Homestead({ home, hud, api, pad }: { home: NonNullable<Hud["home"]>; hud: Hud; api: GameApi; pad: boolean }) {
  if (home.chest) return <Storage home={home} hud={hud} api={api} />;
  if (!home.enabled) return <aside className="vm-home-entry">Personal homesteads are available in Single Player and do not sync to online realms.</aside>;
  if (!home.building) return <button className="vm-home-entry vm-home-toggle" aria-label="Open homestead building" onClick={() => api.build("toggle")}><Hammer size={17} /> Homestead <kbd>{pad ? "L3" : key("build")}</kbd></button>;
  const { removing, valid, busy, status, kind: selected, count, limit, known, cost } = home;
  const kinds = pieceKinds();
  const knownSet = new Set(known);
  const undiscovered = undiscoveredLabel(kinds.length, known.length);
  const piece = BUILD[selected].name;
  const settlement = home.settlement;
  const next = settlement.next;
  return (
    <>
      <div className="vm-home-reticle" aria-hidden="true" />
      <section className="vm-home-panel vm-builder" aria-label="Homestead building" data-piece-count={count} data-valid={valid}>
        <header>
          <div><small>VEYRMARCH · HOMESTEAD</small><h2>Homestead <Capacity count={count} limit={limit} unit="pieces placed" /></h2></div>
          <button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>
        </header>
        <div className="vm-build-picker" role="group" aria-label="Building pieces">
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
            <em key={n.label} className={n.have >= n.need ? "is-met" : ""}>{n.label} {Math.min(n.have, n.need)}/{n.need}</em>)}</span>}
        </div>
        {undiscovered && <small className="vm-build-help">{undiscovered}</small>}
        <div className="vm-build-pricing" role="group" aria-label={removing ? "Salvage returns" : `${piece} cost`} title={removing ? "Half of each material, rounded down" : "Available / needed"}>
          <strong>{removing ? "Salvage" : piece}</strong>
          {cost.map(({ name, n, have }) => <span key={name} role="img" aria-label={costLabel(name, n, have, removing)} className={!removing && have < n ? "is-invalid" : ""}>{name} {removing ? `+${n}` : `${have}/${n}`}</span>)}
        </div>
        <p aria-live="polite" className={`vm-build-status ${valid ? "is-valid" : ""}`}>{status || (removing ? "Ready to salvage" : "Ready to place")}</p>
        <div className="vm-build-actions">
          <button aria-label={`Rotate ${piece}`} onClick={() => api.build("rotate")}><RotateCw size={15} /> Rotate <kbd>{pad ? "Y" : key("rotate")}</kbd></button>
          <button aria-label={removing ? "Leave salvage mode" : "Enter salvage mode"} aria-pressed={removing} onClick={() => api.build("removal")}><Axe size={15} /> Salvage {!pad && <kbd>{key("salvage")}</kbd>}</button>
          <button aria-label={`${removing ? "Remove piece" : `Place ${piece}`}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`} disabled={!valid || busy} onClick={() => api.build("place")}>{removing ? "Remove" : "Place"} <kbd>{pad ? "A" : key("place")}</kbd></button>
        </div>
        <small className="vm-build-help">{pad ? "Right stick to aim · ← / → pick" : (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? `Tap the ground to aim, then Place` : `Aim and click to place · ${key("previous")} / ${key("next")} pick`)}</small>
      </section>
    </>
  );
}
