# May the next Godot package replace 0.2.18.0?

Godot is the primary game and the Xbox comes first; the browser game is only the backup. Lane 6 (`claude/sharp-archimedes-g0u5b1`) is the only
one that builds and uploads the package. This gate only reads. **On 26 Dec 2026 there is no such package yet:** the newest run is number 20, and
Lane 6's branch does not have the crash fixes (`3e27787f`).

## Run it

It needs Node 22 or later, `gh` signed in, and Godot 4.8. From the top of the repository, get Godot (Linux; free):

```bash
curl -sSfLO https://github.com/godotengine/godot/releases/download/4.8-stable/Godot_v4.8-stable_linux.x86_64.zip && unzip -q Godot_v4.8-stable_linux.x86_64.zip
```

Then, with the number from the end of the CI run's link in place of `RUN_ID`:

```bash
node xbox/validate/accept-native.mjs ./next-package --run RUN_ID --godot ./Godot_v4.8-stable_linux.x86_64 --record next-package.json
```

It downloads that run's package into `next-package`, which must be a new folder, and takes under a minute.

| Last line | Exit | Means |
| --- | --- | --- |
| `ACCEPTED` | 0 | Every line passed. Lane 6 may upload it, and Charlie may test it on a console |
| `REFUSED` | 1 | At least one `FAIL`, or the checks could not be finished. Do not upload or install it; send Lane 6 the output |
| `NOT DECIDED` | 2 | Nothing failed, but `--run` or `--godot` was left out. That is not a pass |

A `note` is something to read; it does not refuse the package.

## What must be true

| | Passes when |
| --- | --- |
| Identity | `Veyrmarch.Game`, `CN=Veyrmarch`, x64 (app and engine too), EntryPoint `Veyrmarch.App`, the same four capabilities, Windows 10.0.17763 or later |
| Version | Higher than 0.2.18.0, the number of its own CI run, and not 0.2.20.0 or its game file under another number |
| Whole and signed | Block map and signature fit the files, by the certificate beside it, in date; one VCLibs dependency, whole and new enough |
| Crash fixes | The engine is not 0.2.18.0's and has the messages the fixes brought |
| Lane 6's game | All 675 listed files of 0.2.18.0 are there and not empty: multiplayer, quests and people, and the rest |
| Held recordings | None of the 61 ElevenLabs recordings, by path or by content |
| Its build | Lane 6's branch, with both `76bb0eea` and `3e27787f` in it, and all seven CI jobs passed |
| Saves | The packaged game opens a journey saved by 0.2.18.0 and keeps bag, quests, marks, kills, owed things, digging, settings and name. It keeps the old save as `.bak`, leaves a newer game's save alone, and recovers from a damaged one |
| Multiplayer | Two copies of the packaged game join and see each other, on one computer |

**Size and hashes** (SHA-256 and MD5) are printed first and kept in the `--record` file.

**It cannot tell** whether the game draws, runs smoothly or survives on a console, whether two consoles find each other, or who signed VCLibs. The
game file runs here in the ordinary Godot, not in the Xbox engine. The [console checklist](GODOT_0.2.20.0.md#console-checklist-for-charlie) is for that.

## After the upload

`ACCEPTED` says nothing about Drive. Download the `.msix`, `.cer` and `.appx` from Drive into an empty folder and compare these with the record:

```bash
sha256sum *.msix *.cer *.appx
```

## When it refuses something meant

What it measures against is `xbox/validate/native-baseline.json`. Change it only in a commit that says why:

- A file renamed or dropped on purpose: `"gone": {"scripts/old.gdc": "why"}`.
- A recording Charlie has cleared: `"released": {"audio/music/x.ogg": "Charlie, date"}`. **Only Charlie decides that.**
- A crash fix whose message was reworded: `crashFixes`.

## Tried on 26 Dec 2026

| Package | Answer |
| --- | --- |
| 0.2.18.0, run 51847102125 | `REFUSED`, 4 failed: not newer, the old engine, no crash fixes merged, two CI jobs not passed. Saves and multiplayer pass |
| 0.2.20.0, run 51848283493 | `REFUSED`: rejected package, 61 of 61 recordings, no multiplayer or quests, not Lane 6's. Opening a 0.2.18.0 save in it and saving **loses quests, marks, kills and owed things** (they stay in `slot_1.json.bak` until the next save) |
| A stand-in: 0.2.18.0's game with 0.2.20.0's engine, signed with a throwaway key, never shared | Nothing failed. `NOT DECIDED`, as it has no CI run |

`native-saves/0.2.18.0` was written by the packaged 0.2.18.0 game itself. The tests spoil each of these things once:

```bash
node --test xbox/validate/accept-native.test.mjs xbox/validate/validate-native.test.mjs
```
