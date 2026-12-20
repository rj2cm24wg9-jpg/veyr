# E06 · Combat and weapon families — WIP audit

[E06 #39](https://app.notion.com/p/43c9e6f3587b812ea0f2cf97e2ace6c7) is Queued with no tracker branch. The tracker asks to test existing moves first, measuring reach, stamina and parry timing in both views with one and two weapons. The E08 pilot is still Claimed on `codex/e08-tier-pilot-prep`; this audit observes shipped combat and does not start the dependent weapon-family expansion.

P01 and W07/W08 have B3 checkpoints; W14/W06 have B1 prep. P05, E05, E08 and S02 have Astra branches. P07/P06 depend on the HUD/crafting and opening-hour work; S03 still depends on S02 and the E08 pilot. E07 #40 depends on E06. No mini-boss fallback is needed.

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Scope: a reproducible desktop and touch audit using existing controls, gear and solo debug fixtures. No combat retune, new weapon, seed, migration, progression change or asset.
