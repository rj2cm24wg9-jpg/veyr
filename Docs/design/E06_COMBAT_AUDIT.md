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

In the desktop trial, equipping the Copper Sword via the hotbar produced a 15-point stamina debit on the first light and a miss against a goblin starting 6 m away. The early guard trial mitigated a hit without a parry; the timed-parry trial did not reproduce a goblin impact after isolating the fixture. The full two-view comparison and mobile audit are not verified. The existing debug damage hook is explicitly unblockable, so it cannot stand in for a parryable impact. Finish with a reproducible parryable test fixture before changing reach or timing.
