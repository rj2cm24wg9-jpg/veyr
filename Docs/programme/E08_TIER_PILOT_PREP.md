# E08 · Tier pilot and expansion prep

Main `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. [Pilot test](../../web/src/game/play/e08-tier-pilot-prep.test.ts). Prep only.

The T1 Stone Knife cannot mine copper. The T2 Stone Pick comes from hand-gathered flint, wood and fibre at a bench. Two overworld copper seams pay six copper and two stone after four strikes each. After a JSON bag reload, level 2 permits a forge upgrade costing the pick, four copper and two wood. The resulting T3 pick opens coal. Character level and equipment tier are separate. This assumes access to nodes, stations and level 2.

S03 should require the first playable gate and its evidence. Later batches 3–6, 7–10, 11–14 and 15 need independent boss and layer verification.

## What can proceed

The [E08 row](https://app.notion.com/p/43c9e6f3587b81f0b2d4ede94f687bc3) needs E03, E04, E05 and S01 for the pilot. Hand off a playable T1–2 build with the first ore gate demonstrated, usable gear, an identified boss flag and a mapped material exit. [S03](https://app.notion.com/p/43c9e6f3587b81c09cebd4fe34f21c15) also needs S02. Missing any of those blocks handoff. Start S03 without waiting for expansion, final catalogue totals or proof of the kill that S03 itself must deliver. Require one demonstrated victory transition before scaling.

The test uses real definitions and pure rules with simulated gathering, swings, station access and bag serialization. It assumes the level change. It cannot establish navigation, XP pacing, discovery UI, complete save compatibility, combat or realm authority. The S03 checklist uses synthetic attestations. This prep leaves the playable checkpoint open.

## Audit and proposed integration

Paths below are relative to web/src/game. Earlier prep branches were read without merging.

- E03 at cc2848b. Compare data/mining.ts with data/world.ts and data/items.ts. Iron seams alone create a circular route for a T4 iron pick requiring iron. Preserve an earlier source such as T3 v_king_cellar (five iron) or the Cookie pick. Loose Grave Iron in the waste takes T6 versus T7 at the seam. Record each source separately. A seal on two nodes cannot establish a global ore lock.
- E04 at e78334e. Track spent ingredients and discovery separately. The pilot spends the Stone Pick once. Reject inaccessible stations and a discovery trigger that requires its own output. Check both fresh and upgraded saves. The copper recipe uses raw copper directly. Record refining only where required.
- E05 at 8289dd4. Keep five-slot paths and alternatives such as Houndhide stamina versus Black Knight damage and block benefits alongside Grave Iron defence. Require repeatable repair inputs and preserve equipped IDs across upgrades. Never consume a unique boss reward for recurring repairs.
- data/bosses.ts, data/zones.ts, Game.ts and rules.ts. Cookie supplies the T4 pick and cookie flag. The game derives seal_cookie and the castle exit checks the flag. The test isolates both checks on iron_0 and iron_1. Boe's fang feeds Fangbreaker, Finlay gates the waste and Grave King grants a T7 pick. Six boss definitions and Stevie's T4 flipper cannot establish the planned 15 exits. Cookie is a candidate. S01 maps legacy flags and Charlie approves the pre-Stevie order.

## Independent checkpoints

[Catalogue](https://app.notion.com/p/43b9e6f3587b8117b905ddc54d00733b) and [story](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd) guide the review. Layer bands follow the [terrain proposal](https://app.notion.com/p/43b9e6f3587b81269165cec548e31dd9). Numbered slots and deposit exits are test proposals. Keep item tier, story order and physical depth separate in production.

| Checkpoint | Boss and layer pairing | Evidence still needed |
| --- | --- | --- |
| 1–2 | S01/S02 to S03, L1 surface | Play the starter route and demonstrate one permanent unlock in S03 |
| 3–6 | S05/W06 slots 3–6, L1 to L2 at 4 | Prove first hard rock entry, resolve iron alternatives and document T5 access despite no T5 ore definition |
| 7–10 | S05/W06 slots 7–10, L3 to L4 at 10 | Verify Grave Iron entry, ruins exit and volcanic access. Main items and ores stop at T7 |
| 11–14 | S05/W06 slots 11–14, L4 to L5 at 13 | Prove volcanic exit, abyss access and pre-final supply route |
| 15 | S06 Stevie last, W06 L5 | Obtain all fight preparation before victory. Verify extra endgame material access afterward without a repeat kill |

For each row retain a separate build SHA, save seed, prior checkpoint and per-tier evidence links. Record natural and locked sources, minimum pick, refining and station costs, armour categories, weapon families, unique drops, renewable repairs, upgrades, licensed assets, balance measurements and actual playtest. Capture the boss flag before and after, material change and next entry. Review distinct obtainable IDs against the catalogue minima and exclude duplicate IDs and recolours. Synthetic tests check record shape, ordering and omissions only. Reviewers must verify the links, prerequisite reachability and paired builds.

## Implementation verification

1. In Playwright start fresh on desktop and mobile in both cameras. Gather, craft, equip, attempt the wrong tool, exhaust two seams, reload, try the level refusal and forge at level 2. Inspect HUD, station prompts, counts, touch reach and gate reasons in screenshots. Record elapsed time and hits.
2. With two realm contexts check the locked deposit and exit before combat. Protect arenas against digging while allowing scripted destruction. Win once, interrupt acknowledgement in DevTools, reconnect and reload both saves. Compare quest flags, unique rewards, recipe visibility, deposits and balances against server receipts. Retry and confirm no extra reward or cost. Check a legacy save too.
3. Repeat at each boundary with the preceding save and a skipped prerequisite. Attach traces and inspected captures to that checkpoint before handoff. No browser, asset work or live database operation is part of this prep.
