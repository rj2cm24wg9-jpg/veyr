import { toWorld } from "../data/zones.ts";
import type { MovePlayer, MovePlayerTarget } from "./solo-route.ts";
import type { ZoneInteract } from "./zone.ts";

export const W12_ROUTE = {
  id: "lanternvein-haulage",
  upper: { zone: "mine", ...toWorld("mine", 0.25, 4.75) },
  lower: { zone: "mine", ...toWorld("mine", 4.5, 18.15) },
} as const;

export function haulageInteractions(movePlayer: MovePlayer, say: (text: string) => void): ZoneInteract[] {
  let moving = false;
  const end = (from: MovePlayerTarget, to: MovePlayerTarget, label: string): ZoneInteract => ({
    x: from.x,
    z: from.z,
    r: 1.25,
    label: () => moving ? null : label,
    act: async () => {
      if (moving) return;
      moving = true;
      try {
        const result = await movePlayer(to);
        if (!result.ok) {
          if (result.reason === "solo-only") say("The haulage shortcut is only available in Single Player.");
          else if (result.reason === "blocked") say("The haulage landing is blocked. Clear the mine passage first.");
          else if (result.reason === "save-failed") say("Couldn't save the haulage landing. Try again.");
          else say("The haulage shortcut is unavailable right now.");
        }
      } finally {
        moving = false;
      }
    },
  });
  return [
    end(W12_ROUTE.upper, W12_ROUTE.lower, "Descend haulage shortcut"),
    end(W12_ROUTE.lower, W12_ROUTE.upper, "Climb haulage shortcut"),
  ];
}
