import { Axe, Hammer, RotateCw, X } from "lucide-react";
import { BUILD_GLYPHS } from "./homesteadGlyphs";
import { capacityLabel, costLabel, pieceLabel, settlementLabel, undiscoveredLabel } from "./buildHelp";
import { PLAY_ITEMS } from "../game/data/items";
import type { GameApi, Hud } from "../game/Game";
import { BUILD, pieceKinds } from "../game/systems/homestead";
import { codes, keyLabel, type Binding } from "../game/bindings";
import { usePanelFocus } from "./usePanelFocus";

const key = (action: Binding) => keyLabel(codes(action)[0]);

// Capacity readout (builder pieces, chest slots): count / limit,
// announced with what the numbers mean. The label is computed once
// for aria-label and title.
function Capacity({ count, limit, unit }: { count: number; limit: number; unit: string }) {
  const label = capacityLabel(count, limit, unit);
  return <span role="img" aria-label={label} title={label}>{count} / {limit}</span>;
}


export function Homestead({ home, api, pad }: { home: NonNullable<Hud["home"]>; api: GameApi; pad: boolean }) {
  if (home.chest) return <ChestPanel home={home} api={api} />;
  if (!home.enabled) return <aside className="vm-home-entry">Personal homesteads are available in Single Player and do not sync to online realms.</aside>;
  if (!home.building) return <button className="vm-home-entry vm-home-toggle" aria-label="Open homestead building" onClick={() => api.build("toggle")}><Hammer size={17} /> Homestead <kbd>{pad ? "L3" : key("build")}</kbd></button>;
  const kinds = pieceKinds();
  const undiscovered = undiscoveredLabel(kinds.length, home.known.length);
  return (
    <>
      <div className="vm-home-reticle" aria-hidden="true" />
      <section className="vm-home-panel vm-builder" aria-label="Homestead building" data-piece-count={home.count} data-valid={home.valid}>
        <header>
          <div><small>VEYRMARCH · HOMESTEAD</small><h2>Homestead <Capacity count={home.count} limit={home.limit} unit="pieces placed" /></h2></div>
          <button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>
        </header>
        <div className="vm-build-picker" role="group" aria-label="Building pieces">
          {kinds.filter((kind) => home.known.includes(kind) || kind === home.kind).map((kind) => {
            const Glyph = BUILD_GLYPHS[kind] ?? Hammer;
            return <button key={kind} aria-label={pieceLabel(BUILD[kind].name, BUILD[kind].cost, (id) => PLAY_ITEMS[id]?.name)} aria-pressed={kind === home.kind && !home.removing}
              onClick={() => api.build("select", kind)}><Glyph size={17} /><span>{BUILD[kind].name}</span></button>;
          })}
        </div>
        <div className="vm-settlement" role="img" aria-label={settlementLabel(home.settlement.name, home.settlement.next?.name ?? null, home.settlement.next?.needs ?? [])} data-tier={home.settlement.tier}>
          <strong>{home.settlement.name}</strong>
          {home.settlement.next && <span>Next: {home.settlement.next.name} · {home.settlement.next.needs.map((n) =>
            <em key={n.label} className={n.have >= n.need ? "is-met" : ""}>{n.label} {Math.min(n.have, n.need)}/{n.need}</em>)}</span>}
        </div>
        {undiscovered && <small className="vm-build-help">{undiscovered}</small>}
        <div className="vm-build-pricing" role="group" aria-label={home.removing ? "Salvage returns" : `${BUILD[home.kind].name} cost`} title={home.removing ? "Half of each material, rounded down" : "Available / needed"}>
          <strong>{home.removing ? "Salvage" : BUILD[home.kind].name}</strong>
          {home.cost.map(({ name, n, have }) => <span key={name} role="img" aria-label={costLabel(name, n, have, home.removing)} className={!home.removing && have < n ? "is-invalid" : ""}>{name} {home.removing ? `+${n}` : `${have}/${n}`}</span>)}
        </div>
        <p aria-live="polite" className={`vm-build-status ${home.valid ? "is-valid" : ""}`}>{home.status || (home.removing ? "Ready to salvage" : "Ready to place")}</p>
        <div className="vm-build-actions">
          <button aria-label={`Rotate ${BUILD[home.kind].name}`} onClick={() => api.build("rotate")}><RotateCw size={15} /> Rotate <kbd>{pad ? "Y" : key("rotate")}</kbd></button>
          <button aria-label={home.removing ? "Leave salvage mode" : "Enter salvage mode"} aria-pressed={home.removing} onClick={() => api.build("removal")}><Axe size={15} /> Salvage {!pad && <kbd>{key("salvage")}</kbd>}</button>
          <button aria-label={`${home.removing ? "Remove piece" : `Place ${BUILD[home.kind].name}`}${home.busy ? ", busy" : !home.valid ? `, ${home.status || "not ready"}` : ""}`} disabled={!home.valid || home.busy} onClick={() => api.build("place")}>{home.removing ? "Remove" : "Place"} <kbd>{pad ? "A" : key("place")}</kbd></button>
        </div>
        <small className="vm-build-help">{pad ? "Right stick to aim · ← / → pick" : (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? `Tap the ground to aim, then Place` : `Aim and click to place · ${key("previous")} / ${key("next")} pick`)}</small>
      </section>
    </>
  );
}

function ChestPanel({ home, api }: { home: NonNullable<Hud["home"]>; api: GameApi }) {
  const closeRef = usePanelFocus<HTMLButtonElement>();
  if (!home.chest) return null;
  return (
    <div className="vm-home-modal" role="dialog" aria-modal="true" aria-label={home.chest.name}>
      <section className="vm-home-panel vm-storage vm-scroll" onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.target !== (event.shiftKey ? first : last)) return;
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }}>
        <header><div><small>VEYRMARCH · HOMESTEAD</small><h2>{home.chest.name} <Capacity count={home.chest.stock.length} limit={home.chest.slots} unit="slots used" /></h2></div><button ref={closeRef} aria-label={`Close ${home.chest.name}`} onClick={() => api.build("closeChest")}><X size={18} /></button></header>
        <p>Transfer one item at a time. Equipped, modified and key items stay with you.</p>
        <div className="vm-storage-columns">
          <section aria-label="Chest contents"><h3>In the chest</h3>{home.chest.stock.length === 0 && <p>Nothing stored yet.</p>}
            {home.chest.stock.map(({ id, name, n }) => <button key={id} disabled={home.busy} onClick={() => api.chest("withdraw", id)} aria-label={`Take ${name}, ${n} stored${home.busy ? ", busy" : ""}`}>{name} <span>×{n} ↗</span></button>)}
          </section>
          <section aria-label="Bag contents"><h3>In your bag</h3>{home.chest.bag.length === 0 && <p>No storable items.</p>}
            {home.chest.bag.map(({ id, name }) => <button key={id} disabled={home.busy} onClick={() => api.chest("deposit", id)} aria-label={`Store ${name}${home.busy ? ", busy" : ""}`}>{name}<span>↙</span></button>)}
          </section>
        </div>
      </section>
    </div>
  );
}
