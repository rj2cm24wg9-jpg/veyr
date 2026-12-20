import type { BaseStation } from "../game/data/base-stations.ts";
import type { Station } from "../game/data/zones.ts";
import type { CraftAudioEvent } from "./lifeAudio.ts";

export function craftAudioStation(station: Station | BaseStation): CraftAudioEvent["station"] | undefined {
  switch (station) {
    case "bench": case "base_workbench": return "workbench";
    case "forge": case "blacksmith": case "base_forge": return "forge";
    case "base_anvil": return "anvil";
    case "alchemist": case "base_alchemy": return "alchemy";
    case "base_rack": return "tanning";
    case "cook": case "base_campfire": return "cooking";
  }
}

export function herbNode(kind: string) {
  return kind === "marigold" || kind === "rotcap" || kind === "widowsveil";
}
