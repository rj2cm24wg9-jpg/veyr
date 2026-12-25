import { optionsFor, ownChanges, PIXEL_CAP } from "../game/engine/gfx.ts";
import type { GameApi, Hud } from "../game/Game";
import { graphicsDetailSummaryLabel } from "./graphicsDetailLabel";

/** The single graphics settings behind a preset, folded away: most players only ever pick the preset. */
export function GraphicsDetail({ hud, api, name }: { hud: Hud; api: GameApi; name: string }) {
  const { quality, gfx } = hud;
  const changed = Object.keys(ownChanges(quality, gfx)).length;
  const summaryLabel = graphicsDetailSummaryLabel(changed, name);
  // more than one drawn pixel per CSS pixel only shows on a screen that has them
  const sharper = (window.devicePixelRatio || 1) > PIXEL_CAP[quality];
  return (
    <details className="vm-bindings vm-gfx">
      <summary title={summaryLabel} aria-label={summaryLabel}>Fine-tune{changed ? ` (${changed} changed)` : ""}</summary>
      {optionsFor(quality).map((o) => (
        <div className="vm-gfx-row" key={o.key}>
          <span>{o.label}</span>
          <div className="vm-seg" role="group" aria-label={o.label}>
            {o.values.filter(([v]) => o.key !== "scale" || Number(v) <= 1 || sharper).map(([v, text]) => (
              <button key={text} className={gfx[o.key] === v ? "on" : ""} aria-pressed={gfx[o.key] === v} onClick={() => api.setGfx({ [o.key]: v })}>
                {text}
              </button>
            ))}
          </div>
        </div>
      ))}
      {changed > 0 && <button className="vm-mbtn small" onClick={() => api.setQuality(quality)}>Back to plain {name}</button>}
    </details>
  );
}
