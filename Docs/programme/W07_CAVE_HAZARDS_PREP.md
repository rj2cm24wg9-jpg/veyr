# W07 · Cave hazard preparation

Base `0dc5edd`. Test-only proposals for W05 cave topology, W03 shared edits and B03 underground claims. No production terrain, client or schema changes.

**Safety decision for review.** Keep at least one traversable route to a safe exit for every occupied component. Warn before removing a route even when another route exists. A warning alone cannot justify trapping a player. Reserve claimed and protected cells against both liquid propagation and debris deposition, including edits by the owner.

## Dependency decisions

Reviewed [W03 at bba6d1e](https://github.com/rj2cm24wg9-jpg/veyr/blob/bba6d1e2c595aed702a25ce6b74503eb753065b5/Docs/programme/W03_SHARED_EXCAVATION_AUTHORITY_PREP.md) and [B03 at a0f6f13](https://github.com/rj2cm24wg9-jpg/veyr/blob/a0f6f13444be98d40f649e96b772b7cbe9f56535/Docs/programme/B03_UNDERGROUND_BASE_PREP.md) read-only. Neither branch is merged here. Full W07 needs all three dependencies.

| Owner | Required contract before enabling writes |
|---|---|
| W05 | Stable cell coordinates, generator revision, neighbouring chunks, supports, sources, walkable clearance, exits and known safe wake points. Unknown topology blocks activation. |
| W03 | One authoritative edit and tick transaction, versions, UUID receipts, ordered world log, snapshot watermark and authenticated resync. |
| B03 | Live claims, access and revisions, protection overlays, placement provenance, persistent excavation history and renewal exclusions. |

Today's `web/server/schema.sql` has named seam mining in `vm_mine` (1399) and character updates in `vm_heartbeat` (1198). Neither supplies the proposed hazard grid. `vm_died` (2671) clears member position, increments deaths and restores HP. A repeated call can count again. Integrate the life guard inside the authoritative transition, including any legacy death path. Coordinate with down/revive rules before deciding which exposures are lethal. No database change is included here.

## Proposed state and authority

| State | Authoritative fields and rules |
|---|---|
| Cell | World, zone, integer x/y/z, chunk version, original material, remaining units, occupancy, support, ever-excavated bit, debris and reserved overlays. Keep history under debris and across demolition. |
| Hazard | Source ID and generation, kind, active interval, connected cells, next due tick, pending frontier and warning revision. Gate stores owner/access policy, open state and revision. Lights store enabled state and radius. |
| Character | Accepted position, life generation, exposure start and end, last settled interval, HP, death result and safe wake result. Reconnect changes session, never life. |
| Publication | World sequence, changed chunk versions, public cell delta, pending warning, immutable private receipt and snapshot watermark. A no-op produces no new sequence. |

**Light and liquids.** The fixture measures light in graph steps, including the rim. A shut gate occludes it. Water and lava use a common reachability rule on directed links. The owner controls the gate. Both fluids stop before a closed barrier, claim or protected cell, with no propagation through it. Closure recomputes source reach. This demonstrates a connectivity rule only. Pressure, retained volume, evaporation, mixing and different rates need design decisions. Recheck permissions, claims and all downstream paths before opening. Test closure for trapped occupants too. Never accept a client-computed flood set.

**Poison.** Proposed intervals are two seconds with two damage per full interval. The fixture starts exposure at clock zero. A server worker, heartbeat or rejoin may request settlement. Use one server clock and lock the same exposure cursor. Calculate completed intervals since entry, subtract the settled count and cap at the first fatal tick. Persist HP and cursor together. Duplicate or earlier clocks do nothing. Close exposure on authoritative movement, hazard changes or session expiry. Settle only known exposure time. Decide offline grace and whether overlapping sources stack before rollout. Proposed default is one poison effect per character per interval, regardless of source count.

**Death and recovery.** Serialize fatal settlement, penalty and death result by world, character and life. On reconnect return the durable outcome. Validate the wake point against the latest collision and hazard state before advancing life once. Reject delayed packets from the previous life. If no safe point exists retain the pending wake and request recovery at a verified surface anchor. Do not repeatedly charge penalties. The fixture models a separate dead state and safe wake, while current `vm_died` restores HP immediately. Resolve that difference before integration.

## Support, warnings and transactions

1. Authenticate the caller and current session. Adopt B03's later common order over W03's earlier character-before-plot draft. Lock world, affected memberships, claims by UUID, storage by UUID, characters by UUID, inventory keys, then chunk versions and cells in stable zone and numeric coordinate order. Sort multiple rows within every class. Autonomous ticks, renewals, respawns and claim edits must follow the same order.
2. Recheck live access. Look up (world, character, edit UUID) before mutable version, distance and inventory checks. Match canonical intent including operation, sorted targets, expected versions and claim revisions, excluding credentials. Return the original committed answer on identical replay. Reject changed intent. A deliberate revision needs a fresh UUID. New work must pass freshness, reach, tool and complete version checks. A conflict returns current versions without side effects.
3. Derive unsupported rock and valid landing voids under lock. Exclude base, protected, player-built and preserved tunnel cells. Fixture limits are eight inspected roof entries and three falling units. Reject oversized components before removing the pillar. Never commit a truncated unsafe collapse. Each moved unit debits its origin and credits exactly one destination. Only the removed support pays inventory. Never create ore, reset excavation history or silently delete displaced material. Block the edit if suspended reserved rock would become unsafe.
4. Evaluate the entire resulting footprint against every occupant and wake route. Exclude lethal, blocked and unknown edges. Warn before activation with a server deadline and topology revision. Revalidate after the warning, including newcomers and competing edits. Defer or refuse on stale topology, no alternate path or exhausted search budget. A warning authorizes no terrain edit by itself.
5. Commit occupancy, inventory, hazard cursor, life changes, versions, one ordered event and receipt atomically. Publish only after commit. No partial public debris, phantom stock, sequence hole or double payment on retry.

**Broadcast and resync.** Persist pending intent and UUID before sending. Reauthenticate and retry uncertain results with the same intent. Treat an acknowledgement as reconciliation, never a fresh inventory increment. Public deltas omit credentials and private balances. Persist the contiguous sequence with local state, ignore older events, buffer gaps and request ordered pages from the watermark. Poll head on rejoin and periodically for a missed tail. If history expired, install one consistent checkpoint of terrain, claims, hazards, warnings, versions and sequence, then drain newer events. Refresh private HP and receipts separately. Keep affected cells read-only until caught up.

## Low-tier targets for measurement

These are proposed budgets, with no device measurements yet. Start with a 4 Hz active-frontier scheduler, 128 cell visits per world slice, 64 changed cells per delta and 32 KiB per resync page. On Low, target at most 2 ms p95 client work per frame for hazard projection and four simultaneous nearby dynamic lights. Cache darkness by chunk revision. Reduce effects before reducing safety cues. Carry excess work into later slices with fair scheduling. Freeze prospective activation while the safety graph is incomplete. Never drop damage intervals or split one atomic edit. Profile frame time, queue age, bytes, lock waits and wake latency on a low-end phone and desktop under concurrent floods.

## Compatibility and verification

Propose a disabled-by-default capability with additive state only after W05/W03/B03 agree on keys. Preserve old saves as hazard-inactive until provenance and exits are verified. Missing history cannot establish an empty or renewable cell. Keep unsupported clients out of writable hazard worlds. On rollback stop scheduling and new writes, retain receipts, clocks, warnings and cell history, and recover occupants safely before reverting presentation. Rehearse upgrades twice and restore a backup offline first.

**Real two-client plan, pending dependencies.** Use separate authenticated browser contexts and independent database connections on a disposable local realm. Record revisions, authority time, inventory, positions, event IDs and a final state digest on both peers.

- Owner opens and closes each liquid gate while the guest retries after revocation. Race a claim transfer and a cross-chunk flow. Compare protected cells, darkness boundary and warning visibility on desktop and touch.
- Race identical and different UUIDs against the same support with ample stock. Force a late failure after receipt insertion. Verify one winner, conserved material and no missing sequence. Repeat during B03 renewal and claim release.
- Block one escape route during the warning and move a second player into the isolated branch. Refuse activation. Reopen an alternate route and repeat. Verify safe clearance and that neither route can be silently sealed by another tick.
- Duplicate heartbeats across a poison boundary, lose the fatal reply, reconnect on a new session and send an old-life packet after wake. Verify one death, one penalty and one safe recovery. Drop, reorder and compact log entries and compare both clients after checkpoint recovery.

### Local evidence

Node 24.22.3, from `web/`.

```sh
node --test server/w07-cave-hazards-prep.test.mjs
node --experimental-strip-types --test src/game/data/{death,mining}.test.ts src/game/systems/homestead.test.ts src/game/world/mineLayout.test.ts server/rpc.test.mjs
```

13/13 W07 tests and 208/208 related tests passed, zero skips. An initial W07-only setup failure (`PGlite is closed`) came from registering tests across asynchronous initialization. Moving database setup to the test runner's before hook fixed it with all assertions retained. No remaining failure against the unchanged base suites.

The fixture uses a tiny graph, an injected clock and one in-memory PGlite connection with isolated tables. Concurrent promises are serialized. JSON reload restores state into a fresh fixture row. The prototype does not verify independent database races, durable process restart, actual permissions, full support physics, continuous fluid simulation, client convergence or performance. No production migration, browser capture, art or asset work was performed.
