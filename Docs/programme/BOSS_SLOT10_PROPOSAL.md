# Boss slot #10 — The Ringwright (mechanics proposal)

Base: `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`. This is a proposal under [S05 Boss and tier batches](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264), not a claim on the full ticket. A3's S01 audit (`f0e4534`, `Docs/programme/S01-boss-order-A3.md`) places #10 at the Keep approach and leaves #9 (outer Keep transition) open. The main-branch AWS6 boss-order draft also lists #9 as open. No live #9 stats or remote #9 branch were found; recheck against the approved #9 once available.

The proposed role is one step above #9 and below Finlay, without moving the Keep captain or changing the broken-ring sequence. No registry, database, item, spawn, seed or gating changes.

## Tuning and counterplay

| Phase | Tell | Dodge | Punish |
| --- | --- | --- | --- |
| 1 (above half HP) | **Anvil Fan:** raise the hammer; mark a locked 120° wedge, 4 m long, for 0.95 s. | Move sideways out of the wedge or time the existing dodge to the impact. | One 24-damage hit at release, then 0.85 s of recovery. |
| 2 (half HP and below) | Alternate the fan with **Rivet Ring:** brace at a fixed point; show both edges of a 1.8–4.5 m band for 1.10 s. Finish any current tell before changing attacks. | Step inside the ring or out past it; a timed dodge also works. | One 28-damage hit at release, then 0.95 s of recovery. No overlapping tells or damage. |

The proposed 1,400 solo HP with 0.60 scaling produces 3,920 HP for four fighters. Finlay is 1,500 / 4,425 with 0.65 scaling (`web/src/game/data/bosses.ts`), with a 30-damage slam, 42-damage rite, and chained swings (`web/src/game/play/bosses/finlay.ts`). The Ringwright trades Finlay's tracking and combos for alternating positional reads and longer, guaranteed openings. This anchors the upper bound, not a playtested ranking. The lower bound is unverified until #9 has an approved kit: compare damage taken, successful dodges, time to win and attempts with matched pre-fight gear before approving #10. Do not invent #9 HP or take over that slot.

**Proposed unique drop: Ringwright's Gauge**, a first-clear accessory that shows the edge of the player's own heavy attack while charging. No damage bonus, traversal key, material gate, or repeat payout. Name, utility, eligibility and icon are design only. No asset was selected, created, processed or shipped; search the Drive vault/master catalogue and Meshy sources and clear per-file rights before sourcing the icon or model.

No production code imports the TypeScript model, so it isn't playable yet. A playable trial needs a coordinated seam in `Game.ts` for opt-in spawn, strike dispatch, and teardown without hosted boss RPCs. That file is already changed by W05 and V09. The normal zone builder dispatches through `BOSSES` and `BOSS_FACTORIES`, then starts realm boss RPCs for registered encounters; adding an entry there is not a no-registration trial. Once a seam is available, verify both telegraphs in desktop and touch Playwright and run matched attempts against #9 and Finlay.
