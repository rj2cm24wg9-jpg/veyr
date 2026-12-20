# Boss slot #6 — The Bellows Warden

Base: `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`. This isolated model belongs to [S05 Boss and tier batches](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264); it does not claim full S05.

**Approved by Charlie at 10:35 on 20 December: The Bellows Warden, 1,100 solo HP.** The approval is for the identity and base HP, not the rest of the tuning or production integration. DB and seed registration still require separate approval; neither has been applied. There are no registry, reward, spawn, save, or gating changes.

| Tuning reference | Solo HP | Four-player HP | Attack comparison |
| --- | ---: | ---: | --- |
| Boe, slot #5 | 720 | 2,016 | 22 damage on the dive; charge tells of 0.65–0.75 s |
| The Bellows Warden, slot #6 | 1,100 | 3,080 | Proposed: 23 damage; 0.85 s locked tell and 0.85 s recovery |
| Finlay, slot #11 | 1,500 | 4,425 | 30 damage on the slam; 42 on the rite; multi-hit combos |

Values are base tuning from `bosses.ts`, `boe.ts` and `finlay.ts`, before runtime modifiers. These are comparison points, not a proof of encounter difficulty. The proposed tell fixes the direction from its start and marks a 5 m lane, 2.2 m wide; hitting on release rather than tracking during the tell makes a sidestep reliable. No follow-up during recovery. The isolated model and tests cover target geometry, timing, and one hit per living target; the game does not import the model.

Before integration: approve the arena, validate the tell in third- and first-person at desktop and touch viewports, and compare solo attempts against Boe and Finlay with progression-appropriate equipment. For co-op, the existing boss authority must own the locked tell and release; verify both clients see the same lane and receive at most one hit before considering rewards or gates.
