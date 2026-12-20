# S02 · Boss encounter rules

Order 33 · Astra · [Story specification](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd) · base `0dc5edd`

Test-only proposal. Keep the existing IDs and quest flags. The working anchors are Cookie 1, Bram 2, Boe 5, Finlay 11, Grave King 14 and Stevie 15. Charlie retains approval of the pre-final order. Numbered gaps are fixture slots with no invented lore or production unlock IDs.

## Decision and dependency map

Retain each authored fight. Put one order check in front of all main encounter starts and authoritative hits, and repeat it under the world lock before victory. Publish the next material right in the same transaction as death and eligible payouts. Never use a client animation, world snapshot or locally observed zero HP as a grant.

Read-only comparison with [S01 proposal at f0e4534](https://github.com/rj2cm24wg9-jpg/veyr/blob/f0e4534b18144c2ece1c50898f5bbc2b586dfe67/Docs/programme/S01-boss-order-A3.md) and its `web/src/game/data/bossInventory.ts`. This branch depends only on main. The fixture checks the six main IDs against `data/bosses.ts`. Slots 3–4, 6–10 and 12–13 are required gaps. A production route must remain closed at an unmapped slot. Never compact the six records into a complete campaign.

| Slot and existing ID | Base HP | Preserve | Proposed access after victory |
|---|---:|---|---|
| 1 Cookie, `cookie` | 380 | Nursery, slab, perch, slam, dizzy opening, Core and Green Gate | Tier 2, first S03 proof |
| 2 Bram, `bram` | 600 | Giant Forest shrine, maul tells and roots. Currently reachable in the starting region | Tier 3 |
| 5 Boe, `boe` | 720 | Kennel plates and gate, play beat, dive and dizzy window, Collar hand-in | Tier 6 |
| 11 Finlay, `finlay` | 1,500 | Keep winch, armoury and crypt, helm removal, rite, Wasteland descent | Tier 12 |
| 14 Grave King, `grave_king` | 2,600 | Confessor, Bone Gate, Throne of Femurs and court rite | Tier 15 including every required preparation tool and station |
| 15 Stevie, `stevie` | 900 | Existing Burger Land state and rewards require a compatibility decision. Current shared duel and early arch do not implement the final realm | Additional endgame access and exclusive victory rewards only |

For slots 1–14, open one distinct deposit, tool recipe or region entitlement for the next tier. The fixture uses symbolic rights. E01/E02 must supply actual IDs and alternate acquisition paths. S03 should prove Cookie → Tier 2 through crafting and mining after reload. Check for bypass through existing recipes, trades and carried high-tier picks. Preserve quest and portal checks as additional requirements. Optional encounters cannot consume a main slot, become mandatory or confer a main unlock. S06 must allow entry and preparation without Stevie loot. S07 has no sixteenth main boss.

## Integration audit at 0dc5edd

Paths below are relative to `web/`.

- **Entry and state.** `src/game/Game.ts:6376–6400` checks the local arena and world flag, reports membership and starts a dormant fight. `play/bossapi.ts#Boss` supplies phase, adds, reset, snap/applySnap, puppet state and hit flags. Cookie lives in `play/boss.ts`. The other factories register in `play/bosses/index.ts`. Keep their tell, hazard, phase, parry, vulnerability and dialogue logic. `systems/encounters.ts` handles ambient encounters, so it is unsuitable as the main completion ledger.
- **Existing replay exception.** `Game.ts:720–742,3250,6396` offers a harder solo rematch after death with crowns. Decide how legacy challenges survive the one-defeat rule. Exclude them from main completion, drops and access. Do not redirect that path to a new summon. Require the same next slot, story prerequisites and valid arena for natural and crafted starts. Serialize duplicate activation before consuming a summon. Refund or retain cost on refusal. Retry cost after a wipe still needs a decision.
- **Authority.** `Game.ts:7522–7541,7622,7702` consumes priced hits, flags and snapshots. `server/schema.sql:2396–2489 vm_boss_hit` already locks the world, checks location and throttling, handles an already-dead foe, sets world death and the flag, and pays items, XP and crowns only on successful grant insertion. `vm_grants` at 118 keys world, boss and character. No shared fifteen-slot prerequisite check was found. Add the check at authoritative admission and damage, including direct hits that bypass join. Validate the current attempt on every delayed result. Preserve the dead response for retries.
- **Eligibility and reset.** Default payout includes current-fight hitters and recent nearby members. Fight mode uses `vm_boss_eligible` at 2071 for contribution and presence. Keep that calculation on the server. `vm_boss_reset` at 2490 rejects dead and recently hit fights. Separate the attempt generation from the lifetime grant key. On wipe invalidate pending events, dispose adds and hazards, restore temporary props and keep the route traversable. A reconnect reads the committed result or restores the current attempt, phase, remaining warnings and hazards without re-triggering them.
- **Terrain.** `vm_mine` at 1399 resolves known seam IDs. This is insufficient evidence of protection for arbitrary excavation. The prototype uses each authored zone, centre and radius from `BOSSES`, independent of combat state. It rejects an entire brush batch on contact, even tangential contact. Production needs authoritative protected volumes for floors, walls, ceilings, supports, puzzle links, approaches and exits, including adjacent chunks. Validate all touched cells before terrain, durability or loot changes. Refuse missing protection data. The fixture's circular footprint cannot prove 3D coverage.
- **Scripted destruction.** A separate internal transition identifies an exact encounter, attempt, phase, cue and authored prop. The Cookie box is a synthetic permission example. Never accept a caller's scripted boolean, arbitrary coordinates or terrain brush on that path. Deduplicate cue delivery and replicate prop state. Restore on wipe. Persist only approved story changes. Keep escape and traversal possible after disconnect or victory.

## Prototype boundaries and decisions

The proposed world ledger uses an exact contiguous prefix. Natural and crafted entry lead to warning, active fight, resolved outcome, then commit. These are lifecycle states around the existing phase machines. The immutable candidate is published only after all eligible grant writes succeed. The fixture simulates a failed second payout and JSON reload. It assumes serialized access, trusted events and a server-derived roster. It cannot prove database concurrency, storage durability or client authenticity.

**Charlie decisions before implementation.** Confirm slots 1–14, completion scope and catch-up for absent or late co-op members, legacy rematch treatment, summon costs and compatibility for early Stevie and out-of-order saves. The test assumes world completion and personal grants per world. A defeated boss must never silently pay again to repair a gap. Preserve old flags, inventory, dialogue and grants. Design a versioned reconciliation for non-prefix saves before enforcing the new gate. Do not infer fifteen victories from an old Stevie flag.

**Difficulty.** Compare adjacent slots at equal party size and expected tier gear. The fixture requires increasing effective durability and pressure and preserves `PRESS_MIN_TELL` (1.2 s for pressure circles). It tests a synthetic curve and rejects ties at every transition for one through four fighters. It also calls real `bossTune` for each anchor. `data/bosstune.ts` suppresses extra client damage scaling when the realm supplies it. Keep `vm_party` and `vm_encounter_join` (2553, 2577) responsible for party scaling, grace joins and proportional health. Never stack both multipliers. The current 2,600 → 900 HP drop and 1.4 → 1.05 base damage multiplier drop at Grave King → Stevie show why the present data cannot certify the proposed curve. Measure median clear time, incoming damage, failed attempts and warning readability at equal preparation before accepting each pair. Tune mechanics and counterplay alongside numbers.

## Playwright and DevTools verification plan

1. On disposable local solo and two-client local realm saves, record build SHA, world, character, attempt and before-state. Use desktop and emulated touch, both cameras. Inspect screenshots at warning, impact, scripted break, wipe and victory for legibility and safe exits. No screenshots were captured for this rules-only prep.
2. At each prefix try the previous, next and a later boss through proximity and crafted activation. Inspect Network responses and authoritative state after refusal. No summon consumption, reward or terrain edit on rejection. Complete an optional encounter between two slots and confirm the prefix is unchanged.
3. Enter together, interrupt a tell, reconnect and change runners. Compare warning time, adds and prop state. Attempt generic excavation inside, across and just outside protected bounds before, during and after combat. Verify collision, resource counts and terrain after reload. Trigger the authored cue twice, wipe and retry with a stale prior-attempt event.
4. Race two finishing hits, drop the winning response, reconnect both clients, retry and reload twice. Compare world flag, grants, XP, crowns, items and access against the eligibility policy. Inject a payout failure in a local integration harness and verify full rollback. Test a late spectator and a character from a different world separately.
5. Exercise the newly opened material path. Prepare and enter Stevie after slot 14 without endgame goods. After slot 15 verify the exclusive right, ending continuity, free exploration and no mandatory repeat or successor.

No game content or graphics were created or acquired. No asset sourcing or live services were needed.

## Local verification

From `web/`, the prototype passed 12/12 and the related suite passed 282/282, with no failures or skips. TypeScript passed. The related suite exercises existing rules including local PGlite RPCs. The proposed progression rules remain isolated in the fixture.

```sh
node --experimental-strip-types --test src/game/play/s02-boss-encounter-prep.test.ts
node --experimental-strip-types --test src/game/data/{bosses.integrity,bosstune,encounters.integrity,mining,progression.integrity}.test.ts src/game/play/bosses/{bram,stevie}.test.ts src/game/systems/encounters.test.ts server/rpc.test.mjs
node_modules/.bin/tsc --noEmit
```
