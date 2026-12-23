/**
 * The shelter and the chest (Notion "The Second Bell", first twenty minutes): the game already gives every character a bedroll
 * and a chest outside the home door, and this is the way to them. Whether the chest is open is the realm's own flag; only a
 * note on this device says the card has been shown: "" not yet, "read" looking, "done" opened, "over".
 */
export const CHEST = { x: -7.9, z: -15.6 } as const;
export const HOME_TOAST_MS = 12_000;
export const SHELTER_LEVEL = 4;
export type ShelterState = "" | "read" | "done" | "over";

/** Where the note moves to: on once Tanic has seen the knife, finished when a chest being looked for is open. */
export function shelterNext(state: ShelterState, v: { ember: boolean; level: number; open: boolean }): ShelterState {
  if (state === "") return v.ember && !v.open && v.level <= SHELTER_LEVEL ? "read" : "";
  if (state === "read" && v.open) return "done";
  return state;
}

export type ShelterCard = { title: string; sub: string; done: boolean };
export function shelterCard(state: ShelterState): ShelterCard | null {
  if (state === "read") return { title: "Your shelter", sub: "Your bedroll and chest, by the home door.", done: false };
  if (state === "done") return { title: "Home, then", sub: "Fibre and wood towards a stone pick. Rest here when night comes.", done: true };
  return null;
}
