# Console result: 0.1.N.0, attempt 1

Copy to `results/<version>-attempt-<n>.md`, one file per install attempt. **Do not write results into
`versions/<version>.md`:** that file must stay identical to the copy in Drive, or the release audit fails.
A blank or "didn't check" answer is **unknown**, never a pass.

**Never include the player key, the Device Portal password or your home network address.** Crop them out of photos.

## Answers (from the person at the console; a few words each)

| Question | Answer |
| --- | --- |
| Date | |
| Console model and OS version | |
| Did the install succeed first time? If not, the error code | |
| Set to Game before the first launch? | |
| Report box: GPU / SOFTWARE / NO WEBGL2 / UNKNOWN / no box | |
| Title screen appeared? | |
| World loaded? If stuck, at what percentage or message, and for how long | |
| Frames a second and slowest 1% after a minute in Hearthfen | |
| Picture reaches every edge? | |
| Sound: effects / music | |
| Controller: every button works? Does B ever close the game? | |
| Single Player: gathered something, waited 10 s, quit fully, reopened: still there? | |
| Online character: the same test | |
| Both still there after restarting the console? | |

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
