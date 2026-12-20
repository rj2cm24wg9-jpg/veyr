# E07 · Magic and skill trees — WIP audit

[E07 #40](https://app.notion.com/p/43c9e6f3587b811fa75cf70426e6b03a) is Queued with no agent or branch in Notion. Its next action is to learn, cast, interrupt and respec, verifying mana, materials, cooldowns, level cap and saved points; it depends on E06. E06's branch-only audit at `30df2c915611db9d0fa4e99979fb3d0ef2f76132` measured simulated combat timing, not physical-device latency.

The earlier candidate rows are covered or blocked: P01, W07, W08 and E06 have B3 checkpoints; P05, E05, E08 and S02 have Astra branches; W14 and W06 have B1 prep; P07 and P06 overlap HUD/crafting and the opening hour; S03 is waiting on S02/E08. No elite fallback is needed.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice audits shipped Ember without requiring E06 gameplay changes. It does not add elements, trees, resets, persistence, assets, or a new level cap. Full E07 implementation remains separate.

## Measured on the shipped build

| Trial | Desktop (Q) and emulated mobile (Ember button) |
| --- | --- |
| Learn | Fresh characters cannot cast. Tanic's introduction alone does not teach Ember. With a Stone Knife in the bag, finishing the follow-up dialogue unlocks Ember and starts the meter at 30. |
| Cast without a staff | The rounded HUD reads 22 shortly after the cast starts. The shipped rule debits 8 at cast start; the meter replenishes during play, so it may read higher by the screenshot frame. |
| Nonfatal windup hit | An injected 1-HP test blow landed before the release marker. The character stayed in the cast action; that hit did not interrupt it. This is not a test of every interrupt source. |
| Cooldown | Recast was refused at step 32 (~0.53 s), after the animation ended, and accepted at step 38 (~0.63 s). The shipped no-staff cooldown is 0.60 s. These are fixed simulation steps, not device latency. |

The Stone Knife is supplied by the harness, not crafted during the trial. Ember uses breath, not a material debit in `castEmber`. The existing XP cap is 100; the existing Talents award up to 24 points (levels 2–25). Those are source observations, not browser measurements. Crowns respec, saved-point reload, higher-level casts, and physical-device testing were not exercised. Do not take these results as approval to add a second progression system.

From `web/` with a production preview running, use `node scripts/e07-ember-audit.mjs --out <evidence-dir>`, then repeat with `--mobile`. Use `--url` if the preview is not on port 4173. The script asserts no browser console or page errors and saves a screenshot per layout.
