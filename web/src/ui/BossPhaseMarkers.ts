import { createElement } from "react";
import { GRAVE_KING_PHASES } from "../game/play/bosses/graveKingMechanics.ts";

const graveKingOffsets = GRAVE_KING_PHASES.slice(1).map(({ entersAt }) => `${Math.round(entersAt * 10000) / 100}%`);

export function BossPhaseMarkers({ id }: { id: string }) {
  const offsets = id === "grave_king" ? graveKingOffsets : ["66%", "33%"];
  return offsets.map((left) => createElement("span", { key: left, className: "pip", style: { left } }));
}
