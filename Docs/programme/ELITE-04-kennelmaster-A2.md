# ELITE-04 — Kennelmaster mechanics (PROPOSAL)

Branch-only **PROPOSAL**, pending Charlie’s approval. The second phase is an exception to the design bible’s one-phase elite default.

| Scope | Encounter |
| --- | --- |
| **PROPOSAL — preserve baseline** | The Royal Kennels Kennelmaster, spawn `knm` at local `(0, 88)`, keeps **420 HP** and attack hyper-armour. The whip fan keeps its **0.75 s** tell, **18 damage**, and **0.90 s** recovery. The original orange ground slam keeps its **1.00 s** tell, **22 damage**, and **1.30 s** recovery. |
| **PROPOSAL — second-phase exception** | At or below **50% HP (210 HP)**, only `knm` uses a violet circle and **1.35 s** windup when the existing selector chooses slam. The whip and the slam's damage, hit shape, reach, active window, recovery, and cooldown are unchanged. |
| **PROPOSAL — trophy only** | **Kennelmaster’s Brass Whistle**, a cosmetic trophy concept requiring separate Charlie approval. No item ID, reward entry, or payout. |

**PROPOSAL — scope:** The slam variant is appended after the original attacks to preserve their snapshot indices. The selector still chooses between the original whip and slam; no in-progress attack is replaced. No changes to spawn, kennel gate, quests, loot, seed, database, schema, migrations, model, or other encounters. The existing kennel gate still uses `knm`.

**PROPOSAL — reuse the shipped asset:** `shared_mob_werewolfcaptain_a.glb` is registered as CC0-1.0 in the asset register. The exact Gobkit pack is not recorded, and the Drive candidate `werewolfcaptain.glb` was not independently matched to the shipped asset. No new asset or Blender conversion.

## PROPOSAL — local verification

From `web/`, run `node scripts/kennelmaster-elite.mjs --url <built-preview-url> --out <evidence-directory>` and repeat with `--mobile`. The fixture uses the original Kennelmaster spawn, debug placement, frame stepping, and damage setup. It checks parry on the whip, held block on the original slam, and dodge on the proposed slam using actual keyboard or touch controls. Guard is raised before entering whip range. The two screenshots show the baseline orange circle and proposed violet circle.

Both desktop and mobile runs registered parry, held block, and dodge. The inspected captures show each slam circle fully in frame, clear of yard obstacles and the HUD. This is a local Single Player fixture, not an unaided campaign clear, hosted co-op check, or live deployment.
