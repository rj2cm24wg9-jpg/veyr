# ELITE-01 — Redcap mechanics (PROPOSAL)

Branch-only proposal. The second phase is an exception to the one-phase elite default and needs Charlie’s approval before integration. The encounter runs in normal play on this review branch so it can be tested at the existing Giant Forest camp.

| | Encounter |
|---|---|
| Preserved | Redcap `g4`, 90 HP, existing camp, HP-independent defenses, attack damage, loot, quest requirements and respawn behavior. |
| Phase 1 | Above half HP, keep existing priority: the 0.85 s circular overhead if in range, then the existing sweep. |
| Phase 2 — PROPOSAL | At or below 45 HP, after the current move resolves, favor a 1.05 s blue fan sweep at close range. Alternate with the overhead when both attacks are in range; use the overhead if too far for the sweep. The new sweep keeps the existing sweep’s 12 damage and hit geometry. |
| Defence | Existing guard, timed parry and dodge rules. Read the shape as well as the color: circle for the overhead, fan for the proposed sweep. |
| Unique drop — PROPOSAL only | **Redcap Cap**, a cosmetic trophy from the campaign design. No item ID, drop entry, flag, gate, seed, schema or migration. |

The new attack is appended to the existing move table, preserving the old snapshot indices. No other mob’s attack selection changes. Reuses the shipped CC0 Gobkit Redcap variants (Orc Legionary, Iron Guard and Chain Brute; asset register lines 402–404); no model import or conversion.

## Local verification

From `web/`, run `node scripts/redcap-elite.mjs --url http://127.0.0.1:4173/ --out <evidence-directory>` and repeat with `--mobile`. The driver checks the original camp spawn, then isolates a Redcap to avoid its pack interfering with guard timing. Hooks place the fixture and cross half HP; keyboard and touch inputs drive parry, block and dodge.
