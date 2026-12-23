import type { Realm, StackJson } from "./realm.ts";
import type { PantryJson } from "../game/systems/pantry.ts";

export type PantryAct = "place" | "remove" | "cook" | "deposit" | "withdraw";
export type PantryAnswer = { items: StackJson[]; shelves: PantryJson[] };

/** HOME-02: one online world's pantry shelves for one character. The realm decides everything (vm_pantry in server/schema.sql). */
export class PantryShelves {
  private realm: Pick<Realm, "call">;
  private who: { p_world: string; p_char: string };
  constructor(realm: Pick<Realm, "call">, worldId: string, charId: string) {
    this.realm = realm;
    this.who = { p_world: worldId, p_char: charId };
  }
  list() {
    return this.realm.call<PantryJson[]>("vm_pantry_list", this.who);
  }
  place(p: { i: number; j: number; turn: number }) {
    return this.realm.call<PantryAnswer>("vm_pantry", { ...this.who, p_act: "place", p_i: p.i, p_j: p.j, p_turn: p.turn });
  }
  act(act: Exclude<PantryAct, "place">, id: string) {
    return this.realm.call<PantryAnswer>("vm_pantry", { ...this.who, p_act: act, p_id: id });
  }
}
