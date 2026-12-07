/**
 * WILDLIFE-01: carcasses and what they give.
 *
 * A wild animal killed by the existing combat leaves a carcass. Dressing it is what claims the kill:
 * the realm's own `vm_loot` call (the same one every foe's corpse has always used) pays meat, hide
 * and bone once per animal per world, and answers `dup` to any second claim, from this player or
 * another. This ledger only keeps a client from asking twice and decides when a carcass spoils.
 *
 * Outputs are plain item stacks ({ id, n }, the shape recipes, trades and the inventory already use)
 * of the existing materials mat_meat, mat_leather and mat_bone. A survival system can listen with
 * `onHarvest` and needs nothing else from here.
 */
import { HARVEST, type Species } from "./species.ts";

export type Stack = { id: string; n: number };

export type HarvestEvent = {
  /** the animal's spawn key (one per animal life in a world) */
  key: string;
  species: Species;
  /** what the dresser received */
  stacks: Stack[];
  /** "dress": a player knelt and dressed it; "spoil": its hunter had walked off and the claim was settled for them */
  how: "dress" | "spoil";
};

const listeners = new Set<(e: HarvestEvent) => void>();

/** Subscribe to every harvest the local player receives. Returns the unsubscribe. */
export function onHarvest(fn: (e: HarvestEvent) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function emitHarvest(e: HarvestEvent) {
  for (const fn of listeners) {
    try {
      fn(e);
    } catch {
      // a listener's failure never costs the player their harvest
    }
  }
}

/** Rolls a loot table ([item, count, chance]) into stacks. Used only where no realm answers (offline). */
export function roll(table: readonly (readonly [string, number, number])[], rand: () => number): Stack[] {
  const out: Stack[] = [];
  for (const [id, n, ch] of table) if (rand() < ch) out.push({ id, n });
  return out;
}

export type CarcassState = "fresh" | "pending" | "taken" | "spoiled";

type Carcass = { species: Species; at: number; mine: boolean; state: CarcassState };

export class Carcasses {
  private all = new Map<string, Carcass>();

  /** An animal fell. `mine`: this client's player landed the killing blow. */
  fall(key: string, species: Species, now: number, mine: boolean) {
    const c = this.all.get(key);
    // a carcass already claimed stays claimed until the animal lives again (see `clear`)
    if (c && c.state !== "fresh") return;
    this.all.set(key, { species, at: now, mine: mine || !!c?.mine, state: "fresh" });
  }

  /** The killing blow landed here after another client already reported the fall. */
  claimHunter(key: string) {
    const c = this.all.get(key);
    if (c) c.mine = true;
  }

  state(key: string): CarcassState | null {
    return this.all.get(key)?.state ?? null;
  }

  species(key: string): Species | null {
    return this.all.get(key)?.species ?? null;
  }

  /** Whether it can be dressed now. */
  ready(key: string, now: number): boolean {
    const c = this.all.get(key);
    return !!c && c.state === "fresh" && now - c.at < HARVEST[c.species].keeps;
  }

  /** Starts a claim. False when one is already on its way or the carcass is gone: never ask twice. */
  begin(key: string, now: number, spoil = false): boolean {
    const c = this.all.get(key);
    if (!c || c.state !== "fresh") return false;
    if (!spoil && now - c.at >= HARVEST[c.species].keeps) return false;
    c.state = "pending";
    return true;
  }

  /** How the claim ended: taken (paid, or answered dup: someone else was paid), or failed (ask again later). */
  settle(key: string, ok: boolean) {
    const c = this.all.get(key);
    if (!c || c.state !== "pending") return;
    c.state = ok ? "taken" : "fresh";
  }

  /** Another player dressed it. */
  taken(key: string) {
    const c = this.all.get(key);
    if (c) c.state = "taken";
  }

  /**
   * Carcasses past keeping. Those this client's player killed are returned so their claim can be
   * settled for them (kill credit and quest counts never go missing); the rest just spoil.
   */
  spoil(now: number): string[] {
    const mine: string[] = [];
    for (const [key, c] of this.all) {
      if (c.state !== "fresh" || now - c.at < HARVEST[c.species].keeps) continue;
      if (c.mine) mine.push(key);
      else c.state = "spoiled";
    }
    return mine;
  }

  /** Left to spoil: nobody will claim it now. */
  forfeit(key: string) {
    const c = this.all.get(key);
    if (c && c.state !== "taken") c.state = "spoiled";
  }

  /** Gone from the world: dressed, spoiled, or no longer a carcass at all. */
  done(key: string): boolean {
    const s = this.state(key);
    return s === "taken" || s === "spoiled";
  }

  /** The animal lives again (a new life, a new carcass to come). */
  clear(key: string) {
    this.all.delete(key);
  }

  get size() {
    return this.all.size;
  }
}
