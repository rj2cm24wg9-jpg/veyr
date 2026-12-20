# B08 · Raids and recovery — shipped homestead baseline

[B08 #46](https://app.notion.com/p/43c9e6f3587b81399127dfc45df6e46a) is Queued with no agent or branch in Notion. It depends on B02 and V09 and calls for a warning-to-defence-to-repair test plus a single outcome after rejoining mid-raid. B07 #44 is checkpointed at `32c66ad`. [B04 #45](https://app.notion.com/p/43c9e6f3587b810a9538fe9b45f40396) overlaps B1's farming work (`devin-b1-v10-farming`, `devin-b1-v10-farming-resume`), so it was skipped. No prior B08 or raid branch claim was found.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. The audit measures the existing solo homestead controls, not a raid. [The building gap audit](../aws-lane/AWS6_BUILDING_GAP.md) identifies no raid runtime, structure damage state or repair action. The tracker leaves raid timing and offline rules open; this branch does not choose them or change gameplay.

## Shipped baseline

The homestead controls and save are solo-only. `changePlot` in `Game.ts` requires a solo realm, and `changeHomestead` in `web/src/net/homestead-save.ts` writes the character's plot and material changes in the same local transaction. Placement spends materials; salvage removes the piece and returns half its costs, rounded down. Salvage does not repair damage.

From `web/` with a production preview running, use `node scripts/b08-recovery-audit.mjs --out <evidence-dir>` and repeat with `--mobile`. Use `--url` for a non-default port. The fixture supplies wood and teleports to a buildable spot. It uses the real building UI to place and salvage a floor, with a solo reload in between.

Desktop and emulated mobile both spent two wood to place the floor, restored the floor and wood debit after reload, and got one wood back when salvaging. No browser console or page errors were recorded. The restored-floor and after-salvage screenshots show the plot count moving from 1 to 0; the fixed-step after-salvage captures still display the prior “Ready to salvage” prompt. The audit checks the piece count and material return, not prompt refresh timing.

## Before the raid acceptance test

- Agree settlement ownership and defence/repair permissions with B02, plus a persistable piece damage/health model with the homestead owner. The current character-keyed solo homestead save is not a shared settlement record.
- Confirm the V09 dependency and decide what clock drives warnings and escalation and what, if anything, advances while players are offline.
- Once the realm owner provides authoritative raid state, exercise the warning, defence and repair with a client rejoining during the same raid. Compare raid identity, final structure state and rewards or costs from both clients, and verify there is only one resolved outcome. A solo reload is not evidence for this.
