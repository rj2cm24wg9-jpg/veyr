# S06 · Stevie and tier 15

[Tracker 50](https://app.notion.com/p/43c9e6f3587b8151837df2492e21f34e) · [Spec 05](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd) · 20 Dec 2026 · Astra · main `0dc5edd`

**Prep only.** Stevie is the final and hardest main boss. S05 and E08 must supply the preceding victories and home-side tier 15 progression. Burger Land remains single-player. STEVIE-01 has no approval for hosted application. No production, schema, asset or client changes.

The current bun arch lacks a story prerequisite, the encounter uses Finlay's three-phase duel and Stevie has 900 HP compared with the Grave King's 2,600. The proposed finale needs a separate authority check even if the old arch remains visible.

## Main audit

Paths below are relative to web. The [chapter draft](https://app.notion.com/p/43c9e6f3587b81daa898dbbb12ab65cc) and [ending guide](https://app.notion.com/p/43c9e6f3587b81338d38dc89b1d05c90) describe intended play. S02 (0be7458) and E08 (e1438dc) are prep references only.

| Surface | Current evidence | Consequence |
|---|---|---|
| Route | src/game/data/zones.ts 114–115 has over_burger and burger_over. Game.ts 2034–40 and 4074–78 guide travel and check realm availability. items.ts 459 and waste_npcs.ts 28 hint at the salt road. | A hint or possession of the shard cannot prove fourteen victories. Keep return travel available. |
| Encounter | src/game/play/bosses/stevie.ts 18 reuses Finlay. data/bosses.ts 48–56 and data/bosstune.ts 57–58 give Stevie lower HP, party growth (0.60 vs 0.65) and damage multiplier (1.05 vs 1.40) than Grave King. | Current numbers give no hardest-finale guarantee. Replace the inherited script independently of Finlay. |
| Settlement | server/schema.sql vm_boss_hit locks the world, checks location and hit rate, guards dead bosses, writes flags and grants. vm_boss_eligible covers fight participation. vm_grants keys world, boss and character. | Reuse uniqueness and transaction boundaries. Presence or damage alone misses objective work. Check solo rematch crowns in Game.ts 720–742 separately. |
| Recovery | vm_boss_reset guards dead and recent fights. vm_encounter_join and vm_died handle membership and death. Game.ts 400 has victory presentation, while 651 and 8377 reference earlier endings. | Persist the finale attempt, scripted objects and ending separately. STEVIE-01 seeds the older encounter and cannot establish this contract. |

## Proposed authority matrix

Use the solo save authority now. Any future hosted implementation must derive identity from authentication and positions from validated movement. The fixture supplies trusted events directly.

| Operation | Authority and invariant | Client role |
|---|---|---|
| Travel and counter | Check ordered world and character histories through 14, personal tier milestone, salt road and registered Pass of the Living. Recheck on summon, every cue and settlement. | Show missing evidence, offer a public register replacement, allow exit and free retry. A tunnel, party leader or traded gear grants nothing. |
| Start and fight | Validate counter proximity and unpaid order. Allocate a new attempt. Check life, session, bounds and expected stage. Only scripted actions affect the counter. | Send intent and request UUID. Render authoritative cues and resync on disagreement. |
| Death and reconnect | Remove dead fighter credit. Respawn outside with a new life. Last active death clears the attempt. Rotate session on reconnect and restore the committed cursor. | Discard predicted damage and old actions. Read the snapshot before retrying a lost request. |
| Victory and claim | Lock world, attempt, then character rows in stable ID order. Commit terminal flag, second bowl, individual grants, inventory and operation receipt together. A claim only reads a grant. | Replay the same UUID and payload after lost acknowledgement. A different intent with that UUID fails. |
| Terrain | Reject any generic excavation footprint intersecting the protected volume before spending or mutating, including tangent brushes. | Preview refusal. Collapse uses encounter props only. |

The fixture stores the fourteen prerequisites separately from terminal victory. Confirmed anchors are Cookie 1, Bram 2, Boe 5, Finlay 11, Grave King 14 and Stevie 15. Resolve symbolic slots against the approved S01/S05 ledger. Never infer missing wins from equipment.

## Implementation handoff

1. **E08 and S05** — verify the Royal Seat drill route after Grave King. Charged drill → home-side realmheart → Primordial Excavator → crownmetal and eclipse. Offer Realmwarden, Eclipse or mixed refits, public healing, ammunition and repairs. No complete set, secret drop or Stevie material should be needed. Only the tempered finish depends on victory in this model. Verify actual costs and renewable supplies separately.
2. **Encounter** — implement four stages with server checks for the flipper duel and order rings, tray slots breaking grill chains, reverse evacuation bells, then ticket protection during collapse, stamp interruption and final strike. The fixture compresses these into ordered cues and assumes ferry → kennel → mine. Validate the actual evacuation order, telegraphs, timing and collision before integration.
3. **Economy** — one world win and one grant per eligible character. Preserve one Flipper (currently tier 4), two greater draughts, 1,100 XP and 250 crowns per new grant pending balance approval. Model Last Receipt and supper recipe as entitlements. Check existing unique items and full bags before writing. Witnesses should see the changed world without replaying payouts.
4. **Saves and ending** — reconcile old flags, death records and grants before enabling admission. Preserve inventory, unknown fields and earlier travel. Route conflicting records to review. Offer previously paid saves a non-paying homecoming after reconciliation. Let either ledger choice reach the same unlocks, return to Hearthfen and ring the second bell on the same save. No sixteenth main boss.

## Charlie decisions and release checks

- Confirm personal catch-up versus shared world access, exact tier proof, Pass recovery, and treatment of early solo kills. The fixture conservatively blocks all legacy admissions and only classifies synthetic snapshots. It does not migrate saves.
- Confirm support credit, late arrivals, downed players, disconnect grace and wipe timeout. The proposed two accepted actions per online, living, nearby recipient can exclude support players. Eight cues cannot represent real party contribution. Test four-player fairness before adopting a threshold.
- Approve rewards, optional relic handling, rematch policy, endings and tuning. Compare each adjacent pair at equivalent gear and party sizes 1–4 using effective durability and pressure per minute. Keep readable tells at least 1.2 s for press attacks. Synthetic increasing values test the rule only. Measure clear rates, damage taken and retries with real players.
- **Hosted release blocked** pending Charlie's explicit migration approval and a separate reviewed schema and compatibility plan. Keep Burger Land solo. Test two independent authenticated connections on an approved disposable environment, racing final hits, lost acknowledgements, inventory overflow, old clients, restart during payout and a reconnect after everyone leaves. The single PGlite connection serializes callers and cannot establish multi-session lock behaviour.
- After integration, use Playwright and DevTools on desktop and mobile in both cameras. Inspect screenshots of denied entry, counter exit, each tell, edge excavation and the second bowl. Verify refresh at each stage, wipe and free retry, both endings with rewards stored and no optional detours, then reload twice. Compare authority snapshots and payout totals. No browser, visual, physics or live verification in this slice.

## Reproduction

Node v24.22.3 from web, using Bash. The first check pins main's gaps and should be reviewed when those gaps change. The remaining checks model proposals. No new asset, licence, Drive retrieval or graphics tooling was needed.

```bash
node --experimental-strip-types --test server/s06-stevie-tier15-prep.test.mjs
node --experimental-strip-types --test src/game/data/{bosses.integrity,bosstune,death,encounters.integrity,mining,progression.integrity}.test.ts src/game/play/bosses/{bram,stevie}.test.ts src/game/systems/encounters.test.ts src/net/solo-save.test.ts server/rpc.test.mjs
```

12 targeted and 295 related checks passed, with zero failures or skips.
