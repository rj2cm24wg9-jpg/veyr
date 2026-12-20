# E07 · Magic and skill trees — WIP audit

[E07 #40](https://app.notion.com/p/43c9e6f3587b811fa75cf70426e6b03a) is Queued with no agent or branch in Notion. Its next action is to learn, cast, interrupt and respec, verifying mana, materials, cooldowns, level cap and saved points; it depends on E06. E06's branch-only audit at `30df2c915611db9d0fa4e99979fb3d0ef2f76132` measured simulated combat timing, not physical-device latency.

The earlier candidate rows are covered or blocked: P01, W07, W08 and E06 have B3 checkpoints; P05, E05, E08 and S02 have Astra branches; W14 and W06 have B1 prep; P07 and P06 overlap HUD/crafting and the opening hour; S03 is waiting on S02/E08. No elite fallback is needed.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice audits shipped Ember without requiring E06 gameplay changes. It does not add elements, trees, resets, persistence, assets, or a new level cap. Full E07 implementation remains separate.
