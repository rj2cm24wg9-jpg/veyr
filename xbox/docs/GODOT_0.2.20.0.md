# Godot package 0.2.20.0 against 0.2.18.0

**Older than Lane 6's 0.2.24.0. What holds now is in [ACCEPT_GODOT.md](ACCEPT_GODOT.md).** This page is kept for the comparison.

**Godot is the primary game, Xbox first; the browser game is backup.** Checked 26 Dec 2026 on the files CI made. No version of the
Godot game is known to run on a console yet, and nothing here proves that one does.

## Verdict

**Do not install or upload 0.2.20.0 itself, and do not replace 0.2.18.0 with it.** The package is sound, but it was built from the crash-fix
branch, which split off before the multiplayer game was joined. **What it fixes should go to the console, inside a new package from Lane 6.**

| Why not | Evidence |
| --- | --- |
| It is an older game | 30 scripts of 0.2.18.0 are missing: playing together, Hearthfen's people, quests, the camp, models. 1,050 game files instead of 1,223 |
| It has the held recordings | All 61 ElevenLabs files, waiting for Charlie's licence decision. 0.2.18.0 has none |
| It would lose progress | Both write save version 1, so it opens a 0.2.18.0 save, then saves without quests, first-loop marks, kills and owed items |
| Going back is hard | 0.2.18.0 is a lower number. The console is expected to refuse it until the app, and with it the saves, is uninstalled |

**After the merge: safe to supersede 0.2.18.0, if the new package passes the checks below.** A test merge of `3e27787f` into Lane 6's
`76bb0eea` has no conflict. It gives exactly 0.2.18.0's `native-godot/` and exactly 0.2.20.0's `xbox-native/`. Each half has passed CI,
**but not together**. The new package gets the next free run number, so it is 0.2.21.0 or higher, never 0.2.20.0.

## The differences

| | 0.2.18.0 | 0.2.20.0 |
| --- | --- | --- |
| CI run, commit | [51847102125](https://github.com/rj2cm24wg9-jpg/veyr/actions/runs/51847102125), `76bb0eea` (Lane 6) | [51848283493](https://github.com/rj2cm24wg9-jpg/veyr/actions/runs/51848283493), `3e27787f` (crash fix) |
| CI result | **Failed** one check: `loses-the-card`. `refuses-shaders` did not exist yet | All 7 jobs passed |
| `.msix` bytes | 62,404,758 | 51,609,221 |
| `.msix` SHA-256 | `f349e71a5b818e22bc0db06951844d0f57a7c6288cc8f7feb598f7bc951aeb29` | `51bbc496a4e7b8860361aa5141c5b3788ca1067ead19ceef2f1a21f1fbb4be6b` |
| `.msix` MD5 | `9756470599e9adfb47fea0e3f451ba43` | `17f94f290aee6f6c926e75eecfa08126` |
| Manifest | | Only `Version` differs |
| Identity, both | `Veyrmarch.Game`, `CN=Veyrmarch`, x64, Windows 10.0.17763.0 or newer | The same app, so an update and not a second app |
| Capabilities, both | `internetClient`, `internetClientServer`, `privateNetworkClientServer`, `expandedResources` | The same. No microphone |
| Signature | Valid, over these files | Valid, over these files |
| Certificate SHA-1 | `6B53371072A1FDA9FE3283231271C7E5D00A0333`, to 25 Dec 2031 | `B0CE372EADE5D9391B6EFAB3DA76E6CDD849191A`, to 25 Dec 2031 |
| Dependency, both | `Microsoft.VCLibs.x64.14.00.appx` 14.0.33519.0, SHA-256 `9c17b521...e74283` | The same file |
| `veyrmarch_engine.dll`, `Veyrmarch.exe` | | Changed, see below |
| `Veyrmarch.pck` bytes | 52,359,928 | 32,051,796 |

Every build makes its own certificate. Updating from one to the next has not been tried on a console.

**The Drive copy of 0.2.18.0:** size and the SHA-256 in its `SHA256SUMS.txt` agree with CI's file. I did not download the 62 MB again; compare
its MD5 with the one above. The folder is still called "game file still to be added" and still holds the "STILL MISSING" note: both are out
of date, and Lane 6's to change.

### What 0.2.20.0's engine adds

- One thread at a time gives the graphics card work. Two at once made other Godot games stand still on a real Xbox.
- No buffers in memory shared with the card, no SDFGI or VoxelGI, no picture above 1920 x 1080.
- A shader the console refuses is named in the log and left out; the game goes on.
- A card silent for 5 seconds is named in the log.

0.2.18.0 has none of these. It does have the fix for the first crash (no pipeline library), so it may start, and may still stand still.

### Two things in the logs

- **0.2.18.0's failed check** is a crash inside Windows' software renderer (`d3d10warp.dll`) after the test takes the card away. The crash-fix
  lane puts it down to the test's stand-in driver and changed that. The log did name the cause; the report page did not appear.
- **0.2.20.0 logged "has not answered for 5 seconds" twice** on the test machine, then went on. That machine draws in software. On a console
  the same line would matter.

## Before Lane 6's package replaces 0.2.18.0

1. [The gate](ACCEPT_GODOT.md) says `ACCEPTED`. It checks the build, the files, the recordings, a 0.2.18.0 save and two games joining.
2. The Drive folder has the `.msix`, dependency, certificate, and guides with the new number and hashes. Keep 0.2.18.0 for going back.

## Console checklist for Charlie

It goes with the package now: "3 - CHARLIE TEST.txt", written by the release lane for one or two consoles (`Docs/xbox/godot-next/` on
`claude/focused-ptolemy-ohwatr`). Whatever happens, never uninstall to get past an error: that deletes the saves.
