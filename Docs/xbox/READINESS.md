# Two Xboxes: what is ready, what is not, and how we know

Readiness session, 26 December 2026, 10:45 UTC. Godot is the primary game, Xbox first. This page only lists gaps and evidence. The order of joining is in
`Docs/programme/XBOX-INTEGRATION.md`, what is held in `Docs/programme/XBOX-BUNDLE.md`, the acceptance in `xbox/docs/ACCEPT_GODOT.md`, the texts for
Charlie in `Docs/xbox/godot-next/` (each on its own session's branch until joined).

**Tested**: `main` before and after the sound went in (`21fb6a4a8`, `e2c7d6537`; the two-console files are those of 0.2.18.0) and the multiplayer branch (`630f564bd`; `bb63735ae`
changes only a test and a text). Whole games in processes of their own on one Linux machine, with a simulated network. **Not tested by anybody: a real Xbox.**

## What stands between Charlie and the evening

| Gap | Owner | Closed by |
| --- | --- | --- |
| No start on a real console is confirmed for any build with the crash fixed | Charlie | 0.2.18.0 reaches Hearthfen, or `start.log`, `start-1.log`, `crash.txt` |
| 0.2.18.0 is silent and lacks the newer crash protection | Crash session (merges), validation, Drive release | The package from `main` with sound and crash fixes, accepted and uploaded. Sound is in `main` since 10:39; the crash fixes were not yet |
| Both consoles must be on the same home network | Multiplayer | Nothing for tonight: there is no play over the internet |
| No voice or text chat in the package | Diagnostics, multiplayer | A phone call meanwhile |
| The newest multiplayer game (down, not dead; world codes) cannot ship | Characters | Other clothes for the five heroes ("Hold those clothes") |

## What works between two games

`main` and 0.2.18.0, on a good, busy and poor network: join, fight, dig, walk, say goodbye; either side leaves, is cut off, put aside or switched off;
router off for 15 s. Ten minutes of play: 43 checks, 0 failed, no growing memory. 0.2.18.0 and `main` play together both ways. After a break they are
together again by themselves, mostly 1 to 6 s after the network is back; the guest keeps trying for 60 s. A switched-off host is noticed after about 10 to 16 s.

Multiplayer branch: the same, and falling and being helped up, interrupted in every way we could think of.

## Faults found

None is a reason to hold back a package. "Both" means `main` with 0.2.18.0, and the multiplayer branch. `known` failed for each fault marked * on the
unchanged multiplayer branch and passed with the suggested change; the whole test suite, 12 Cookie and camp cases and 14 falling cases pass with all changes in.

| | What the player notices | Where | Owner | Suggestion |
| --- | --- | --- | --- | --- |
| D1* | The host closes the world while the guest's picture hitches (150 ms is enough): the guest reads "The connection was lost" and knocks for a minute. 6 of 6 | Both | Multiplayer | `multiplayer.patch` |
| V3* | A guest who loses the connection just before Cookie falls gets no reward and still has him to beat | Both | Multiplayer | `multiplayer.patch` |
| V4* | In the world of a friend who has beaten Cookie, the card sends the guest to an empty ring | Both | Multiplayer, story | `multiplayer.patch` |
| V5 | The goblin camp stays empty while a friend stands near it. The web game brings them back after 150 s once all are more than 45 m away | Both | Story | `camp.patch` |
| V2* | Somebody with another version knocks: the host is not told why nobody comes | Multiplayer branch | Multiplayer | `multiplayer.patch` |
| V1 | "No world has that code." does not mention that an open world has another version. Wording only | Multiplayer branch | Multiplayer | `multiplayer.patch` |
| P4* | The host puts the console aside and the guest is not told that the connection was lost | Multiplayer branch | Multiplayer | `multiplayer.patch` |
| P1* | A knock cannot be seen on some pages of "Play together" | Multiplayer branch | Menus | `menus.patch` |
| P2* | A pressed twice answers a second friend, or stops one's own knocking | Multiplayer branch | Menus | `menus.patch` |
| P3 | A long notice loses its second line | Multiplayer branch | Menus | `menus.patch` |

Seen, with no change tested in the whole suite:

- A gap of only 3.5 s in the network sometimes breaks the connection, and one side can then stand in a dead world for another 14 to 18 s before the game notices and joins again. Same in `main` before and after the sound: it made 4 of 18 runs of the case `blows` fail. In a copy, `set_timeout(8, 4000, 9000)` in place of 32 brought the notice of a silent host from 7 to 17 s down to about 4 s (good) and 6 s (poor), but it was not run through the suite, and it may break connections sooner. Both, multiplayer.
- A guest who only stands in the village gets Cookie's whole reward when the host fells him alone. The web game pays who struck him, or was in his reach in the last 60 s (`vm_boss_hit`). Multiplayer, combat.
- After a break a rescue can be finished for the host only: "You pull Bea to their feet.", and they still lie there. The second try works. Multiplayer.
- Beside Cookie a two-player rescue worked in about 1 of 3 rounds (2 of 3 with the changes, few rounds): kneeling takes 4 s, longer than his pause between blows. A question of balance. Combat.
- Two quick presses on "Close my world" close it although a friend is in it; A twice on "Play together" in the pause menu opens one's own world. Menus.
- Text at 140 %, or 120 % with 10 % edges, can push a knock out of sight on the first page. Menus.
- One wrong byte inside a save loads without a word, mostly without the dug hill (121 and 127 of 150). Cut-off and empty files do fall back to the older copy. A checksum would catch it. Saves.

## Ways round for the evening

- Cookie: whoever still has him to beat opens the world.
- Goblins: both walk back to the village; then the camp fills again.
- "The connection was lost" after the friend stopped on purpose: give up knocking, nothing is lost.

## See it again

`tools/two-console-rough/run.sh`, with its README. Without the changes, `known` is meant to fail.
