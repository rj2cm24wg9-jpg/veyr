# W13 · Late-tier mining automation prep

[Tracker row 49](https://app.notion.com/p/43c9e6f3587b81bcbd1bdb28a28dc6b7) and [terrain spec](https://app.notion.com/p/43b9e6f3587b81269165cec548e31dd9). Main 0dc5edd. [In-memory pilot](../../web/server/w13-mining-automation-prep.test.mjs). All tuning below is proposed.

Start with a verified manual extraction loop. Pilot one machine feeding a bounded container on one valid W12 route. Never simulate every machine in the world. W12 transport, S05 ordered victories and the E08 late-tier batch remain implementation dependencies.

## Main audit

Paths relative to web/. src/game/data/mining.ts:10–27,67–74 defines tier, hits, damage and drops for seams. A T4 Iron Pick on silver takes five strikes for two silver and one stone. src/game/data/items.ts:129,193 defines that pick and the T7 Soulbreaker. These are existing tool powers. They do not establish late story progress. The pilot uses a finite pool of fresh silver seams to exercise real yield rules without inventing late ores.

server/schema.sql:777–780 takes the highest pick tier in inventory. At 1356–1367 gathering locks world and character, checks seal, tool and timing, then reduces node stock. Possession alone cannot authorize machinery. Reconcile node stock and terrain depletion before connecting a drill. Never pay both representations. src/game/data/zones.ts:67–92 describes travel portals. The audit found no usable W12 freight route or machine scheduler on this base. The route flag stands in for a validated connection to one local bin.

## Proposed authority matrix

| Concern | Server decision and source | Invariant |
| --- | --- | --- |
| Commission and operate | Require personal E08 tier 13, contiguous S05 credit through boss 12, manual mastery and current membership. Bind machine to that character. | A borrowed pick, realm flag or another character on the account cannot confer progress. Check again before work and collection. |
| Site and transport | W03 owns the exposed deposit and depletion version. Check B02 permissions, host, ore, seals and the entire machine, route and bin footprint. W12 owns route integrity. | Broken support, inaccessible layer, protected cell or revoked access pauses work. Preserve stored goods. |
| Clock | Server lease and monotonic interval cursor. Consider only active nearby machines with a per-world work budget. | Proposal of one cycle per 60 seconds, at most two per wake. Drop excess and blocked cycles. Zero offline production. Reset cursor on disconnect and resume, including worker downtime. |
| Extraction | Use the same effective bit power, remaining hits, material and drop resolver as manual mining. | Reserve space for every drop before removing stock. One fresh seam per cycle in the fixture. Pause on partial manual seams until shared damage accounting exists. |
| Costs | If approved, debit one fuel unit per required strike and one maintenance unit per completed seam. | Never debit for refused work. Exclude renewable inputs derived solely from the machine's own output until the economy is reviewed. |
| Storage | Owner requests the complete bin at its observed revision. Server validates bag room and moves the whole batch. | For each item, cumulative yield equals remaining bin stock plus delivered units. No partial delivery or silent overflow. |
| Retry | Private receipt keyed by world, character and action UUID with operation, machine and expected revision bound to it. | Validate identity first. Matching retries return the original result before mutable checks. Changed payload fails. A new ID at an old revision cannot take later production. |

## Implementation handoff

1. Verify the manual route on a real seed and map personal milestones to durable IDs. Test inherited worlds and alternate characters. A missing milestone fails closed. Approve an explicit recovery path for old saves.
2. Propose machine(world, id, owner, bit, source, route, bin, fuel, service, cursor, revision), work(world, machine, interval_end) unique per interval, and claim receipts as above. Keep the scheduler internal. Expose only authenticated claim(machine_id, expected_revision, action_uuid) with session context. Persist pending UUIDs across reconnect.
3. Serialize with manual edits and transport changes. Lock world, sorted claims and chunks, source, routes, machines, containers and characters in a shared order. Revalidate under lock. Commit source version, work identity, cursor, inputs, complete output and ordered change event together. Commit claim receipt with inventory transfer. Roll back the entire operation on fault. Publish after commit and resync from a snapshot on sequence gaps. Stop the pilot safely if a route disappears. Do not delete the bin.
4. Gate rollout behind a disabled-by-default capability. Start legacy worlds with no machines or accrued time. On restart invalidate stale leases. Limit worker wakeups and measure queue delay, transaction time and frame cost at the active cap before expanding.

## Evidence and review

The tests use synthetic progression, session, permission and route state. Copy-on-write simulates aborts. JSON round trips model response loss. Promise submissions exercise both serial orders for two owners competing for the final seam. No independent database connections, real persistence, live route, browser, scheduler load or network authority was verified.

Repeat on two clients and two database connections. Race manual extraction against two machines, race claims against a full bag, cut a rail mid-cycle, revoke a claim and crash before and after commit. Compare source versions, work records, inventory, receipts and both costs after restart. Check offline lease expiry without a clean disconnect. Verify no route teleports goods or strands players.

**Charlie decisions outstanding.** Confirm unlock milestones, owner versus shared rights, eligible ores and regeneration, fuel and maintenance approval, cadence, active limits, offline cap, storage size and recovery when ownership changes. The numerical examples and owner-only policy are test proposals. No asset or visual work required.
