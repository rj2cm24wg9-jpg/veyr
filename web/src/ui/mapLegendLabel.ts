/** Kinds drawn in the survey-chart legend. Same set as a chart mark, plus you. */
export type MapLegendKind = "me" | "goal" | "way" | "cave" | "shrine" | "place" | "shop" | "npc" | "ally";

/**
 * Hover title and accessible name for one legend entry.
 * The glyph is hidden, and the short word beside it does not say what the mark is.
 * These entries are not filters and do not toggle, so the name has no on or off state.
 * Each phrase starts with the word the legend already shows.
 */
const MAP_LEGEND_LABEL: Record<MapLegendKind, string> = {
  me: "You — your position on the chart",
  goal: "Objective — the goal you are tracking",
  way: "Way on — a path into another land",
  cave: "Cave — a cave mouth on this chart",
  shrine: "Shrine found — a shrine you have already reached",
  place: "Place — a named spot on this chart",
  shop: "Shop — a shop counter on this chart",
  npc: "Person — someone in this land",
  ally: "Companion — a companion marked in this land",
};

export function mapLegendLabel(kind: MapLegendKind): string {
  return MAP_LEGEND_LABEL[kind];
}
