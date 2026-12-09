/**
 * MP-03: which client runs a zone is decided by the server's lease (`vm_claim_runner`), not by the clients.
 * This keeps the lease for one client: it claims on entering a zone, renews while it holds the lease,
 * and asks again when the holder's lease runs out. Against a realm without the function it reports
 * "legacy" and the old client-side election stays in charge.
 */
export type LeaseJson = { zone: string; cid: string; ch: string; ms: number } | null;
export type ClaimJson = { granted: boolean; why?: string; lease: LeaseJson };

export type LeaseHost = {
  cid: string;
  claim(zone: string, release: boolean): Promise<ClaimJson>;
  /** the holder changed (null: nobody holds it, as far as this client knows) */
  onHolder(cid: string | null): void;
  /** the server last said nobody else is in the world: keep running through a lost connection */
  alone(): boolean;
};

export const LEASE = { renewMs: 2000, retryMs: 1000, zoneRetryMs: 400 };

const MISSING = /PGRST202|Could not find the function|does not exist|Unknown function/i;

export class Lease {
  mode: "asking" | "lease" | "legacy" = "asking";
  holder: string | null = null;
  /** local clock (ms) when the known lease lapses */
  until = 0;
  private next = 0;
  private busy = false;
  private gen = 0;
  /** when the question behind the newest answer applied was sent: an older answer arriving later is not applied */
  private stamp = 0;
  private seenAt = 0;

  private host: LeaseHost;
  zone: string;

  constructor(host: LeaseHost, zone: string) {
    this.host = host;
    this.zone = zone;
  }

  get mine() {
    return this.holder === this.host.cid;
  }

  /** What `net()` reports: the holder and the time left, or null. */
  view(now: number) {
    return this.mode === "lease" && this.holder ? { cid: this.holder, zone: this.zone, ms: Math.max(0, Math.round(this.until - now)) } : null;
  }

  /** Walked through a door: give up the old zone's lease and ask for the new one's. */
  setZone(zone: string, now: number) {
    if (zone === this.zone) return;
    if (this.mode === "lease" && this.mine) void this.host.claim(this.zone, true).catch(() => {});
    this.zone = zone;
    this.gen++;
    this.busy = false;
    this.set(null, 0);
    this.next = now;
  }

  /** The server named the holder of this zone (a heartbeat answer). */
  learn(l: LeaseJson | undefined, zone: string, now: number, sent = now) {
    if (this.mode === "legacy" || l === undefined || zone !== this.zone || sent < this.stamp) return;
    this.stamp = sent;
    this.mode = "lease";
    if (l) this.set(l.cid, now + l.ms);
    else if (!this.mine) this.set(null, 0);
    if (!this.mine) this.next = Math.min(this.next, l ? this.until + 30 : now);
  }

  /** A peer says the lease may be free (it walked out, or its tab closed): ask now rather than at the lapse. */
  nudge(now: number) {
    if (this.mode !== "legacy" && !this.mine) this.next = Math.min(this.next, now);
  }

  /**
   * This client cannot be heard by the others (its live connection is down): give the lease up so that
   * one of them can run the zone, and do not ask for it again until `update` is called once more.
   */
  yield(now: number) {
    if (this.mode !== "lease" || !this.mine) return;
    void this.host.claim(this.zone, true).catch(() => {});
    this.gen++;
    this.busy = false;
    this.set(null, 0);
    this.next = now;
  }

  /** Every frame. */
  update(now: number) {
    if (this.mode === "legacy") return;
    // the clock was set back: answers are ordered from here again, and nothing waits for the old time
    if (now < this.seenAt - 1000) {
      this.stamp = 0;
      this.next = now;
      this.until = Math.min(this.until, now + 6000);
    }
    this.seenAt = now;
    if (this.holder && now >= this.until && !(this.mine && this.host.alone())) this.set(null, 0);
    if (this.busy || now < this.next) return;
    this.busy = true;
    const gen = this.gen;
    const asked = now;
    this.host
      .claim(this.zone, false)
      .then((r) => {
        if (gen !== this.gen) return;
        this.busy = false;
        this.mode = "lease";
        if (asked < this.stamp) {
          this.next = now;
          return;
        }
        this.stamp = asked;
        // the lease is counted from when the claim was sent, so this client never believes in it longer than the server does
        if (r.lease) this.set(r.lease.cid, asked + r.lease.ms);
        else this.set(null, 0);
        this.next = this.mine ? asked + LEASE.renewMs : r.lease ? this.until + 30 : asked + (r.why === "zone" ? LEASE.zoneRetryMs : LEASE.retryMs);
      })
      .catch((e) => {
        if (gen !== this.gen) return;
        this.busy = false;
        if (this.mode === "asking" && MISSING.test(String((e as Error)?.message ?? e) + " " + String((e as { code?: string })?.code ?? ""))) {
          this.mode = "legacy";
          return;
        }
        this.next = asked + LEASE.retryMs;
      });
  }

  private set(cid: string | null, until: number) {
    this.until = until;
    if (cid === this.holder) return;
    this.holder = cid;
    this.host.onHolder(cid);
  }
}
