# B05 · Wildlife and livestock — WIP audit

[B05 #42](https://app.notion.com/p/43c9e6f3587b81659ee2fb58c31dc3c2) is Queued with no agent or branch in Notion. Its next action is to track one animal through taming, feeding and breeding, then check population limits after reload. E07 #40 remains paused for E06 to land. W09 #41 already has B3's branch-only weather checkpoint, `d7a184f44f675f5129d8f08241bcf1a98b35395c`; no elite fallback is needed.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice exercises the shipped wild spawn roster and its population limits across solo reload, without depending on the unlanded W09 caller. It does not introduce a livestock care loop. Existing wildlife implementation and scripts, B1 farming, B06 companions, and W09 weather are out of scope. No gameplay files, assets, migrations, or seed changes.

## Shipped population after solo reload

Desktop and emulated mobile Chromium both restored the same solo viewing waypoint and the same live spawn keys, with no duplicates or browser errors:

| Region | Deer / cap | Rabbits / cap | Wolves / cap |
| --- | ---: | ---: | ---: |
| Overworld | 5 / 6 | 6 / 8 | 7 / 8 |
| King's Hunting Grounds | 2 / 6 | 4 / 8 | 0 / 0 |

The audit waits for the device snapshot transaction before re-entering the same solo save. It checks that the existing spawn roster is recreated within the regional limits; it does not test a saturated habitat, persistence of each animal's state, a multiplayer herd, or the taming, feeding, and breeding loop. The existing habitat admission tests cover over-cap inputs separately. Shipped wild respawn is not player-directed breeding.

From `web/` with a production preview running, use `node scripts/b05-wildlife-audit.mjs --out <evidence-dir>` and repeat with `--mobile`. Pass `--url` for a non-default preview port. Each run captures one screenshot looking toward an overworld deer after reload.
