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
  const capacityText = `${count} / ${limit}`;
  return <span role="img" aria-label={label} title={label}>{capacityText}</span>;
}


export function Homestead({ home, api, pad }: { home: NonNullable<Hud["home"]>; api: GameApi; pad: boolean }) {
  if (home.chest) return <ChestPanel home={home} api={api} />;
  if (!home.enabled) return <aside className="vm-home-entry">Personal homesteads are available in Single Player and do not sync to online realms.</aside>;
  const entryKey = pad ? "L3" : key("build");
  if (!home.building) return <button className="vm-home-entry vm-home-toggle" aria-label="Open homestead building" onClick={() => api.build("toggle")}><Hammer size={17} /> Homestead <kbd>{entryKey}</kbd></button>;
  const { removing, valid, busy, status, kind: selected, count, limit, known, cost } = home;
  const kinds = pieceKinds();
  const knownSet = new Set(known);
  const undiscovered = undiscoveredLabel(kinds.length, known.length);
  const piece = BUILD[selected].name;
  const salvageLabel = removing ? "Leave salvage mode" : "Enter salvage mode";
  const placeVerb = removing ? "Remove" : "Place";
  const placeLabel = removing ? "Remove piece" : `Place ${piece}`;
  const rotateLabel = `Rotate ${piece}`;
  const placeActionLabel = `${placeLabel}${busy ? ", busy" : !valid ? `, ${status || "not ready"}` : ""}`;
  const pricingLabel = removing ? "Salvage returns" : `${piece} cost`;
  const pricingTitle = removing ? "Half of each material, rounded down" : "Available / needed";
  const pricingHeading = removing ? "Salvage" : piece;
  const statusClass = ["vm-build-status", valid && "is-valid"].filter(Boolean).join(" ");
  const statusText = status || (removing ? "Ready to salvage" : "Ready to place");
  const rotateKey = pad ? "Y" : key("rotate");
  const salvageKey = key("salvage");
  const placeKey = pad ? "A" : key("place");
  const helpText = pad ? "Right stick to aim · ← / → pick" : (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? `Tap the ground to aim, then Place` : `Aim and click to place · ${key("previous")} / ${key("next")} pick`);
  const { name: settlementName, tier, next } = home.settlement;
  const nextName = next?.name ?? null;
  const nextNeeds = next?.needs ?? [];
  const settlementAria = settlementLabel(settlementName, nextName, nextNeeds);
  const nextPrefix = next ? `Next: ${nextName} · ` : "";
  const needRows = nextNeeds.map(({ label, have, need }) => ({
    label, needClass: have >= need ? "is-met" : "",
    text: `${label} ${Math.min(have, need)}/${need}`,
  }));
  const pickerRows = kinds.filter((kind) => knownSet.has(kind) || kind === selected).map((kind) => {
    const Glyph = BUILD_GLYPHS[kind] ?? Hammer;
    const { name: pieceName, cost: pieceCost } = BUILD[kind];
    return { kind, Glyph, pieceName, on: kind === selected && !removing, label: pieceLabel(pieceName, pieceCost, (id) => PLAY_ITEMS[id]?.name) };
  });
  const costRows = cost.map(({ name, n, have }) => ({
    name, costClass: !removing && have < n ? "is-invalid" : "",
    label: costLabel(name, n, have, removing),
    text: `${name} ${removing ? `+${n}` : `${have}/${n}`}`,
  }));
  return (
    <>
      <div className="vm-home-reticle" aria-hidden="true" />
      <section className="vm-home-panel vm-builder" aria-label="Homestead building" data-piece-count={count} data-valid={valid}>
        <header>
          <div><small>VEYRMARCH · HOMESTEAD</small><h2>Homestead <Capacity count={count} limit={limit} unit="pieces placed" /></h2></div>
          <button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>
        </header>
        <div className="vm-build-picker" role="group" aria-label="Building pieces">
          {pickerRows.map(({ kind, Glyph, pieceName, on, label }) => <button key={kind} aria-label={label} aria-pressed={on}
            onClick={() => api.build("select", kind)}><Glyph size={17} /><span>{pieceName}</span></button>)}
        </div>
        <div className="vm-settlement" role="img" aria-label={settlementAria} data-tier={tier}>
          <strong>{settlementName}</strong>
          {next && <span>{nextPrefix}{needRows.map(({ label, needClass, text }) => <em key={label} className={needClass}>{text}</em>)}</span>}
        </div>
        {undiscovered && <small className="vm-build-help">{undiscovered}</small>}
        <div className="vm-build-pricing" role="group" aria-label={pricingLabel} title={pricingTitle}>
          <strong>{pricingHeading}</strong>
          {costRows.map(({ name, costClass, label, text }) => <span key={name} role="img" aria-label={label} className={costClass}>{text}</span>)}
        </div>
        <p aria-live="polite" className={statusClass}>{statusText}</p>
        <div className="vm-build-actions">
          <button aria-label={rotateLabel} onClick={() => api.build("rotate")}><RotateCw size={15} /> Rotate <kbd>{rotateKey}</kbd></button>
          <button aria-label={salvageLabel} aria-pressed={removing} onClick={() => api.build("removal")}><Axe size={15} /> Salvage {!pad && <kbd>{salvageKey}</kbd>}</button>
          <button aria-label={placeActionLabel} disabled={!valid || busy} onClick={() => api.build("place")}>{placeVerb} <kbd>{placeKey}</kbd></button>
        </div>
        <small className="vm-build-help">{helpText}</small>
      </section>
    </>
  );
}

function ChestPanel({ home, api }: { home: NonNullable<Hud["home"]>; api: GameApi }) {
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const chest = home.chest;
  if (!chest) return null;
  const { busy } = home;
  const { stock, bag, name: chestName, slots } = chest;
  const stockCount = stock.length;
  const bagCount = bag.length;
  const busySuffix = busy ? ", busy" : "";
  const closeLabel = `Close ${chestName}`;
  const stockRows = stock.map(({ id, name, n }) => ({
    id, name, countText: `×${n} ↗`, takeLabel: `Take ${name}, ${n} stored${busySuffix}`,
  }));
  const bagRows = bag.map(({ id, name }) => ({
    id, name, storeLabel: `Store ${name}${busySuffix}`,
  }));
  return (
    <div className="vm-home-modal" role="dialog" aria-modal="true" aria-label={chestName}>
      <section className="vm-home-panel vm-storage vm-scroll" onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const { shiftKey: shift, target, currentTarget } = event;
        const buttons = currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (target !== (shift ? first : last)) return;
        event.preventDefault();
        (shift ? last : first).focus();
      }}>
        <header><div><small>VEYRMARCH · HOMESTEAD</small><h2>{chestName} <Capacity count={stockCount} limit={slots} unit="slots used" /></h2></div><button ref={closeRef} aria-label={closeLabel} onClick={() => api.build("closeChest")}><X size={18} /></button></header>
        <p>Transfer one item at a time. Equipped, modified and key items stay with you.</p>
        <div className="vm-storage-columns">
          <section aria-label="Chest contents"><h3>In the chest</h3>{stockCount === 0 && <p>Nothing stored yet.</p>}
            {stockRows.map(({ id, name, countText, takeLabel }) => <button key={id} disabled={busy} onClick={() => api.chest("withdraw", id)} aria-label={takeLabel}>{name} <span>{countText}</span></button>)}
          </section>
          <section aria-label="Bag contents"><h3>In your bag</h3>{bagCount === 0 && <p>No storable items.</p>}
            {bagRows.map(({ id, name, storeLabel }) => <button key={id} disabled={busy} onClick={() => api.chest("deposit", id)} aria-label={storeLabel}>{name}<span>↙</span></button>)}
          </section>
        </div>
      </section>
    </div>
  );
}
