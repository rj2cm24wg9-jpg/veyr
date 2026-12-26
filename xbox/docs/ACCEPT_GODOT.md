# May the next Godot package replace 0.2.18.0?

Godot is the primary game and the Xbox comes first; the browser game is only the backup. This gate only reads. It does not say which build goes to
the console: packages come from `main`, where the lanes meet, or from the branch that integration prep names. Lane 6 no longer packages.

**On 26 Dec 2026 two packages pass, both from `main`.** They may go to Charlie's console test; neither has run on a console yet.

| Package | CI run | SHA-256 of the `.msix` |
| --- | --- | --- |
| **0.2.51.0**, the newer: also the controller fix `2412851df` | 51939016906 | `0eaf9d694b32faf66212367a9d112275c193cc5fdce51f1efbace0da1c255545` |
| 0.2.49.0 | 51937857239 | `57dd623b28a75f9d3dec8b3071753b98b8885f9e216c13cd925f88c133be10c6` |

They have the map, the sound and the crash fixes. They do not have Lane 6's newest game (raising a downed friend, seeing what friends are at), the
heroes' new clothes, or the two save fixes of `37a7de39a`. Every other package tried so far is refused: the table below says why.

## Run it

It needs Node 22.15 or later, `gh` signed in, and Godot 4.8. From the top of the repository, get Godot (Linux; free):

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
| `ACCEPTED` | 0 | Every line passed. The release lane may upload it, and Charlie may test it on a console |
| `REFUSED` | 1 | At least one `FAIL`, or the checks could not be finished. Do not upload or install it; send the output to the lane that built it |
| `NOT DECIDED` | 2 | Nothing failed, but `--run` or `--godot` was left out. That is not a pass |

A `note` is something to read; it does not refuse the package.

## What must be true

| | Passes when |
| --- | --- |
| Identity | `Veyrmarch.Game`, `CN=Veyrmarch`, x64 (app and engine too), EntryPoint `Veyrmarch.App`, the same four capabilities, Windows 10.0.17763 or later |
| Version | Higher than 0.2.18.0, the number of its own CI run, and not a rejected package (0.2.20.0, 0.2.26.0, 0.2.27.0) or its game file under another number |
| Whole and signed | No file is listed twice; block map and signature fit the files, by the certificate beside it, in date; one VCLibs dependency, whole and new enough |
| Crash fixes | The engine is not 0.2.18.0's and has the messages the fixes brought |
| The whole game | Every listed file of 0.2.18.0 is there and not empty: multiplayer, quests and people, and the rest. A build that holds Lane 6's newest game (`f6d100906`, 0.2.39.0) must have all of that one's files. A build without it gets a `note` that says what is missing. `art/heroes/` may be missing while its clothes are held |
| Sounds | Each of 0.2.18.0's 140 sounds, its loops and its 18 themes has a recording, and nothing that the game's own list names is missing, except the held ones. Another recording may take a sound's place; a `note` says so |
| Its own commit | Every file that `native-godot/` has at the run's commit is in it, unchanged, and nothing else is. Only tests, tools, papers and what is held may stay out. So a file that a lane adds and the export forgets is found, with no list to keep |
| Whole inside | Every file of the game has the content its list says, and every model, picture and sound has its data. New ones are named in a `note`: look up whose they are |
| Nothing private | No service key, token, private key, password, e-mail address or home folder in any file; compiled scripts and compressed scenes are opened for it. What it finds is named, never printed |
| Held recordings | None of the 61 ElevenLabs recordings, by path or by content, also under another name. So a recording that takes the place of a held one needs a new name |
| Held clothes | None of the 21 files with the heroes' tunic, trousers and boots or Aldric's beard, by path, by name in another folder, or by content. Charlie, 26 Dec 2026: "Hold those clothes". The new clothes of `c6a478336` may be in it, if the game's own credits page names their makers and no longer the old one |
| Older graphics card | A job "like a console: shader-model-5-1" (a stand-in whose highest shader model is 5.1) must have passed. An engine that a real console refused stays out: `refused` in `native-baseline.json` |
| Held skins | None of the earlier skins of Corin and Isolde, by content. Charlie, 26 Dec 2026, as asset bundling passed it on: not while their files state no licence. Those of `6bb409aed` replace them: MakeHuman skins that say CC0 in their own files |
| Its build | The `xbox-native` workflow, with both `76bb0eea` and `3e27787f` in it, and every CI job passed, also those added since. A branch other than `main` or Lane 6's gets a `note` |
| A real start | Started by itself, as on a console, it opens a journey of 0.2.18.0, the controller moves the hero, opens the menu and closes it again, and the game is heard: music, wind or fire, and the hero's steps, each by itself, and still at the end. Nothing that the game calls an error may be printed. Fewer villagers or foes than before get a `note` |
| Saves | The packaged game opens a journey saved by 0.2.18.0 and keeps bag, quests, marks, kills, owed things, digging, settings, moved buttons and name. It keeps the old save as `.bak`, leaves a newer game's save alone, and recovers from a damaged one |
| The hero | Hero and friend have a body to look at, and nothing fails to load. With only the held files taken out, the game starts and plays, but the hero is invisible |
| Multiplayer | On one computer, two copies of the packaged game: the host is asked before anybody comes in (0.2.18.0 did not ask, so an older game gets a `note`), both see each other and the host's digging, and the guest goes home with their own hill, place and story and what they gathered |

**Size and hashes** (SHA-256 and MD5) are printed first and kept in the `--record` file.

**It cannot tell** whether the game draws, runs smoothly or survives on a console, whether two consoles find each other, or who signed VCLibs. The
game file runs here in the ordinary Godot, not in the Xbox engine. Charlie's test on the console is for that: "3 - CHARLIE TEST.txt", which the
release lane puts beside the package (`Docs/xbox/godot-next/` on `claude/focused-ptolemy-ohwatr`).

## The way back

An older number does not go over a newer one, and uninstalling deletes the journey. So for each new package the build lane makes 0.2.18.0's game once
more under the next number (0.2.40.1 for 0.2.40.0): workflow `xbox-two-consoles`, artifact `rollback`. It has its own check, because the one above
rightly refuses the older game:

```bash
node xbox/validate/way-back.mjs ./way-back --run RUN_ID_OF_XBOX_TWO_CONSOLES --over ./next-package --accepted next-package.json --godot ./Godot_v4.8-stable_linux.x86_64 --record way-back.json
```

It passes when the package it goes over was accepted; its number is the next one; app, engine and game are 0.2.18.0's to the byte, and the rest is the
accepted package's; it is signed by the certificate beside it; the update and the way back both passed on Windows, in a run that tried that very package (by SHA-256); and a journey of 0.2.18.0, saved
by the accepted game, comes back whole. A `note` says what only the newer game knew. The way back of 0.2.33.0 passes all of it but the first: 0.2.33.0
itself was refused.

It helps only whoever could play 0.2.18.0 on that console: that engine is without the later crash fixes, and the game is silent.

## After the upload

`ACCEPTED` says nothing about Drive. Download the `.msix`, `.cer` and `.appx` from Drive into an empty folder and compare these with the record:

```bash
sha256sum *.msix *.cer *.appx
```

## When it refuses something meant

What it measures against is `xbox/validate/native-baseline.json`. Change it only in a commit that says why:

- A file renamed or dropped on purpose: `"gone": {"scripts/old.gdc": "why"}`.
- A recording Charlie has cleared: `"released": {"audio/music/x.ogg": "Charlie, date"}`. **Only Charlie decides that.**
- A body dressed anew under its old name: `clothes.remade`, `"art/heroes/hallam.res": "what it wears now, its licence, the commit"`, for the body and
  its pictures. The old ones stay refused. The gate cannot see what a body wears, so whoever writes this vouches for it.
- The held clothes themselves: `released`, as for a recording. **Only Charlie decides that too.** The same list is kept by the asset bundling lane
  in `tools/xbox-bundle/held.json`: change both.
- A crash fix whose message was reworded: `crashFixes`.

## Tried on 26 Dec 2026

| Package | Answer |
| --- | --- |
| **0.2.51.0**, run 51939016906, `main` `1a765b4f7` | **`ACCEPTED`**. All 12 CI jobs passed. Heard: music -36 dB, wind and fire -41 dB, steps -11 dB |
| **0.2.49.0**, run 51937857239, `main` `6be351df8` | **`ACCEPTED`**. All 12 CI jobs passed. Heard: music -41 dB, wind and fire -44 dB, steps -11 dB. The job `may it ship` of `xbox-two-consoles` run 51938728693 refused the same file only because it ran before the console checks had finished |
| **0.2.47.0**, run 51935992774, `main` `e2c7d6537` | `REFUSED`, 1 failed: three console checks were cancelled, and `loses-it-at-the-start` is not on `main` yet. Everything else passes, sound too: music -41 dB, wind and fire -45 dB, steps -10 dB. The 44 new recordings are all in `native-godot/audio/CREDITS.md`, and the 24 pages it names offer them as CC0 |
| 0.2.46.0, run 51934424611, Lane 6 | `REFUSED`, 3 failed: held clothes, silent, and the console check `refuses-shaders`. There the engine crashed while it drew a letter's outline; the same engine file passed that check in 0.2.39.0 and 0.2.42.0. The crash lane has it |
| 0.2.42.0, run 51910132499, Lane 6 | `REFUSED`: held clothes, silent |
| 0.2.43.0, run 51910294340, performance lane | `REFUSED`: held clothes, silent, and without the check `loses-it-at-the-start` |
| 0.2.44.0, run 51910379822, crash-fix branch with the map | `REFUSED`, 1 failed: silent |
| 0.2.40.0, run 51909038044, `main` with the map only | `REFUSED`, 2 failed: silent, and without the check `loses-it-at-the-start` |
| **0.2.33.0**, run 51902626447, `main` | `REFUSED`, 2 failed: silent at a real start, and the check `loses-it-at-the-start` did not run. It is 0.2.18.0's game with sound, caves and the crash fixes: the host is not asked, no friend ring, the older hero. On Windows it passes the build lane's 160 two-console checks, the update over 0.2.18.0 and the way back (run 51904322206 of `xbox-two-consoles`, which also ran this gate and got the same answer) |
| **0.2.39.0**, run 51907631977, Lane 6 | `REFUSED`, 2 failed: all 21 files with held clothes, and silent at a real start. Everything else passes, and every CI job did |
| 0.2.24.0, run 51874249152, Lane 6 | `REFUSED`, 2 failed: all 21 files with held clothes, and silent at a real start. On Windows it passes the build lane's 192 two-console checks and the update over 0.2.18.0 (run 51877636161 of `xbox-two-consoles`) |
| **0.2.38.0**, run 51905925579, crash-fix branch with `main` in it | `REFUSED`, 1 failed: silent at a real start. Every CI job passed. On Windows it passes the two-console checks, the update and the way back (run 51906684934) |
| "Package 1", a trial copy, never shared: `main` `1d9553fa3` with `c416cd441`, `30702cf20`, `e6b49fb89` and `cab853c23`, in the shell of 0.2.38.0 | Everything passes but block map and signature, which a copy cannot have. Heard: the village -37 dB, steps -11 dB |
| 0.2.35.0 and 0.2.37.0, runs 51904821865 and 51905799896, the performance lane | `REFUSED`: built from an older Lane 6 game, with all 21 files with held clothes, silent, and without the check `loses-it-at-the-start` |
| 0.2.20.0, 0.2.26.0, 0.2.27.0, 0.2.34.0 (and 0.2.36.0, not tried) | `REFUSED`: the crash-fix branch alone. No multiplayer or quests, 61 of 61 held recordings. Opening a 0.2.18.0 save in one and saving **loses quests, marks, kills and owed things** (they stay in `slot_1.json.bak` until the next save) |
| 0.2.18.0, run 51847102125 | `REFUSED` as its own successor: not newer, without the crash fixes, and silent. Saves, joining and visiting pass |
| 0.2.24.0 with the 21 files taken out, a trial copy, never shared | `REFUSED`: the hero cannot be loaded and is invisible |

**A higher number does not mean a better package.** All branches share one count. Windows refuses a lower number over a higher one (error 0x80073D06,
seen in the build lane's check), so installing a crash-fix package would block the real one, until the app and its saves are gone.

0.2.18.0 and 0.2.24.0 do not play together: each side is told to install the same version.

`native-saves/0.2.18.0` was written by the packaged 0.2.18.0 game itself. The tests spoil each of these things once:

```bash
node --test xbox/validate/accept-native.test.mjs xbox/validate/validate-native.test.mjs xbox/validate/way-back.test.mjs
```
