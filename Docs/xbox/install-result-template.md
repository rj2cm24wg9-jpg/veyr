# Console result: 0.1.N.0, attempt 1

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

Copy to `results/<version>-attempt-<n>.md`, one file per install attempt. **Do not write results into
`versions/<version>.md`:** that file must stay identical to the copy in Drive, or the release audit fails.
A blank or "didn't check" answer is **unknown**, never a pass.

**Never include the player key, the Device Portal password or your home network address.** Crop them out of photos.

## Answers (from the person at the console; a few words each)

| Question | Answer |
| --- | --- |
| Date | |
| Console model and OS version | |
| Did the install succeed first time? | |
| Version shown in Device Portal, My games & apps (should match the heading) | |
| Set to Game before the first launch? | |
| Report box: GPU / SOFTWARE / NO WEBGL2 / UNKNOWN / NOT RUNNING AS A GAME / no box | |
| First launch: opened, closed by itself, or showed a message (copy it exactly) | |
| Title screen appeared? | |
| World loaded? If stuck, at what percentage or message, and for how long | |
| Frames a second and slowest 1% after a minute in Hearthfen | |
| Picture reaches every edge? | |
| Sound: effects / music | |
| Controller: every button works? Does B ever close the game? Off and on again: still responds? | |
| Single Player: gathered something, waited 10 s, quit fully, reopened: still there? | |
| Online character: the same test | |
| Both still there after restarting the console? | |

## If anything failed

Copy the words on screen **exactly**, with the whole code; do not summarise them. The safe next step for each case is in
`troubleshooting.md`. Write "did not happen" for the others.

| Case | Exact error text and code, or what was on screen |
| --- | --- |
| Device Portal will not open or sign in | |
| Certificate not trusted while installing | |
| Version already installed | |
| A dependency or package is missing | |
| Install seems to hang | |
| App closes on launch | |
| Something else | |

## Photos and files

- [ ] Report box on the title screen
- [ ] Report box after a minute in Hearthfen
- [ ] Each error message with its code
- [ ] `renderer.json` (Device Portal, **File explorer**, **LocalAppData**, `Veyrmarch.Shell_…`, **LocalState**), copied
      after the box has been showing in the world for about ten seconds

## Reading the evidence (filled in by whoever records it)

The pass and fail rules are under "Console result intake" in `release-checklist.md`.

| Item | From | Value | Pass / fail / unknown |
| --- | --- | --- | --- |
| Drawing | `verdict` | | |
| Renderer name | `renderer` | | |
| Xbox mode | `platform` | | |
| Memory limit (MB) | `memory.limit` | | |
| Validator, `--report renderer.json` | passed / total | | |
| Update over a previous version, without uninstalling | only for a later package | | |

**Outcome:** installs yes/no, loads a world yes/no, uses the graphics chip yes/no, keeps saves yes/no/unknown.

**Next action:**
