# ELITE-05 — East Throne Guard mechanics (PROPOSAL)

Branch-only **PROPOSAL**, pending Charlie’s approval. The second phase is an exception to the design bible’s one-phase elite default.

| Scope | Encounter |
| --- | --- |
| **PROPOSAL — candidate ranking** | The remaining named mini-boss pool was exhausted. The campaign classifies Keep Knights as heavy elites. Exclude the Armoury Captain `kk1` and `kk2` in the Armoury itself. Rank the two fixed Throne Room spawns by position toward Finlay: west guard `kk3` at local `(-6, 92)` first (A1), east guard `kk4` at local `(6, 96)` second (A2), and no third. These are positions in a shared room, not successive gates. “East Throne Guard” is a proposal label, not a shipped name. |
| **PROPOSAL — preserve baseline** | `kk4` keeps **260 HP** and active-window hyper-armour. The original orange cleave retains its line, **0.90 s** windup, **32 damage** and **1.20 s** recovery. The fan sweep retains its **0.75 s** windup, **26 damage** and **1.00 s** recovery. |
| **PROPOSAL — second-phase exception** | At or below **50% HP (130 HP)**, only `kk4` uses an amber line and a **1.20 s** windup when the existing selector chooses cleave. Its hit shape, reach, damage, active window, recovery and cooldown are unchanged. The sweep is unchanged. |
| **PROPOSAL — trophy only** | **Throne Watch Clasp**, a cosmetic trophy concept requiring separate Charlie approval. No item ID, reward entry, or payout. |

**PROPOSAL — scope and branch overlap:** Append the variant after the original attacks to preserve their snapshot indices. Apply it after base attack selection and only to the east guard’s selected cleave; do not replace an attack in progress. A read-only merge preview with the Armoury Captain branch (`devin/devin-a2-keep-knight`) showed conflicts in `mobs.ts`, including the shared attack table and selector. If both proposals are integrated, preserve both original entries, exclude both variants from base selection, and apply both spawn-keyed replacements: `kk1` sweep and `kk4` cleave. Preserve the variant indices if either proposal is already shipped. No changes to the Armoury unlock, spawns, gates, quests, loot, seed, database, schema, migrations, models, or the other knights.

**PROPOSAL — reuse the shipped assets:** The five Bloodiron Knight variants (base, Grunt, Halberdier, Shieldwall, Juggernaut) are registered as CC0-1.0. Drive has corresponding source candidates, but they were not byte-matched to the shipped files, and the exact Gobkit pack for the base Knight is not recorded. No new assets or Blender conversion.

## PROPOSAL — local verification

From `web/`, run `node scripts/throne-guard-elite.mjs --url <built-preview-url> --out <evidence-directory>` and repeat with `--mobile`. The fixture uses the original east Throne Room spawn with debug placement, isolation, damage setup, and frame stepping. It uses actual keyboard or touch input to parry the original cleave, block the unchanged sweep, and dodge the proposed cleave. Guard is raised before moving into cleave contact.

Both desktop and mobile runs registered parry, held block, and dodge. Inspection of the four captures showed the original orange and proposed amber lines fully in frame and clear of scenery and HUD overlays. This is a local Single Player fixture, not an unaided campaign clear, hosted co-op check, or live deployment.
