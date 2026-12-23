import type { Realm, StackJson } from "./realm.ts";

/**
 * MP-60: player-to-player trading and dropping. The server (the vm_xchg_* / vm_drop / vm_pickup functions in
 * server/schema.sql) decides everything: what may change hands, who is in reach, who gets a dropped stack. This
 * module only sends requests and reads answers. Nothing here changes the pack; the `items` an answer carries is the
 * pack as the server now holds it. Off until the realm's `trading` switch is on (TradeStatus.on).
 */
export type OfferLine = { uid: string; n: number; def?: string; mod?: string | null };
export type TradeState = "open" | "done" | "cancelled" | "expired";
export type TradeJson = {
  id: string; state: TradeState; why: string | null; version: number;
  with: string; with_name: string | null; opened_by_me: boolean;
  mine: OfferLine[]; theirs: OfferLine[]; my_ok: boolean; their_ok: boolean; expires_in: number;
};
export type TradeAnswer = { ok: boolean; why?: string; trade: TradeJson; items?: StackJson[] };
export type TradeStatus = { on: boolean; trade: TradeJson | null };
export type GroundJson = { id: string; def: string; count: number; mod: string | null; x: number; z: number; mine: boolean; free_in: number; gone_in: number; terrain?: boolean; zone?: string };
export type DropAnswer = { ok: true; items: StackJson[]; drop: { id: string; def: string; count: number; mod: string | null; zone: string; x: number; z: number } };
export type PickupAnswer = { ok: true; items: StackJson[]; got: { def: string; count: number; mod: string | null } } | { ok: false; why: "gone" | "far" | "grace" | "full"; wait?: number };

/** The most stacks one side may offer; the server enforces it. */
export const OFFER_SLOTS = 8;

/**
 * The offer to send after adding `n` of stack `uid` (or removing, with a negative `n`): one line per stack, never more
 * than the stack holds, never more than OFFER_SLOTS lines. Returns the offer unchanged when the stack cannot be offered.
 */
export function offerWith(offer: readonly OfferLine[], pack: readonly StackJson[], uid: string, n: number): OfferLine[] {
  const stack = pack.find((s) => s.uid === uid);
  const lines = offer.map((l) => ({ uid: l.uid, n: l.n }));
  if (!stack || stack.equipped) return lines;
  const at = lines.findIndex((l) => l.uid === uid);
  const next = Math.max(0, Math.min(stack.count, (at < 0 ? 0 : lines[at].n) + Math.trunc(n)));
  if (at < 0) {
    if (next > 0 && lines.length < OFFER_SLOTS) lines.push({ uid, n: next });
  } else if (next > 0) lines[at].n = next;
  else lines.splice(at, 1);
  return lines;
}

/** Whether accepting now would accept what the player is looking at: the trade is open and unchanged since `seen`. */
export const canAccept = (t: TradeJson | null, seen: number) => !!t && t.state === "open" && t.version === seen && !t.my_ok;

/** One world's trading and dropping calls for one character. */
export class Exchange {
  private realm: Pick<Realm, "call">;
  private worldId: string;
  private charId: string;
  constructor(realm: Pick<Realm, "call">, worldId: string, charId: string) {
    this.realm = realm;
    this.worldId = worldId;
    this.charId = charId;
  }

  private call<T>(fn: string, args: Record<string, unknown> = {}) {
    return this.realm.call<T>(fn, { p_world: this.worldId, p_char: this.charId, ...args });
  }
  status(tradeId?: string) {
    return this.call<TradeStatus>("vm_xchg_status", tradeId ? { p_xchg: tradeId } : {});
  }
  open(targetCharId: string) {
    return this.call<TradeAnswer>("vm_xchg_open", { p_target: targetCharId });
  }
  /** Replaces everything this side offers. */
  offer(tradeId: string, lines: readonly OfferLine[]) {
    return this.call<TradeAnswer>("vm_xchg_offer", { p_xchg: tradeId, p_offer: lines.map((l) => ({ uid: l.uid, n: l.n })) });
  }
  /** Accepts the trade as shown at `version`; the server refuses if it changed since. */
  accept(tradeId: string, version: number) {
    return this.call<TradeAnswer>("vm_xchg_accept", { p_xchg: tradeId, p_version: version });
  }
  cancel(tradeId: string) {
    return this.call<TradeAnswer>("vm_xchg_cancel", { p_xchg: tradeId });
  }
  drop(uid: string, n: number) {
    return this.call<DropAnswer>("vm_drop", { p_uid: uid, p_n: n });
  }
  pickup(groundId: string) {
    return this.call<PickupAnswer>("vm_pickup", { p_id: groundId });
  }
  ground() {
    return this.call<{ on: boolean; ground: GroundJson[] }>("vm_ground_near");
  }
}
