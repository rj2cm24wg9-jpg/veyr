# Ironclad Warlord — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.
The Muse tracker had no unowned implementation ticket with verified dependencies. The Warlord fallback is the existing `wl1` Giant Forest encounter, not Redcap's `g4` from the MESHY-19 art study.

## Scope

Keep the 300 HP, shipped model, spawn and authoritative loot. Above 150 HP the Warlord uses his original chop and slam. At 150 HP or below, the next attack selection replaces slam with **Iron Sweep**; chop stays available and a tell already started is not interrupted. The Warlord winds up for 1.4 seconds inside a gold ring centred on his feet, then sweeps without lunging. The 3.7 m ring is also the hit boundary: stepping outside avoids it, while a dodge, facing block or late parry uses the existing combat rules. The sweep has a 1.5-second recovery.

No changes to quests, gates, seed or database. The new attack is appended after the existing chop and slam slots, preserving their snapshot indexes. Mixed client revisions will not both recognize the new attack index; hosted co-op was not exercised here.

## Branch integration

Redcap and Mire Witch both change `web/src/game/play/mobs.ts`. When merging, keep Warlord's phase-specific attack list as the input to range eligibility and approach distance. Retain Mire Witch's eligibility predicate, Redcap's Redcap-only attack picker and indicator changes, and Warlord's exact-circle check scoped to Iron Sweep.

## Exclusive drop — proposal only

**Ironclad Axe Token**: a cosmetic trophy from the Warlord's axe haft, with no combat stats proposed. Not an item, drop or unlock in this branch. Registering it would require approval for the item and authoritative loot row and a decision on repeat drops.

The existing reward stays 60 Crowns and two iron, plus one steel at **50%** and one draught at **50%** (`web/server/seed.sql`); the loot RPC rolls each row independently.

## Reproduce

Build and serve the main and branch production previews on loopback. From the branch's `web/`, run `node scripts/ironclad-warlord-mechanics.mjs --url http://127.0.0.1:PORT/ --out EVIDENCE_DIR` against each preview. Pass `--baseline` for main and repeat each run with `--mobile`. Software rendering can use `--dpr 0.55` or `0.65`; captures retain the 1280×720 desktop or 844×390 touch viewport.

The probe uses a fresh solo world and the real `wl1` spawn. It uses debug placement and damage to isolate the Warlord from the camp and reach the phase threshold, then uses desktop or touch controls to defend. The payout assertion uses the existing in-browser solo loot RPC. This does not verify an unassisted campaign route, physical mobile, hosted co-op or hosted payout.

## Verification

TypeScript exited 0; the focused Warlord tests passed 10/10 and the full suite passed 1,927/1,927. Production build completed. Seed regeneration left no tracked server diff.

| Production preview | Desktop 1280×720 | Emulated touch 844×390 |
| --- | --- | --- |
| Main | PASS; steel +1, draught +1 | PASS; steel +1, draught +0 |
| Branch | PASS; steel +1, draught +0 | PASS; steel +1, draught +1 |

Every kill paid 60 Crowns and two iron. On the branch both viewports showed the longer sweep tell; just outside the visible edge took no damage, early guard took 18 damage, and timed parry and dodge took none. Desktop retries completed after an initial baseline screenshot timeout and a branch run that hit the 420-second process limit. Captures are under `/home/ubuntu/veyr-a3-warlord-evidence/`; compare the `*-half-hp-warning.png` images between builds and see `branch-*-parry.png`, `branch-*-dodge.png` and `*-existing-reward.png`.
