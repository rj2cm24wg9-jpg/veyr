# ELITE-07 — Cart Hall Wolf (stretch elite PROPOSAL)

Branch-only **PROPOSAL**, pending Charlie’s approval. Main treats black wolves as flankers, not elites. This stretch proposal targets the existing Cart Hall spawn `mn2` at local `(7, 45)` in Lanternvein Mine, separate from the Abandoned Cut and Dangerous Depths wolves. A second phase would be an exception to the design bible’s one-phase elite default.

| Scope | Encounter |
| --- | --- |
| **PROPOSAL — preserve baseline** | Keep **80 HP**. The pounce keeps a **0.55 s** orange line tell and **17 damage** above and at half HP. The **0.42 s / 15 damage** bite and **0.60 s / 18 damage** rend are unchanged at every HP. |
| **PROPOSAL — second-phase exception** | Strictly below **40 HP**, only `mn2` uses an ice-blue line and a **0.90 s** windup when the existing selector chooses pounce. Direction tracking, hit shape, range, damage, lunge, recovery, and cooldown are unchanged. No in-progress attack changes phases. |
| **PROPOSAL — trophy only** | **Cart Hall Fang**, a cosmetic keepsake requiring separate Charlie approval. No item ID, reward row, or payout. |

**PROPOSAL — scope and branch overlap:** The appended variant keeps the original black-wolf attack indices intact and stays out of the base selection pool. A3’s Lanternvein Deep Wolf (`mn3`) replaces rend through a spawn-specific attack table; B1’s Veinmend (`mn1`) uses a solo-preview configuration with a heal and no pounce. A read-only merge preview found conflicts in `mobs.ts` with each branch. On integration, keep the original indices stable, resolve variant indices per spawn, preserve `mn3`’s separate table, and keep the Cart Hall pounce out of `mn1`’s table when deriving it from the shared base. No spawn, gate, loot, quest, seed, database, migration, or model change.

**PROPOSAL — reuse the shipped asset:** [`animal_wolf.glb` in Drive](https://drive.google.com/file/d/1DyPKscYtK2Nq8h4Vv9B8QOeWMwyXciuJ/view) matches the shipped file’s SHA-256: `f94a7b28d6ea1d5a419707104644c51cbee5b7d59347b8153e9c8b068a24e30`. The asset register lists it as Quaternius **CC0-1.0**, with no exact pack URL recorded. No new asset or conversion.

## PROPOSAL — local verification

From `web/`, run `node scripts/cart-hall-wolf-elite.mjs --url <built-preview-url> --out <evidence-directory>` and repeat with `--mobile`. The fixture checks the original Cart Hall spawn, then uses debug placement, isolation, damage setup, and frame stepping. Actual keyboard or touch inputs parry and block the first-phase pounce and dodge the longer second-phase pounce. The captures hide the tutorial tip only. The orange and blue cues were distinguishable, but camera framing and overlays prevented an unobstructed view of both complete tells. Visual verification remains open.

This is a local Single Player fixture, not an unaided campaign clear, hosted co-op check, or live deployment.
