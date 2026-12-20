# Boss slot #6 — mechanics proposal (not approved)

Base: `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`. [S05 Boss and tier batches](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264) is unassigned and Queued; it needs S04, S03 and the W06 first batch and is paired with E08/W06. There is no standalone slot #6 tracker row. This is isolated proposal work, not a claim on full S05 or on S02/S03. W12 remains paused for W05's solo hook; B03, W11, E04, P04, slot #3, Stevie and Burger Land stay with their respective lanes.

Working identity: **The Bellows Warden** (proposal only). A directional pressure blast teaches players to sidestep a committed tell and punish recovery. Boe (#5) has 720 base HP and Finlay (#11) has 1,500 in `web/src/game/data/bosses.ts`; target the gap, not a new progression gate. No registry entry, rewards, spawn, assets, save, seeds, migration or DB changes.

| Tuning reference | Solo HP | Four-player HP | Attack comparison |
| --- | ---: | ---: | --- |
| Boe, slot #5 | 720 | 2,016 | 22 damage on the dive; charge tells of 0.65–0.75 s |
| Slot #6 proposal | 1,100 | 3,080 | 23 damage; 0.85 s locked tell and 0.85 s recovery |
| Finlay, slot #11 | 1,500 | 4,425 | 30 damage on the slam; 42 on the rite; multi-hit combos |

Values are base tuning from `bosses.ts`, `boe.ts` and `finlay.ts`, before runtime modifiers. These are comparison points, not a proof of encounter difficulty. The proposed tell fixes the direction from its start and marks a 5 m lane, 2.2 m wide; hitting on release rather than tracking during the tell makes a sidestep reliable. No follow-up during recovery. The isolated model and tests cover target geometry, timing, and one hit per living target; the game does not import the model.

Before integration: approve identity and arena, validate the tell in third- and first-person at desktop and touch viewports, and compare solo attempts against Boe and Finlay with progression-appropriate equipment. For co-op, the existing boss authority must own the locked tell and release; verify both clients see the same lane and receive at most one hit before considering rewards or gates.
