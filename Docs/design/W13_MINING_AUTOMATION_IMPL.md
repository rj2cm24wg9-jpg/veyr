# W13 · Late-tier mining automation implementation

[Tracker row #49](https://app.notion.com/p/43c9e6f3587b81bcbd1bdb28a28dc6b7) is Queued, with no assignee or branch. It follows B3's S05 and needs W12, S05, and the late E08 batch. No W13, automation, drill, or rail claim appeared in the remote branch check. Later rows S06, S07, Q08 and B09 depend on further progression or a design decision.

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. W12 is on `devin-b3-w12`; S05's shipped audit is on `devin-b3-s05`; E08's pilot is on `codex/e08-tier-pilot-prep`. None establishes an approved late-tier extraction route. This isolated prep does not introduce one.

B3 owns implementation on `devin-b3-w13`. Astra owns the separate prep/spec and tests on `codex/w13-mining-automation-prep`. Handover reviewed at `0b10d9df92a844446d2c1d5605819eb01610b4c2`: the pilot needs one complete fresh seam per cycle. The existing one-strike planner is not itself a machine cycle.

## One extraction step

`planExtraction(snapshot)` is an unhooked reference for the future authority. It refuses recorded requests, unloaded machinery, missing progression, denied permissions, missing required materials, insufficient tools, and invalid or spent seams. One accepted call plans one strike using the existing seam damage and yield rules. A finishing strike checks capacity for the whole batch before planning any change. There is no clock or catch-up loop in the planner.

Today `vm_mine` locks the character and checks position, equipped pick, cooldown and the strike receipt, then pays into the character's bag when the seam breaks. It cannot deliver a batch to a machine container. A future authority must resolve tool, progression, loaded area, registered seam and target storage, permissions and any approved material requirements from trusted state; these are not client flags. Serialize receipt lookup, seam decrement, full-batch deposit and any approved input debit in the same transaction. Keep receipts with committed work so a retry cannot pay twice; do not record a refused output as a successful strike. A scheduler is separate and must bound work per loaded area without replaying the time it was unloaded. This prep does not specify fuel, equipment tiers, rail graph or scheduler tuning.

## Manual-loop browser baseline

From `web/`, run the local Vite dev server and use `node scripts/w13-manual-mining.mjs --out <evidence-dir>`; repeat with `--mobile`. The dev-only mining readout observes real solo seam state. The harness supplies a Stone Pick and takes a waypoint to the first Lanternvein copper seam. Both layouts exercise the real interaction and mining reply, not a machine or touch controls.

Desktop and emulated mobile both left the seam at four hits with no pick. Four Stone Pick strikes then paid three Copper and one Stone to the bag, only on depletion. Both runs reported no browser errors. The mobile depletion frame shows the reward and broken seam while the prior interaction prompt is still visible; this does not test prompt refresh timing.
