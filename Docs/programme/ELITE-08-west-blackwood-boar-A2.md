# ELITE-08 — West Blackwood Boar (stretch elite PROPOSAL)

Branch-only **PROPOSAL**, pending Charlie's approval. Main treats the boar as an ordinary mob. This stretch elite targets only the existing `hb3` spawn at local `(-70, 60)` in Blackwood, at `boarWest` and apart from the southern boar pair. In regional campaign order it ranked after the Giant Forest east wolf (`w6`) and before the east Mire crocodile (`mc1`). A second phase would be an exception to the design bible's one-phase elite default.

| Scope | Encounter |
| --- | --- |
| **PROPOSAL — preserve baseline** | Keep **70 HP**. Charge keeps its **0.80 s** orange line and **14 damage** at or above half HP. The **0.50 s / 12 damage** fan gore stays unchanged at every HP. |
| **PROPOSAL — second-phase exception** | Strictly below **35 HP**, only `hb3` uses a **1.15 s** violet line (`0xbd7afa`) when its existing selector chooses charge. Hit geometry, direction tracking, damage, lunge, recovery and cooldown are unchanged. A charge already winding up does not change phases. |
| **PROPOSAL — trophy only** | **Blackwood Tusk**, a cosmetic keepsake requiring separate Charlie approval. No item ID, reward row or payout. |

**PROPOSAL — scope and merge overlap:** The appended charge stays out of the base attack pool and preserves the existing gore and charge indices. The mechanic-only merge preview found textual conflicts in `mobs.ts` with A1's Stilt Camp (`g1`), A3's Armoury Side Knight (`kk2`), and A2's Cart Hall Wolf (`mn2`). Resolve the shared selector by retaining all spawn-specific rules and keeping appended variants out of base selection. The same preview found no textual conflict with B1's Siltbiter (`mc2`) or B2's Gravetithe (a separate Wasteland preview). B2's Ratchetusk preview is on the opposite side of Blackwood, not `hb3`. No branches were merged or tested together. No spawn, gate, quest, loot, seed, database, migration, or model change.

**PROPOSAL — shared fixture hooks:** When integrating Cart Hall, keep one copy of `fixtureMobPosition` and `captureOverhead` in `Game.ts`. The boar fixture adds camera heading and height as trailing arguments, leaving Cart Hall's existing position and offset calls valid. Keep both helpers restricted to held Single Player benchmarks.

**PROPOSAL — reuse the shipped asset:** `shared_mob_boar_a.glb` is Meshy Community, **CC-BY-4.0**, as recorded in `Docs/art/ASSET_REGISTER.csv` and `Docs/art/RIGHTS_MESHY_CREATURES.md`. This is the existing library-plus-Terms decision, not per-file source proof. The [Drive file named `boar.glb`](https://drive.google.com/file/d/1NAH5V4tAYIhurzDLAS_l_gCF0NS0zf9T/view) was not matched to the shipped asset. No new asset or conversion.

## PROPOSAL — local verification

From `web/`, run `node scripts/west-blackwood-boar-elite.mjs --url <built-preview-url> --out <evidence-directory>` and repeat with `--mobile`. The fixture checks the original boar spawn and HP, then uses keyboard or touch input to parry and block the first-phase charge and dodge the second-phase charge. It returns the boar to its verified spawn before the second-phase charge so tree canopy cannot obscure the tell after the block. Only a held Single Player benchmark can reposition the boar or use the overhead camera. Screenshots hide transient tips, toasts, prompts and location banners, not the touch controls. These are local Single Player fixtures, not an unaided campaign clear, hosted co-op check, or live deployment.
