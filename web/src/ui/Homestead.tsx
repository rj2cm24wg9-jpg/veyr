import { Armchair, Axe, Bed, Box, BrickWall, DoorOpen, Flag, Flame, Flower2, Hammer, House, Lamp, Layers, Package, RotateCw, Table, X } from "lucide-react";
import type { GameApi, Hud } from "../game/Game";
import { BUILD, pieceKinds } from "../game/systems/homestead";

const glyphs = { floor: Layers, wall: BrickWall, doorway: DoorOpen, roof: House, stairs: Layers, fence: BrickWall, chest: Box, campfire: Flame, bed: Bed, bench: Hammer,
  stone_floor: Layers, stone_wall: BrickWall, window: BrickWall, palisade: BrickWall, barrel: Package, strongbox: Box, table: Table, chair: Armchair,
  torch: Flame, lantern: Lamp, planter: Flower2, banner: Flag };

export function Homestead({ home, api, pad }: { home: NonNullable<Hud["home"]>; api: GameApi; pad: boolean }) {
  if (home.chest) return (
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
        <header><div><small>VEYRMARCH · HOMESTEAD</small><h2>{home.chest.name} <span>{home.chest.stock.length} / {home.chest.slots}</span></h2></div><button autoFocus aria-label="Close chest" onClick={() => api.build("closeChest")}><X size={18} /></button></header>
        <p>Transfer one item at a time. Equipped, modified and key items stay with you.</p>
        <div className="vm-storage-columns">
          <section aria-label="Chest contents"><h3>In the chest</h3>{home.chest.stock.length === 0 && <p>Nothing stored yet.</p>}
            {home.chest.stock.map(({ id, name, n }) => <button key={id} disabled={home.busy} onClick={() => api.chest("withdraw", id)} aria-label={`Take ${name}`}>{name} <span>×{n} ↗</span></button>)}
          </section>
          <section aria-label="Bag contents"><h3>In your bag</h3>{home.chest.bag.length === 0 && <p>No storable items.</p>}
            {home.chest.bag.map(({ id, name }) => <button key={id} disabled={home.busy} onClick={() => api.chest("deposit", id)} aria-label={`Store ${name}`}>{name}<span>↙</span></button>)}
          </section>
        </div>
      </section>
    </div>
  );
  if (!home.enabled || !home.building) return null;
  const rem = home.removing;
  const needs = !rem && home.cost.some(({ n, have }) => have < n);
  return (
    <>
      <div className="vm-home-reticle" aria-hidden="true" />
      <section className="vm-builder" aria-label="Homestead building" data-piece-count={home.count} data-valid={home.valid}>
        <header className="vm-build-head">
          <h2>Homestead <span>{home.count} / {home.limit}</span></h2>
          <button type="button" className="vm-build-exit" aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={16} aria-hidden="true" /><span>Done</span></button>
        </header>
        <div className={`vm-build-info${home.valid ? " is-valid" : ""}${needs ? " is-short" : ""}`} title={rem ? "Half of each material, rounded down" : "Available / needed"} role="status">
          <strong>{rem ? "Salvage" : BUILD[home.kind].name}</strong>
          <span className="vm-build-cost">
            {home.cost.map(({ name, n, have }) => <span key={name} className={!rem && have < n ? "is-invalid" : ""}>{name} {rem ? `+${n}` : `${have}/${n}`}</span>)}
          </span>
          <em>{home.status || (rem ? "Ready to salvage" : "Ready to place")}</em>
        </div>
        <div className="vm-build-picker" aria-label="Building pieces">
          {pieceKinds().filter((kind) => home.known.includes(kind) || kind === home.kind).map((kind) => {
            const Glyph = glyphs[kind as keyof typeof glyphs] ?? Hammer;
            return <button key={kind} type="button" aria-label={BUILD[kind].name} aria-pressed={kind === home.kind && !rem}
              onClick={() => api.build("select", kind)}><Glyph size={20} aria-hidden="true" /><span>{BUILD[kind].name}</span></button>;
          })}
        </div>
        {pieceKinds().length > home.known.length && <small className="vm-build-help">{pieceKinds().length - home.known.length} more pieces to discover: carry new materials to see them.</small>}
      </section>
      <div className="vm-cluster vm-cluster-build">
        <button type="button" className={`vm-btn vm-primary vm-place-btn${rem ? " is-remove" : ""}`} aria-label={rem ? "Remove piece" : "Place piece"} disabled={!home.valid || home.busy} onClick={() => api.build("place")}>
          <Hammer size={26} aria-hidden="true" />
          <span>{rem ? "Remove" : "Place"}</span>
          <kbd className="vm-key">{pad ? "A" : "E"}</kbd>
        </button>
        <button type="button" className="vm-btn vm-slot-1" aria-label="Rotate" onClick={() => api.build("rotate")}>
          <RotateCw size={22} aria-hidden="true" />
          <kbd className="vm-key">{pad ? "Y" : "R"}</kbd>
        </button>
        <button type="button" className={`vm-btn vm-slot-2${rem ? " is-on" : ""}`} aria-label="Salvage mode" aria-pressed={rem} onClick={() => api.build("removal")}>
          <Axe size={22} aria-hidden="true" />
          <kbd className="vm-key">X</kbd>
        </button>
      </div>
    </>
  );
}
