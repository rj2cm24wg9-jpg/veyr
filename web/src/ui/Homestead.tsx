import { Armchair, Axe, Bed, Box, BrickWall, DoorOpen, Droplet, Flag, Flame, Flower2, Hammer, House, Lamp, Layers, Package, RotateCw, Table, X } from "lucide-react";
import type { GameApi, Hud } from "../game/Game";
import { BUILD, pieceKinds } from "../game/systems/homestead";
import { codes, keyLabel, type Binding } from "../game/bindings";
import { Storage } from "./Storage";

const key = (action: Binding) => keyLabel(codes(action)[0]);

const glyphs = { floor: Layers, wall: BrickWall, doorway: DoorOpen, roof: House, stairs: Layers, fence: BrickWall, chest: Box, campfire: Flame, bed: Bed, bench: Hammer,
  stone_floor: Layers, stone_wall: BrickWall, window: BrickWall, palisade: BrickWall, barrel: Package, strongbox: Box, table: Table, chair: Armchair,
  torch: Flame, lantern: Lamp, planter: Flower2, banner: Flag, well: Droplet };

export function Homestead({ home, hud, api, pad }: { home: NonNullable<Hud["home"]>; hud: Hud; api: GameApi; pad: boolean }) {
  if (home.chest) return <Storage chest={home.chest} hud={hud} api={api} busy={home.busy} />;
  if (!home.enabled) return <aside className="vm-home-entry">Personal homesteads are available in Single Player and do not sync to online realms.</aside>;
  if (!home.building) return <button className="vm-home-entry vm-home-toggle" onClick={() => api.build("toggle")}><Hammer size={17} /> Homestead <kbd>{pad ? "L3" : key("build")}</kbd></button>;
  return (
    <>
      <div className="vm-home-reticle" aria-hidden="true" />
      <section className="vm-home-panel vm-builder" aria-label="Homestead building" data-piece-count={home.count} data-valid={home.valid}>
        <header>
          <div><small>VEYRMARCH · HOMESTEAD</small><h2>Homestead <span>{home.count} / {home.limit}</span></h2></div>
          <button aria-label="Exit build mode" onClick={() => api.build("toggle")}><X size={18} /></button>
        </header>
        <div className="vm-build-picker" aria-label="Building pieces">
          {pieceKinds().filter((kind) => home.known.includes(kind) || kind === home.kind).map((kind) => {
            const Glyph = glyphs[kind as keyof typeof glyphs] ?? Hammer;
            return <button key={kind} aria-label={BUILD[kind].name} aria-pressed={kind === home.kind && !home.removing}
              onClick={() => api.build("select", kind)}><Glyph size={17} /><span>{BUILD[kind].name}</span></button>;
          })}
        </div>
        <div className="vm-settlement" aria-label="Settlement" data-tier={home.settlement.tier}>
          <strong>{home.settlement.name}</strong>
          {home.settlement.next && <span>Next: {home.settlement.next.name} · {home.settlement.next.needs.map((n) =>
            <em key={n.label} className={n.have >= n.need ? "is-met" : ""}>{n.label} {Math.min(n.have, n.need)}/{n.need}</em>)}</span>}
        </div>
        {pieceKinds().length > home.known.length && <small className="vm-build-help">{pieceKinds().length - home.known.length} more pieces to discover: carry new materials to see them.</small>}
        <div className="vm-build-pricing" title={home.removing ? "Half of each material, rounded down" : "Available / needed"}>
          <strong>{home.removing ? "Salvage" : BUILD[home.kind].name}</strong>
          {home.cost.map(({ name, n, have }) => <span key={name} className={!home.removing && have < n ? "is-invalid" : ""}>{name} {home.removing ? `+${n}` : `${have}/${n}`}</span>)}
        </div>
        <p className={`vm-build-status ${home.valid ? "is-valid" : ""}`}>{home.status || (home.removing ? "Ready to salvage" : "Ready to place")}</p>
        <div className="vm-build-actions">
          <button aria-label="Rotate" onClick={() => api.build("rotate")}><RotateCw size={15} /> Rotate <kbd>{pad ? "Y" : key("rotate")}</kbd></button>
          <button aria-label="Salvage mode" aria-pressed={home.removing} onClick={() => api.build("removal")}><Axe size={15} /> Salvage {!pad && <kbd>{key("salvage")}</kbd>}</button>
          <button aria-label={home.removing ? "Remove piece" : "Place piece"} disabled={!home.valid || home.busy} onClick={() => api.build("place")}>{home.removing ? "Remove" : "Place"} <kbd>{pad ? "A" : key("place")}</kbd></button>
        </div>
        <small className="vm-build-help">{pad ? "Right stick to aim · ← / → pick" : (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? `Tap the ground to aim, then Place` : `Aim and click to place · ${key("previous")} / ${key("next")} pick`)}</small>
      </section>
    </>
  );
}
