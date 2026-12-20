# Stevie #15 — 3,200 HP retune

**NOT APPLIED.** Charlie approved the 3,200 HP balance target at 09:54; applying `STEVIE-HP-01.sql` still requires Charlie's explicit approval. This branch starts from `cb866a3fe6b39af73717a909012827a72ee5b993`. It does not include the separate Stevie mechanics branch.

## What changes

- The shared boss catalog and generated `web/server/seed.sql` set Stevie's base HP to 3,200, above Grave King's 2,600. The ordering check covers only the six implemented bosses in Charlie's approved sequence: Cookie #1, Bram #2, Boe #5, Finlay #11, Grave King #14, and Stevie #15. HP is not a measurement of overall difficulty.
- The standard 0.60 party scale gives pools of 3,200 / 5,120 / 7,040 / 8,960. Realms using strict encounters still apply their configured `vm_party` multipliers to the same base. The hit/reset/join RPCs already read the server catalog. The solo backend replays the upsert seed when its schema/seed hash changes; no separate solo migration is needed. Neither path rewrites existing world fight state.
- No damage, rewards, boss mechanics, quest, portal, gating, Burger Land transition, or original `STEVIE-01.sql` change. The generator keeps the original onboarding migration's 900 HP frozen; fresh seeds use 3,200.

## Hosted approval and rollback

`web/server/migrations/STEVIE-HP-01.sql` updates only the existing Stevie catalog row when it is still 900 HP. It leaves missing, already retuned and unexpected HP values alone. It never creates the boss, zone, portals or rewards. If the separate onboarding migration is approved and run later, re-run the retune after it; the original upsert writes 900.

Schedule the retune between encounters. Saved active pools keep their current HP, max and fight number; the next normal reset derives its pool from the new base. A strict encounter's normal party resize uses the new base while retaining the fraction of HP left, which is why the retune should not be applied during fights. Completed kills, flags, grants and rewards remain intact. Roll back between fights by running the commented, guarded 3,200 → 900 catalog update separately. If rolling back the release, also revert the client catalog and generated seed together so future solo reseeds do not reintroduce 3,200.

[S01 · Story and boss mapping](https://app.notion.com/p/43c9e6f3587b81529002d0ae4dec2818) was Queued, Order 13, Needs Q01 / E01. Its evidence records Charlie's 08:56 known-boss order, with Stevie last. No tracker writes.
