# W13 · Late-tier mining automation implementation

[Tracker row #49](https://app.notion.com/p/43c9e6f3587b81bcbd1bdb28a28dc6b7) is Queued, with no assignee or branch. It follows B3's S05 and needs W12, S05, and the late E08 batch. No W13, automation, drill, or rail claim appeared in the remote branch check. Later rows S06, S07, Q08 and B09 depend on further progression or a design decision.

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. W12 is on `devin-b3-w12`; S05's shipped audit is on `devin-b3-s05`; E08's pilot is on `codex/e08-tier-pilot-prep`. None establishes an approved late-tier extraction route. This isolated prep does not introduce one.

B3 owns implementation on `devin-b3-w13`. Astra owns the separate prep/spec and tests on `codex/w13-mining-automation-prep`. Handover reviewed at `0b10d9df92a844446d2c1d5605819eb01610b4c2`: the pilot needs one complete fresh seam per cycle. The existing one-strike planner is not itself a machine cycle.

## Handover reconciliation

`planExtraction(snapshot)` remains a one-strike reference. `planPilotCycle(snapshot)` models one whole fresh seam, using the equipped bit's shipped item definition and the same damage and drop rules as manual mining. It refuses partial seams, invalid bits, insufficient inputs and bins without room for every drop. With a T4 Iron Pick on fresh silver, it plans two silver and one stone for five fuel and one service unit. These are proposed pilot costs, not live economy rules. Neither planner mutates state or runs a clock.

Astra's tests run at the pinned prep commit: they exercise an in-memory scheduler and claim path, not B3's planner. B3 tests call the planner directly. The branches stay separate so the spec and pilot fixture have a single owner and neither file is copied.

| Gap | Disposition |
| --- | --- |
| One strike versus a whole cycle | Covered by the fresh-seam cycle planner and direct tests for the silver batch, strike cost, partial seams, wrong bits and whole-bin capacity. |
| Personal unlock and ownership | The planner consumes resolved flags, not client authority. Queue durable E08 tier, contiguous S05 credits, manual mastery, current membership and character ownership checks for both work and collection. Legacy saves need an approved recovery path. |
| Site, source and transport | Queue W03 source/version reconciliation with both manual extraction paths, plus B02 permissions, host rules, and W12 route and full-footprint revalidation under lock. Pause if access, support, exposure or a route fails; preserve the bin. |
| Time and inputs | Queue a server lease, monotonic interval cursor, nearby/per-world budget, and discarded blocked, excess and offline time (including worker downtime). Proposed cadence and costs are not approved. |
| Storage, retries and atomicity | Queue one transaction for source/version, work identity, cursor, costs and full-bin deposit. Authenticate before receipt lookup; replay only matching world/character/action/operation/machine/revision requests. Check current permissions and bag space for new claims and atomically transfer the whole bin with its receipt. Verify rollback, shared-source races and reconnect with two real connections before rollout. |

Shipped `vm_mine` checks the equipped pick, cooldown, position and strike receipt and pays the bag. It cannot feed a rig. No machine, server endpoint, scheduler, save change or rollout gate is included in this branch. Authority integration remains queued until the prerequisite systems and Charlie's policy decisions are ready.

## Manual-loop browser baseline

From `web/`, run the local Vite dev server and use `node scripts/w13-manual-mining.mjs --out <evidence-dir>`; repeat with `--mobile`. The dev-only mining readout observes real solo seam state. The harness supplies a Stone Pick and takes a waypoint to the first Lanternvein copper seam. Both layouts exercise the real interaction and mining reply, not a machine or touch controls.

Desktop and emulated mobile both left the seam at four hits with no pick. Four Stone Pick strikes then paid three Copper and one Stone to the bag, only on depletion. Both runs reported no browser errors. The mobile depletion frame shows the reward and broken seam while the prior interaction prompt is still visible; this does not test prompt refresh timing.
