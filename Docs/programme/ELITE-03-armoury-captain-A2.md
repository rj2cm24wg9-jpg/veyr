# ELITE-03 — Armoury Captain mechanics (PROPOSAL)

Branch-only **PROPOSAL**. The second phase is an exception to the design bible’s one-phase elite default and requires Charlie’s approval. All encounter numbers below are labelled as either unchanged baselines or proposed tuning.

| Scope | Encounter |
| --- | --- |
| **PROPOSAL — preserve baseline** | Black Keep Armoury Captain, spawn `kk1` at `(-24, 40)`, with **260 HP**. The line cleave retains its **0.90 s** windup and **32 damage**. The original fan sweep retains its **0.75 s** windup and **26 damage**. |
| **PROPOSAL — second-phase exception** | At or below **50% HP (130 HP)**, only `kk1` uses a blue fan and a **1.10 s** windup when the existing selector chooses sweep. The cleave and the sweep's damage, reach, active window, recovery, and cooldown are unchanged. |
| **PROPOSAL — trophy only** | **Captain’s Broken Crest**, a cosmetic trophy concept pending Charlie. No item ID, reward entry or payout. |

The proposed sweep variant is appended after the existing attack entries, preserving existing snapshot indices and attack-selection history. The other Keep knights, spawn, gate, loot, quest, seed, database, schema, migrations, and models are unchanged. The existing Armoury unlock still uses `kk1`.

**Drive-first:** The shipped Bloodiron Knight, Grunt, Halberdier, Shieldwall, and Juggernaut variants are registered as CC0-1.0 in the asset register. The base Knight’s exact Gobkit pack is not recorded. This proposal uses the existing model selection; no Blender conversion or new assets.

## Local verification

From `web/`, run `node scripts/armoury-captain-elite.mjs --url <built-preview-url> --out <evidence-directory>` and repeat with `--mobile`. The fixture uses the original Captain spawn, debug placement, frame stepping and damage setup. Parry, held block and dodge use game controls (keyboard on desktop, touch on mobile). The fixture raises guard before moving into cleave contact, since held frames still check for hits. Separate captures show the baseline orange and proposed blue sweep.

This is a local Single Player fixture, not an unaided campaign clear, hosted co-op check, or live deployment.
