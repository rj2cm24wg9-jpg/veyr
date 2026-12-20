# Boss slot #12 — The Musterer (PROPOSAL)

**PROPOSAL for Charlie:** An undead rollkeeper still calling the company buried in the western Undead Wasteland. Use an off-road clearing near local `(-108, -12)` with a proposed 13 m encounter radius. This is not a canon identity, a new stage of progression, or an approved reward. The existing Finlay route and Grave Confessor gate are unchanged.

All encounter figures below are **PROPOSAL tuning**, not measured difficulty. The shipped comparison points are Finlay (1,500 HP, linked sword attacks and phase-two volley) and Grave King (2,600 HP, earlier tide and court rite). The proposed fight sits between them in health; an equivalent-gear playtest would be needed to place its difficulty.

| PROPOSAL | Behavior |
| --- | --- |
| Phase 1: Staff cut | Gold wide footprint; 0.85 s, 28 raw damage. Face the attack and block or time the existing base 0.22 s parry window; a successful parry lets the standard 1.30 s stagger delay the next move. Sidestep or dodge also works. |
| Phase 1: Staff thrust | Narrow cyan footprint; 1.05 s, 32 raw damage. Direction locks when the tell appears. Block or dodge; it cannot be parried. |
| Phase 2: Answer the roll | The first move boundary at or below 60% HP gives a 1.15 s non-damaging summon tell. One 45 HP skeleton for one or two fighters, two for three or four. Their 0.75 s, 12-damage blockable cuts take a turn in the same schedule, not a second simultaneous tell. |
| Phase 2: Grave lane | A fixed 4.3 m-wide strip through the ring, 1.45 s tell, 34 raw damage. Lanes beside it stay open; move out or dodge. Guard does not stop it. |
| Phase 3: Enrage | At the next move boundary at or below 20%, recovery drops from 0.95 to 0.75 s. Tells and damage do not change. |
| Co-op sizing | 1,850 solo HP; round `1850 × (1 + 0.65 × (fighters − 1))`, clamped to one through four: 1,850 / 3,053 / 4,255 / 5,458. No damage bonus. Preview simulates the chosen headcount locally; there is no hosted runner or replication. |
| Unique drop | **PROPOSAL: Musterer’s Tally**, a first-clear trophy with no gate, combat power, or mandatory recipe. No item ID, grant, XP, crowns, or flag are registered or paid by the preview. |

## Assets

- [Skeleton Mage](https://drive.google.com/file/d/1FL2OupW6sZbDhuklo_7CqS5swAz8z6IS/view): shipped `models/skeleton_mage.glb`, **CC0-1.0**, Kay Lousberg.
- [Skeleton Minion](https://drive.google.com/file/d/14qpQC2vxqO6U9oEqxeAgXcdFUnKAorId/view): shipped `models/skeleton_minion.glb`, **CC0-1.0**, Kay Lousberg.
- Both licences are recorded in `Docs/art/ASSET_REGISTER.csv:28–29`. The preview uses the shipped GLBs and their embedded melee, casting and idle clips. No conversion or new art licensing is needed for this preview.

## Preview and evidence

Use an isolated Single Player browser profile. Start in play with `?bench=1&preview=musterer`, then run `window.__veyr.musterStart(1)` from the console. The preview is outside the boss registry and realm boss/reward system. It uses the real player melee and defense handlers but does not enter the persistent boss-finish path. Leave the arena or restart to try again.

From `web/`, run `node scripts/musterer-preview.mjs --url http://127.0.0.1:4173/ --out /path/outside/repo`; repeat with `--mobile`. The driver uses real desktop keys and touch controls for defenses, and test hooks for positioning, phase HP, and the simulated fighter count. It does not establish an unaided win, a difficulty ranking, a real co-op session, or any live deployment.
