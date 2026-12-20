# ELITE-09 — Southwest Mire Caiman (A2 stretch elite PROPOSAL)

Branch-only **PROPOSAL**, pending Charlie's approval. The shipped `mc4` is an ordinary Mire ambusher. This stretch elite uses its authored southwest bank spawn at local `(-60, -90)`. The second phase is an exception to the one-phase regional elite default.

## Storyline fit

[The Second Bell](https://app.notion.com/p/43c9e6f3587b81338d38dc89b1d05c90) keeps the main bosses in strict order. This is neither a main boss nor a listed optional story boss; leave the Mother of the Weir, Reed Marshal and Keeper of the Dry Page routes untouched. No seal, clue, terrain edit, recipe or reward is needed to fight it or advance past it. No new placement, spawn key, quest, loot, save flag, seed, schema or migration is proposed.

## Encounter

| Scope | Behaviour |
|---|---|
| Shipped baseline | **160 HP**. Bite: **0.95 s** fan tell, **24 damage**. Tail: **0.70 s** orange circular tell, **18 damage**, **2.6 m** tell radius, **1.0 s** recovery. |
| **PROPOSAL — phase two** | Strictly below **80 HP**, if the existing selector chooses tail, use a **1.10 s** pale-blue circle instead. Keep its collision, damage, knockback and recovery unchanged. Bite remains unchanged. |
| **PROPOSAL — trophy only** | **Siltbank Scute**, a cosmetic keepsake. No item ID, reward row or payout; separate approval required. |

## Asset and branch overlap

Reuse the shipped `shared_mob_caiman_a.glb` unchanged. The [Drive source listing](https://drive.google.com/file/d/1RKdoRoslRvJ5k2N9fbAQlOmpWBXRXFlQ/view) matches the original filename suffix recorded in `Docs/art/RIGHTS_MESHY_CREATURES.md`. `Docs/art/ASSET_REGISTER.csv:334` lists the shipped derivative as Meshy Community **CC-BY-4.0**, under the existing library-plus-Terms decision; this is not a new per-file license or byte-match claim. No Blender conversion, new art or redistribution is proposed.

- A1’s Chapel Reedjaw and B3’s Flintmantle already use `mc1`; B1’s Siltbiter uses `mc2`. Reedjaw edits the same `mobs.ts` selector and Siltbiter edits caiman configuration/combat. `mc3` is close to the earlier Silt Register survey footprint and is untouched. B2’s Sluiceback has a separate preview arena.
- A2’s West Blackwood Boar also changes the selector. Compose disjoint spawn rules after base selection. Keep both original caiman attack indices and append the new variant outside the base selection pool. Preserve the benchmark hook interface if combined; no combined build was tested.

## Verification

The local desktop and emulated-touch fixtures use a disposable Single Player character and check the authored spawn before combat. They use real Block/Parry and Dodge inputs and capture both tail tells at a clear point on the same bank. Benchmark-only hooks read the current attack, position the caiman for the captures, and draw a temporary overhead view before restoring the ordinary camera. This is not a normal campaign clear, hosted co-op test, or live verification.

Both Playwright fixtures passed: bite parry, held block against the baseline tail, and dodge through the proposed tail. The four inspected screenshots show both circular outlines clear of reeds and screen controls.

Run from `web/`: `node scripts/southwest-mire-caiman-elite.mjs --url <preview> --out <directory>`, then repeat with `--mobile`.
