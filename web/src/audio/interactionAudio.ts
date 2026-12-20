import type { At } from "./audio02/engineBridge.ts";

export const INTERACTION_SFX = {
  ix_door_open: 1,
  ix_door_close: 1,
  ix_gate_open: 1,
  ix_gate_close: 1,
  ix_chest_open: 1,
  ix_chest_close: 1,
  ix_locked: 1,
  ix_lever: 1,
  ix_portal: 1,
} as const;
export const PORTAL_BED = "ix_portal_bed";
export type InteractionSfx = keyof typeof INTERACTION_SFX;
type FixtureBeat = "open" | "close" | "locked";
export type InteractionOneShot = { at?: At } & (
  | { object: "door"; type: FixtureBeat; material?: "wood" | "iron" }
  | { object: "chest" | "gate"; type: FixtureBeat }
  | { object: "lever"; type: "pull" }
  | { object: "portal"; type: "open" | "travel" }
);
export type InteractionAudioEvent = InteractionOneShot
  | { object: "portal"; type: "ambience-enter" }
  | { object: "portal"; type: "ambience-leave" };

type Cue = { id: InteractionSfx; gain: number; rate?: number };
export function interactionCue(event: InteractionOneShot): Cue {
  if (event.type === "locked") return { id: "ix_locked", gain: 0.48, rate: event.object === "chest" ? 1.14 : 1 };
  switch (event.object) {
    case "door":
      if (event.material !== "iron") return { id: event.type === "open" ? "ix_door_open" : "ix_door_close", gain: 0.52 };
      return { id: event.type === "open" ? "ix_gate_open" : "ix_gate_close", gain: 0.52, rate: 1.16 };
    case "gate": return { id: event.type === "open" ? "ix_gate_open" : "ix_gate_close", gain: 0.61 };
    case "chest": return { id: event.type === "open" ? "ix_chest_open" : "ix_chest_close", gain: 0.53 };
    case "lever": return { id: "ix_lever", gain: 0.50 };
    case "portal": return { id: "ix_portal", gain: event.type === "travel" ? 0.50 : 0.58, rate: event.type === "travel" ? 1.28 : 1 };
  }
}
