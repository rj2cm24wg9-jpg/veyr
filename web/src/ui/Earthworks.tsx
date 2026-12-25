import type { GameApi, Hud } from "../game/Game";
import { earthworksApplyLabel } from "./earthworksApplyLabel";
import { earthworksControlTitle } from "./earthworksControlTitle";

export function Earthworks({ api, state }: { api: GameApi; state: NonNullable<Hud["earth"]> }) {
  const command = api.earthCommand;
  if (!state.open) return <button className="vm-mbtn earth-entry" title={earthworksControlTitle("entry")} onClick={() => command("toggle")}>Earthworks</button>;
  const fillTitle = earthworksControlTitle("fill", state.fill);
  const rotateTitle = earthworksControlTitle("rotate", ["E", "N", "W", "S"][state.turn] ?? "");
  return <section className="earth-panel" aria-label="Earthworks" onPointerDown={e => e.stopPropagation()}>
    <header><b>Earthworks</b><span>{state.soil} soil · {state.stones} stone</span>
      <button aria-label="Close earthworks" title={earthworksControlTitle("close")} onClick={() => command("toggle")}>×</button>
    </header>
    <div className="earth-tools">
      {(["Backfill", "Flatten", "Terrace"] as const).map(name =>
        <button key={name} aria-pressed={state.work === name} title={earthworksControlTitle("mode", name, state.work === name)} onClick={() => command(name)}>{name}</button>)}
    </div>
    <div className="earth-body">
      <div className="earth-grid" role="group" aria-label="North up, depth in half-metre layers">
        {state.cells.map(c => <button key={c.x + "," + c.z} data-cell={c.x + "," + c.z}
          aria-label={`Cell ${c.x}, ${c.z}, depth ${c.depth / 2} m`}
          aria-pressed={c.index >= 0} className={c.depth ? "dug" : ""}
          onClick={() => command("select", c.x, c.z)}>
          {c.actor ? "You" : c.index === 0 ? "A" : c.index === 1 ? "B" : c.depth || "·"}
        </button>)}
      </div>
      <div className="earth-options">
        <small>↑ North · ½ m layers</small>
        <button title={fillTitle} onClick={() => command("material")}>{fillTitle}</button>
        {state.work !== "Backfill" && <button title={rotateTitle} onClick={() => command("rotate")}>{rotateTitle}</button>}
        <small>{state.work === "Backfill" ? "Restore one layer at A." : state.work === "Flatten" ? "Match B to A’s depth." : "Set B one layer below A."}</small>
        <span role="status">{state.status}</span>
      </div>
    </div>
    <button disabled={!state.valid || state.busy} aria-label={earthworksApplyLabel(state)} title={earthworksApplyLabel(state)} onClick={() => command("apply", state.revision)}>{state.busy ? "Saving…" : "Apply " + state.work}</button>
  </section>;
}
