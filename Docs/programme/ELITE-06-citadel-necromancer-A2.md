# ELITE-06 — Citadel Necromancer (stretch elite PROPOSAL)

Branch-only **PROPOSAL**, pending Charlie’s approval. The campaign classifies Necromancers as ranged support, not elites. This stretch proposal borrows the elite treatment for the single existing Dead Citadel caster; it does not rename or reclassify the family. A second phase would be an exception to the design bible’s one-phase elite default.

| Scope | Encounter |
| --- | --- |
| **PROPOSAL — preserve baseline** | `cn1` at local `(0, 78)` keeps **260 HP**. The claw fan keeps its **0.45 s** tell, **26 damage** and **0.60 s** recovery. The green, aimed soulfire circle keeps its **0.85 s** tell, **36 damage** and **0.80 s** recovery. |
| **PROPOSAL — second-phase exception** | Strictly below **50% HP (below 130 HP)**, only `cn1` uses a violet circle and **1.25 s** windup when the existing selector chooses soulfire. Targeting, hit shape, reach, damage, active window, recovery and cooldown are unchanged. The claw is unchanged. |
| **PROPOSAL — trophy only** | **Nave Ember Seal**, a cosmetic keepsake requiring separate Charlie approval. No item ID, reward row or payout. |

**PROPOSAL — scope and branch overlap:** The variant is appended to keep the original snapshot indices and is applied after base selection without changing an in-progress cast. A read-only merge preview with A3’s East Tower Necromancer branch found conflicts in the shared `mobs.ts` family table and selector. A3’s rule targets `wn1`, not `cn1`. If combined, retain both original entries, assign the two variants distinct indices, and preserve the separate `cn1` and `wn1` rules. No change to spawn, gates, loot, quest rules, seed, database, schema, migrations, model or any other encounter.

**PROPOSAL — reuse the shipped asset:** The Necromancer uses KayKit’s `skeleton_mage.glb`, registered as CC0-1.0 in `Docs/art/ASSET_REGISTER.csv`. Drive returned [one candidate](https://drive.google.com/open?id=1FL2OupW6sZbDhuklo_7CqS5swAz8z6IS) and [another with the same basename](https://drive.google.com/open?id=1hAQYKWJfcqpmZvb2J6XPw3dz52eVN2e6), but neither was byte-matched to the shipped Meshopt conversion. No new asset or Blender conversion.

## PROPOSAL — local verification

From `web/`, run `node scripts/citadel-necromancer-elite.mjs --url <built-preview-url> --out <evidence-directory>` and repeat with `--mobile`. The fixture uses the original Citadel spawn with debug placement, isolation, damage setup, and frame stepping. Actual keyboard or touch input parries the close-range claw, blocks green soulfire, and dodges violet soulfire. The mobile screenshots hide the temporary tutorial tip only during capture; the controls and world stay visible.

Both runs passed. The inspected `{desktop,mobile}-{phase-one,phase-two}-soulfire.png` captures show both circles fully visible. TypeScript, the unit suite (1,927 passed), and seed regeneration (no diff) also passed.

This is a local Single Player fixture, not an unaided campaign clear, hosted co-op check or live deployment.
