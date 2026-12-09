# E2E-03: the campaign bot against the simulator, 2026-11-29 (partial: Act I only)

Build: `main` at `10afe53` plus the two read-only hooks added with the bot. Single player, headless Chromium on SwiftShader,
`--quality low --w 960 --h 540`. Each row is one run of `web/scripts/e2e/bot.mjs --act I --kill-share <k>` from the title screen,
played through the real controls. The simulator figures are `web/scripts/sim/campaign.mjs` (the filed, corrected model) for the
main-quests-only profile with the same kill share. Regenerate the table with
`node --experimental-strip-types web/scripts/e2e/compare.mjs <report dir or report.json>…`.

| Kill share | Point | Bot XP | Simulator XP | Bot vs simulator | Bot level | Bot's kills | Simulator's kills (Act I zones) |
| --- | --- | ---: | ---: | ---: | --- | --- | --- |
| 0.5 | Cookie fight starts | 199 | 249 | -20% | L2 | wolf 1, soldier 6, mouse 3, horse 1 | wolf 3.5, goblin 1.5, redcap 0.5, deer 2.5, soldier 3, mouse 1.5, horse 1 |
| 0.5 | Act I ends (q_gate turned in) | 1085 | 1099 | -1% | L5 | wolf 4, soldier 6, mouse 3, horse 1 | wolf 3.5, goblin 1.5, redcap 0.5, deer 2.5, soldier 3, mouse 1.5, horse 1 |
| 0.5 | whole run | 2858 s on the clock, 4 deaths, 4 Cookie attempts | | | | | |
| 0.75 | Cookie fight starts | 235 | 316 | -26% | L2 | wolf 4, soldier 6, mouse 3, horse 1 | wolf 5.3, goblin 2.3, redcap 0.8, deer 3.8, soldier 4.5, mouse 2.3, horse 1 |
| 0.75 | Act I ends (q_gate turned in) | 1133 | 1166 | -3% | L5 | wolf 8, soldier 6, mouse 3, horse 1 | wolf 5.3, goblin 2.3, redcap 0.8, deer 3.8, soldier 4.5, mouse 2.3, horse 1 |
| 0.75 | whole run | 4181 s on the clock, 8 deaths, 9 Cookie attempts | | | | | |
| 1 | Cookie fight starts | 235 | 383 | -39% | L2 | wolf 4, soldier 6, mouse 3, horse 1 | wolf 7, goblin 3, redcap 1, deer 5, soldier 6, mouse 3, horse 1 |
| 1 | Act I ends (q_gate turned in) | 1133 | 1233 | -8% | L5 | wolf 8, soldier 6, mouse 3, horse 1 | wolf 7, goblin 3, redcap 1, deer 5, soldier 6, mouse 3, horse 1 |
| 1 | whole run | 3423 s on the clock, 5 deaths, 5 Cookie attempts | | | | | |

Evidence: `e2e-2026-11-29/kill-share-1.0/` holds that run's full report (JSON, markdown, a screenshot per checkpoint);
`kill-share-0.5.json` and `kill-share-0.75.json` are the other two runs' reports without their screenshots.

## What agrees and what does not

- **Act I end: within 10% at all three shares** (-1%, -3%, -8%). Quest and boss XP dominate here (q_bell, Cookie, q_cookie and q_gate pay
  the same at every share), so this point says little about the foe model.
- **Cookie fight start: outside 10% at all three shares** (-20%, -26%, -39%). The acceptance criterion is not met at this point. The causes
  are in the kill columns:
  - The simulator has the profile kill a share of **every** foe in the Act I zones before Cookie, including 3 goblins, 1 redcap and 5 deer
    that are not on the road from Hearthfen to the castle. The bot only goes after foes within 18 m of its route and never hunts deer
    (they do not fight).
  - The simulator kills each foe once. The bot kills more wolves on the walk back from the castle to the Green Gate, after Cookie
    (respawns), which is why the Act I end figures are closer than the Cookie ones.
  - Inside the castle the kill share has no effect: every soldier and mouse on the path attacks, so the bot fights all 6 soldiers and 3 mice
    at every share. The simulator has 3 and 1.5 at 0.5.
  - At 0.75 the bot's choice (a hash of each foe's key against the share) picked the same road wolves as at 1.0, so those two runs have
    the same XP. With so few foes on the Act I road the share is coarse.
- Whether the simulator or the route is "right" is a modelling decision: either the simulator should count only foes near the main path
  for the main-quests-only profiles, or the bot's routes should sweep the zone. Neither is changed here.

## Level warnings (the card's "refused")

CP-08 is merged: main quests no longer refuse for level, they warn ("The road ahead is dangerous. You are level N; level M is advised.").
So the card's "at 50% it is refused q_keep and q_wasteland" can now only be observed as that warning. **No run reached q_keep or
q_wasteland, so neither warning was observed.** No Act I quest advises a level above 1.

## Cost of a run

| Kill share | Clock | Deaths | Cookie attempts |
| --- | ---: | ---: | ---: |
| 0.5 | 48 min | 4 | 4 |
| 0.75 | 70 min | 8 | 9 |
| 1.0 | 57 min | 5 | 5 |

Game time runs at roughly a fifth of the clock under SwiftShader (4-5 frames a second). Every run lost once in the rocking horse's room
and then several times to Cookie, fought at level 2 with the Stone Knife. Two earlier runs, with an older boss routine, used all nine
tries on Cookie and stopped there.

## Missing (why this is partial)

- Everything after Act I: routes for q_oath, q_collar, q_causeway, q_keep and q_wasteland are not written, so there are no measurements
  at the Boe, Finlay or Grave King fights or at the q_collar, q_causeway, q_keep and q_wasteland gates.
- The q_keep and q_wasteland warnings at 50%.
- Grind time to reach an advised level (nothing in Act I asks for one).
- One run per share. Deaths and time are a sample of one.
