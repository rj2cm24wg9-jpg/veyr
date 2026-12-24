import type { Room } from "../../../net/room";
import { isSwing, refuse, type GuardCtx } from "./events.ts";
import { Lease, type ClaimJson, type LeaseJson } from "./runner.ts";

export { mpA, Seq } from "./events.ts";
export type { LeaseJson } from "./runner.ts";

type Ev = { k: string; [key: string]: unknown };
type Held = { ev: Ev; from: string; until: number };

/** What one online session keeps for the Stage A rules (MP-01, MP-02, MP-03). Exists only with `veyrmarch.ff.mpA` on. */
export class StageA {
  lease: Lease;
  /** events refused, by reason */
  refused: Record<string, number> = {};
  private acts = new Map<string, { ac: number; swing: number; cast: number; channel: number }>();
  private parries = new Map<string, number>();
  private held: Held[] = [];
  private flagAt = 0;

  private room: Room;

  constructor(room: Room, rpc: <T>(fn: string, args: Record<string, unknown>) => Promise<T>, zone: string) {
    this.room = room;
    room.leaseMode = true;
    this.lease = new Lease(
      {
        cid: room.cid,
        claim: (z, release) => rpc<ClaimJson>("vm_claim_runner", { p_zone: z, p_cid: room.cid, p_release: release }),
        onHolder: (cid) => room.setHolder(cid),
        alone: () => room.aloneHint,
      },
      zone,
    );
  }

  frame(now: number) {
    // a runner the others cannot hear must not hold the zone (alone in the world, nobody is waiting for it)
    if (this.room.status !== "connected" && !this.room.aloneHint) this.lease.yield(now);
    else this.lease.update(now);
    // a realm without vm_claim_runner: the clients elect, as before
    if (this.lease.mode === "legacy") this.room.leaseMode = false;
  }

  heard(l: LeaseJson | undefined, zone: string, now: number, sent = now) {
    this.lease.learn(l, zone, now, sent);
  }

  /**
   * A peer's state arrived: remember when it last began a swing or a cast, and when it was last seen at a channel. A channel
   * counts for as long as it is seen, not from when it began: on a slow device the kneel that revives someone takes seconds
   * of real time, and the event at its end was being turned away.
   */
  sawState(from: string, action: string, ac: number, now: number) {
    let a = this.acts.get(from);
    if (!a) this.acts.set(from, (a = { ac: NaN, swing: -1e9, cast: -1e9, channel: -1e9 }));
    if (action === "gather") a.channel = now;
    if (ac === a.ac) return;
    a.ac = ac;
    if (isSwing(action)) a.swing = now;
    else if (action === "cast") a.cast = now;
  }

  /** The runner sent a blow that can be parried. */
  sentHurt(to: string, src: string, now: number) {
    this.parries.set(to + ":" + src, now);
  }

  /** how long ago the runner sent `to` a blow from `src` that can be parried (ms), or null when it sent none */
  parryAge(to: string, src: string, now: number): number | null {
    const at = this.parries.get(to + ":" + src);
    return at === undefined ? null : Math.max(0, Math.round(now - at));
  }

  gone(cid: string, now: number) {
    this.acts.delete(cid);
    this.room.seq.forget(cid);
    this.lease.nudge(now);
  }

  /**
   * True when the event may be applied now. A `hit` or `revive` whose swing or channel has not been seen yet is kept for half a
   * second (`retry` hands it back when the sender's state shows the swing); a `flag` asks for a heartbeat.
   */
  allow(ev: Ev, from: string, now: number, c: Pick<GuardCtx, "self" | "foe"> & { at: (cid: string) => { x: number; z: number; zone: string } | null; beat: () => void }, again = false): boolean {
    const p = c.at(from);
    const a = this.acts.get(from);
    const why = refuse(ev, from, {
      me: this.room.cid,
      runner: this.room.runner,
      self: c.self,
      foe: c.foe,
      sender: p ? { ...p, swingAgo: now - (a?.swing ?? -1e9), castAgo: now - (a?.cast ?? -1e9), channelAgo: now - (a?.channel ?? -1e9) } : null,
      parryOpen: (f, src) => now - (this.parries.get(f + ":" + src) ?? -1e9) < 1500,
    });
    if (!why) return true;
    if (why === "wait" && !again) {
      this.held.push({ ev, from, until: now + 500 });
      return false;
    }
    if (why === "wait") return false;
    this.refused[ev.k] = (this.refused[ev.k] ?? 0) + 1;
    if (ev.k === "flag" && now - this.flagAt > 1000) {
      this.flagAt = now;
      c.beat();
    }
    return false;
  }

  /** Held events from `from`, to be tried again now that its state has arrived. Lapsed ones are counted as refused. */
  retry(from: string, now: number): Ev[] {
    if (!this.held.length) return [];
    const out: Ev[] = [];
    this.held = this.held.filter((h) => {
      if (now > h.until) {
        this.refused[h.ev.k] = (this.refused[h.ev.k] ?? 0) + 1;
        return false;
      }
      if (h.from !== from) return true;
      out.push(h.ev);
      return false;
    });
    return out;
  }

  /** Put back an event `retry` returned that still has to wait. */
  hold(ev: Ev, from: string, now: number) {
    this.held.push({ ev, from, until: now + 250 });
  }
}
