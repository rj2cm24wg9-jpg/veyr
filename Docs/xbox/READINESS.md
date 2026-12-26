# Two Xboxes: what is ready, what is not, and how we know

Readiness session, 26 December 2026, 15:55 UTC. Godot is the primary game, Xbox first. This page only lists gaps and evidence. The order of joining is in
`Docs/programme/XBOX-INTEGRATION.md`, what is held in `Docs/programme/XBOX-BUNDLE.md`, the acceptance in `xbox/docs/ACCEPT_GODOT.md`, the texts for
Charlie in `Docs/xbox/godot-next/` (each on its own session's branch until joined).

## Install candidate

**None for an Xbox One. Do not install 0.2.51.0 or 0.2.61.0 there.** Seen on Charlie's Xbox One (system 10.0.26100.9691) at 15:34 on 26 December: 0.2.61.0 stops
with "Direct3D 12 could not start", because that console has shader model 5.1 and the engine asked for 6. 0.2.51.0 has the same engine source, so it must
be expected to stop there too. Every start on a computer had shader model 6, the pretend console 6.4: the tests below could not see this. The cure is
`f8daef73a` on `claude/sleepy-gates-05ck02` (Godot's Compatibility renderer below 6.2, and a test start as such a console), `xbox-native` run 51970726475.
It counts when that package is accepted and seen running on that console. What follows is the state before this.

| | |
| --- | --- |
| Package | **`Veyrmarch_0.2.51.0_x64.msix`**, 63,385,082 bytes, `main` at `1a765b4f7`, `xbox-native` run 51939016906 |
| SHA-256 | `0eaf9d694b32faf66212367a9d112275c193cc5fdce51f1efbace0da1c255545` (computed here again from the CI file: the same) |
| In Drive | Folder "Veyrmarch Godot 0.2.51.0 - READY TO INSTALL - 26 Dec": the `.msix` is there, with the right size (seen 12:17 UTC; its hash there was not computed) |
| Accepted | By the validation session. `xbox-two-consoles` run 51939858527 passed whole: may it ship, two packages playing together on Windows, update over 0.2.18.0, way back |
| In it | Sound, crash fixes, controller fix. Not in it: the save fix, the co-op digging fix, caves, chat, "down, not dead" |
| Next: package 2 | **`Veyrmarch_0.2.61.0_x64.msix`**, 145,447,909 bytes, `main` at `6a901f0ed`, run 51943408572. SHA-256 `0c92cbb7a50888919f9b2fc4f9d0f8f55ce5fbf280ea8c34f18540bf9e6cbdb9`, MD5 `6e81a45ce3b73c644194cebd1932a027`. Accepted by the validation session; `xbox-two-consoles` run 51949967446 passed whole. Its Drive folder is still named "NOT COMPLETE YET": the two `.msix` (this one, and 0.2.61.1 for going back) are missing. 0.2.68.0 is the same commit built again and goes to nobody |

**No build has been seen running on a real Xbox.** **Both consoles take the same package.** Package 2 speaks a newer language
between consoles than 0.2.51.0, so the two do not play together.

## What stands between Charlie and the evening

| Gap | Owner | Closed by |
| --- | --- | --- |
| 0.2.61.0 does not start on an Xbox One: shader model 5.1 | Crash session | The package with `f8daef73a`, accepted, then seen in Hearthfen on that console |
| Made for one home network | Diagnostics, multiplayer | From two homes only by address, with UDP port 28765 opened by hand on the host's router. Not proven on an Xbox, and not tested here (branch `claude/sharp-fermat-gjchrd`, `76ae2bbb7`) |
| No voice or text chat in the package | Diagnostics, multiplayer | A phone call meanwhile |
| Older packages lie loose in "Ready to Install"; 0.2.7.0 and 0.2.8.0 crash at the start | Charlie | Do not install them. Nobody else can move them |

## Tested

Whole games in processes of their own on one Linux machine, with a simulated network (`tools/two-console-rough`):

| Game | Two consoles | Whole suite |
| --- | --- | --- |
| `1a765b4f7`, package 0.2.51.0 | 21 network cases: 18 pass, 3 fail one check only for "down, not dead", which `main` does not have. 8 Cookie and camp cases: 5 pass, 3 fail for V3 below | GitHub `godot` #77 green |
| `7f5fd35f9`, with the save fix | The same 21: the same, and one goodbye of eight lost on the poor network (D1) | GitHub `godot` #83 green |
| `aee494a9d`, with the co-op digging fix too | The same 21 and 8: as `1a765b4f7` | 10,176 checks, 0 failed here; GitHub `godot` #96 green |
| `a6a594aad`, with the caves too | The same 21 and 8: as `7f5fd35f9`, with 2 of 8 goodbyes lost on the poor network (D1) | GitHub `godot` #107 green |
| `6a901f0ed`, package 2 (run on `ac2f9ae34`: only two test files differ) | 13 network cases (dropout, host close and rejoin left to the diagnostics session) and 8 Cookie and camp cases: all pass; V3 is cured | GitHub `godot` #118 green |

The merges since 0.2.18.0 brought no new two-console fault that we could find.

The save fix, on `aee494a9d`: 2 visits and 3 crashes while playing (17 checks each), a 0.2.18.0 journey opened (5), and damaged files: whatever is cut
off, empty or overwritten falls back to the older copy and says so.

Earlier the same day, on `21fb6a4a8`: ten minutes of play, 43 checks, 0 failed, no growing memory. After a break they are together again by themselves, mostly
1 to 6 s after the network is back; the guest keeps trying for 60 s. A switched-off host is noticed after about 10 to 16 s. The multiplayer branch
(`630f564bd`): the same, and falling and being helped up, interrupted in every way we could think of.

## Faults found

None is a reason to hold back a package. "Both" means `main` up to `a6a594aad` with 0.2.18.0, and the multiplayer branch. `multiplayer.patch` and `menus.patch` fit the multiplayer branch, not `main`; `camp.patch` fits both. `known` failed for each fault marked * on the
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
