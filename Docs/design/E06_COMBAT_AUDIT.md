# E06 · Combat and weapon families — WIP audit

[E06 #39](https://app.notion.com/p/43c9e6f3587b812ea0f2cf97e2ace6c7) is Queued with no tracker branch. The tracker asks to test existing moves first, measuring reach, stamina and parry timing in both views with one and two weapons. The E08 pilot is still Claimed on `codex/e08-tier-pilot-prep`; this audit observes shipped combat and does not start the dependent weapon-family expansion.

P01 and W07/W08 have B3 checkpoints; W14/W06 have B1 prep. P05, E05, E08 and S02 have Astra branches. P07/P06 depend on the HUD/crafting and opening-hour work; S03 still depends on S02 and the E08 pilot. E07 #40 depends on E06. No mini-boss fallback is needed.

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Scope: a reproducible desktop and touch audit using existing controls, gear and solo debug fixtures. No combat retune, new weapon, seed, migration, progression change or asset.

## Shipped rules and verification boundary

| First light | Listed range | Moveset reach bonus | Hit radius before the foe's radius | Stamina |
| --- | ---: | ---: | ---: | ---: |
| Copper Sword | 1.9 m | 0.7 m | 2.6 m | 15 |
| Iron Spear | 2.7 m | 1.0 m | 3.7 m | 15 |

`Game.ts` uses the same melee hit and stamina rules in both camera modes; the first-person camera adds its own parry feedback. A parry requires a facing guard, a parryable blow with a source, and a guard age below 220 ms plus the Still Hand bonus. The inventory holds both weapons, but `rules.ts` equips only one main weapon at a time; CB-16 quick-swap is not on by default. Two carried weapons should not be reported as dual wielding.

## Browser measurements

`web/scripts/e06-combat-audit.mjs` runs a fresh solo character in the Lanternvein mine. It clears the resident enemies and spawns a fresh goblin per trial. Starting 4 m away for guard trials lets the goblin turn and approach before winding up. The script watches the real `tell` state in fixed simulation steps and raises guard either as that state starts or 21 steps later, while it is still winding up. No synthetic damage is injected for either guard trial.

Desktop and touch Chromium each ran the four combinations of first-/third-person and one/two carried weapons:

| Loadout | First-light stamina spent | Miss starting at | Hit starting at |
| --- | ---: | ---: | ---: |
| Copper Sword only | 15 | 6.0 m | 2.3 m |
| Iron Spear equipped, Copper Sword carried | 15 | 6.0 m | 3.1 m |

In all eight cases, early guard was held for 433 ms of simulation time at contact and lost 5 HP without a parry. Late guard was held for 83 ms, incremented the parry tally, and lost no HP. The reach trials are starting-distance samples against a moving goblin, not maximum-reach measurements. Guard timing uses the existing debug input in both layouts; the mobile attack and camera switch use touch controls. These are not real-device timing measurements.

From `web/`, serve a production build with Vite preview and run `node scripts/e06-combat-audit.mjs --out <evidence-dir>`, then repeat with `--mobile`. Use `--url` for a non-default preview port. Both runs assert no console errors and capture one screenshot per loadout and camera mode.
