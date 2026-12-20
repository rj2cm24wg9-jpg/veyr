# Mire Witch elite — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55` (fetched `origin/main`).
Branch: `devin/devin-a3-mire-witch`.

The read-only [S05 tracker](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264)
calls for optional fights with meaningful rewards. Tracker searches and the
origin branch audit did not identify a Mire Witch claim. A2's Redcap and
A1's Grave King and slot #13 are separate.

## Fight

The existing Mire Witch spawns at `mw1`, `mw2`, and `mw3`; 140 HP, melee
claw, XP, placement, respawn, and encounter authority are unchanged.

| Health | Ranged attack | Tell and strike |
| --- | --- | --- |
| Above 50% | Hex | Purple 2.2 m circle, 1.10 s warning, 22 damage. |
| At or below 50% | Mire Pool | Teal 2.9 m circle, 1.45 s warning, one 26-damage pulse per target (not a stacking DoT), 1.15 s recovery. |

Both spells lock the target point after the first 30% of the tell. The hit
radius matches the drawn circle. Leaving the circle avoids the pulse; the
existing dodge i-frames, facing-aware guard and narrow parry window apply.
The centre, timing and attack index travel through existing enemy snapshots.
No network schema or new arena state is introduced.

## Reward and scope

Widowsveil stays the Witch's signature **enemy** drop: she is its only
source in the mob loot table, not its only source in the game. The existing
authoritative table pays 30 Crowns, a 60% chance for one Widowsveil, and a
20% chance for one Ember Shard. A truly exclusive item, **Mire Witch's
Charm**, is a proposal only: the registered spawn's solo/hosted reward
paths read the server loot table and would require a new item and loot row.
Neither client-only bonus grants nor seed edits were used.

No PR, DB, migration, seed, gating, asset, or other elite changes.
The only shared gameplay file is `mobs.ts`; A2's Redcap branch changes the
same eligibility block, so a joint integration needs to retain both
kind-specific selections. The new rules and tests are Witch-only.

## Checks

- TypeScript: exit 0. Focused rules/AI/elite tests: 26 passed, 0 failed.
- Full `npm test`: 1,927 passed, 0 failed, 0 skipped. Build: 19.14 s.
- `npm run seed`: no tracked server diff.

Run production preview on loopback, then from `web/` run
`node scripts/mire-witch-mechanics.mjs --url http://127.0.0.1:4293/ --out <evidence-dir>`.
Add `--mobile` for 844×390 emulated touch (default desktop: 1280×720);
add `--baseline` with the main preview URL. Use `--dpr 0.65` on software
renderers if needed; this keeps the viewport and screenshot dimensions.
The probe uses a fresh solo world, the real `mw1` spawn, and existing
debug hooks for placement and damage. Reward is checked in the actual solo
inventory after the normal kill RPC. It does not play through the campaign.

Main retained the purple hex below half HP, and awarded 30 Crowns and
one Widowsveil in both runs. Both branch runs avoided the locked opening
hex, parried the second-phase pool, and received 30 Crowns. Neither branch
run rolled Widowsveil; the unchanged 60% drop did appear on both baseline
runs. The final screenshots show the purple hex, the teal half-HP pool,
and the Crown payout. An earlier branch run held guard too early and took
16 damage (the existing bare block reduced the 26-damage pulse).

The scripted movement check uses teleport after aim lock; it does not
measure manual dodge timing. Physical mobile, the campaign route,
hosted co-op and runner handoff were not exercised. Evidence is under
`/home/ubuntu/veyr-a3-mire-witch-evidence/`. Drive upload could not start:
`Error listing tools on server 'google-drive'. Please try again.`
