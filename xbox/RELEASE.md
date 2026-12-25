# Releasing the Xbox shell

Only a change to the shell needs a release. The game updates itself from the live site.

**The next run is the first one of its kind on Windows: follow [FIRST-RUN.md](FIRST-RUN.md).** Until `make` in [run.json](run.json) is `package`, a run
stops before the build and makes no package.

## Steps

1. Push to `claude/xbox-**`, `claude/eager-ritchie-ur8szf` or `main`. A push that changes the shell, its
   tools or tests, or the workflow builds one (if `run.json` says `package`); a push of only guides (`.md`) or `released.json` does not. (**Run workflow**
   appears once `xbox.yml` is on `main`.)
2. Wait for a green run. Only a package that passed every step is called `Veyrmarch-Xbox-<version>`. One that failed is
   `failed-do-not-install-<version>`, kept 7 days for finding out why.
3. Copy the unzipped folder to where players get it, and check the copy: `node xbox/tools/check.mjs <folder>` names any file that is
   missing, altered or extra. Then add the entry shown on the run's summary page to [released.json](released.json). This may be
   pushed at once: it starts no build. Change the version in "Install evidence" and "When a value does not match" with it, and run the tests:
   no run does that for you. When a console has run it, change its `console` line.

## Merging: mind `[skip ci]`

`[skip ci]` in the last commit of a push or pull request stops **every** workflow, and a change skipped this way is not picked up by
a later push that does not touch the shell again. This branch has commits that carry it, so:

- Before opening the pull request, push one more commit without it. Otherwise no check runs on the pull request.
- This repository's squash merge copies every commit message into the new one. **Write the squash message by hand, without
  `[skip ci]`**, or `main` skips its full test run and the Xbox build.

Do not use it for new work here: guides and the record no longer need it.

## Version

`major.minor.run.repeat`: the first two from `Package.appxmanifest`, then the workflow's run number, then how often that run was
repeated. Every run uses up a number, failed, cancelled and pull request runs too, so numbers may be missing. Leave the
manifest's last two numbers 0.

`tools/version.mjs` is the first check in a run, before anything is built, and names the way out:

| Refused because | Do |
| --- | --- |
| Not above the last one in `released.json`, for example 0.1.6.0 again. Happens when the workflow file was renamed, which starts its count at 1 | Raise the minor number, 0.1.0.0 to 0.2.0.0, and add its line to `counts.json` |
| The run number is above 65535, the most Windows allows | Rename `xbox.yml` **and** raise the minor number, in one commit. Either one alone is refused |
| The minor number is above 65535, or is 65535 and used | Raise the major number, set the minor to 0 |

**Renaming the workflow file needs a new minor number in the same commit.** Only handed-out versions are in `released.json`, so a new count
could reach a number that an older, unrecorded build already had. [counts.json](counts.json) says which file counted each `major.minor`, and a
test refuses a rename, a second workflow that makes versions, or a minor number without a line. The package job waits for that test. Only add
lines, never edit one. A move to a **new repository** starts the count again too and no test can see that: raise the minor number then as well. Never lower or delete an entry to get a build through.

What a console does with a wrong version: the same number with other contents is refused (`0x80073CFB`), a lower one too
(`0x80073D06`). The installed app and its saves stay. Never uninstall to get past it: that loses the saves.

## Certificate

- Each build makes its own, cannot export its private key, and deletes it straight after signing. Nothing is stored, so there
  is nothing to rotate, leak or lose. Do not add a `.pfx` to the repository, its secrets or Drive.
- Updates match on the name `Veyrmarch.Shell` and publisher `CN=Veyrmarch`. **Never change either:** the console would install a
  second app without the first one's saves. A test holds them.
- A certificate lasts three years and the signature is not timestamped. `installableUntil` in `released.json` is the last moment the
  package can be installed: **25 December 2029, 12:40 UTC, for 0.1.6.0.** `tools/check.mjs` refuses a folder past its date, and gives notice
  in the last 90 days.
- **After that date** an installed app keeps running (Microsoft says so for Windows; not tried on a console). Only installing the old
  package fails, with `0x800B0101`. Build a new version: it has a new certificate, and goes over the old app as any update does.
  Do not turn the console's clock back, uninstall, or sign the old package again: its key no longer exists.
- `0x800B0101` before that date means the console's clock is wrong. Correct it and install again.
- Each build checks its new certificate's dates before signing with it.
- No timestamp is added because it would make every build depend on an outside service, to gain only the installing of packages over three years old.
- CI installs an update signed by a second certificate over the first, and checks that there is still one app with its files.
  That is Windows. The console's own answer comes the first time an update goes over 0.1.6.0.

## What a green run proves

On Windows, with no graphics chip: the package installs with only the files beside it, starts, opens the live game, draws it and
reports back from the right version; and an update keeps the app's files and starts. It does **not** prove graphics speed, a controller, sound, suspend, a real game save kept through an update, or
Xbox mode: the shell turns that on only when it finds itself on a console.

## When a run goes wrong

Start at the run's **summary page**. It names the step that stopped, and for each failed check what was expected, what was found and
what to do. The log says the same after `FAILED CHECK:`. A step that crashed or ran out of time is named too, without the two values.

| What happens | What people are offered | Do |
| --- | --- | --- |
| A test or check fails | Nothing; `failed-do-not-install-…` with a `.msix.failed` in it if a package was signed | Fix it and push |
| Cancelled, by hand or by a newer push to the same branch | Nothing, unless the package had already passed and uploaded | Use the newer run |
| A step hangs | It is stopped at its own limit and the run fails, as above | Read that step's log |
| The live game is down during the start test | Nothing: the test needs the real page | **Re-run failed jobs** once it is back; the version goes up by itself |
| The upload breaks off | Nothing: GitHub keeps a package whole or not at all | Re-run failed jobs |
| Two branches build | Two packages. The higher number is **not** always the newer code | Hand out from one branch at a time; compare `commit` in `released.json` |
| `released.json` was not updated | Numbers still rise, but nothing refuses a used one if the count ever starts again | Bring the record up to date before renaming the workflow file |

**Do not re-run runs 1 to 6.** A re-run uses the workflow as it was: run 6 would make another 0.1.6.0 with other contents. Also leave
`Veyrmarch-Xbox-0.1.4.0` on run 4 alone; it was offered before its tests had run, which can no longer happen.

The workflow uses no cache and no secrets, its actions are held to exact commits, and `test/workflow.test.mjs` keeps it so.

## NuGet packages

[nuget.json](nuget.json) lists every package the build may use, with NuGet's SHA-512 of its contents. CI compares them after
restoring and before compiling, and stops on a package that is altered or not listed.

- **Changing a version:** edit `Veyrmarch.csproj`, run `node xbox/tools/nuget.mjs --update` (.NET SDK 8 or later, any system),
  look at the difference, commit both.
- **"not in nuget.json" though nothing was changed:** Windows resolved more than the list foresaw. Check the package on nuget.org
  before adding the line CI printed. **"other contents":** do not update the list; find out why first.
- The list was resolved on Linux from nuget.org. Six files inside the validated 0.1.6.0 (the .NET Native runtime and framework,
  UI.Xaml, both WebView2 files and clrcompression) are identical to those in the listed packages. Windows has not run the check yet.
- This is not NuGet's own lock file: that could not be tried on Windows without making a package. The next section covers what comes with GitHub's machine.

## Build tools

Visual Studio and the Windows SDK come with GitHub's machine, which GitHub updates about every two weeks. [toolchain.json](toolchain.json)
holds what made 0.1.6.0, read from that package's own manifest, its run's log and GitHub's list for that machine.

| Changes | The run |
| --- | --- |
| Visual Studio or MSBuild leaves 17.14, the packaging tool likewise, or the SDK leaves 10.0.22621 | Stops |
| The .NET Native compiler, or any byte of the five `Microsoft.` packages shipped beside the app | Stops |
| An SDK or UWP file the build needs is gone | Stops, and lists the SDKs that are there |
| Microsoft's servicing within those versions; a new machine image | Goes on, with a note on the summary page |

Servicing only gives a note because stopping on it would block a fix for the console about twice a month. Signing and packing use the
held SDK's own tools, not the newest on the machine.

**To accept a change:** read what changed, then replace `toolchain.json` with `toolchain-seen.json` from the run's `xbox-start-proof`
download (its text is on the summary page too), commit and push. A run that stops before building has seen only Visual Studio and MSBuild, so
a second round may be needed. After any change to the SDK, compiler or shipped packages, test on a console before calling it released.

## What is kept

| What | How long |
| --- | --- |
| The package | 90 days on GitHub, the longest it allows here (0.1.6.0 was made with 30: to 24 January 2027). The Drive copy has no end date |
| Start and update screenshots, renderer report | 90 days |
| `released.json` | In the repository, with every file's fingerprint. Packages after 0.1.6.0 also carry their own `SHA256SUMS.txt` |

Keep the last package that worked on the console. A console refuses an older version over a newer one, and uninstalling first
loses saves, so **go back by building the old code as a new version**, not by installing the old package.

## Install evidence: what to capture on the console

**Do [RETEST.md](RETEST.md) first:** its photo 1 is E4 and photo 2 is E5. Charlie has installed and started it, so E2 and E3 are met unless a
message was seen.

For **0.1.6.0** on an Xbox Series X. Whole screen, text readable. The phone's camera will do; Device Portal's **Media capture** page takes
sharper screenshots. **Keep out of every picture:** the Device Portal password and the player key.

| | Capture | Pass | Not a pass: next |
| --- | --- | --- | --- |
| E1 | Before the first start. Dev Home, Veyrmarch's **View details**: the app type. Or Device Portal **Settings**: **Treat UWP apps as games by default** | **Game**, or the box is ticked. The memory line in E4 settles it | Set it to Game first. No new build |
| E2 | Device Portal's last message when installing, with any `0x` code | It says it is done | The "Install refused" row below for its code; there is one for unknown codes. **Try again once at most**, and never uninstall |
| E3 | Device Portal, **My games & apps**: Veyrmarch in the list, opened for its details. Also **OS version**, on the **Settings** page | It is listed as `Veyrmarch.Shell` | Not listed: the "Install says done" row below. The OS version is only recorded |
| E4 | TV, title screen, with the box at the top | All lines in the next table | "When a value does not match", then the row for the verdict shown. No box: the "No box" row |
| E5 | The same after a minute's walk in Hearthfen. **This one decides the frame rate** | 55 or more a second, slowest 1% at 30 or more | The "below that" row: performance work, not a new shell |
| E6 | Straight after E5: Device Portal, **File explorer**, **LocalAppData**, `Veyrmarch.Shell_…`, **LocalState**: download `renderer.json` | Its fields agree with the next table | It is written only while the box shows: bring the box back, wait ten seconds, look again. Still no file, but E5 is readable: go by E5. No new build |
| E7 | Quit, start again, load: the TV back in the same save | Same place, same character | The "save is not there" row |

**E8, only if something goes wrong:** the whole message on the TV, or the closed app in Dev Home, and when it happened (at once, while loading, or
after how many minutes). For SOFTWARE: the same place in the console's Edge, and whether it is smooth. Every row of the last table names its capture.

| In the box (E4, E5) | In `renderer.json` (E6) | Pass |
| --- | --- | --- |
| `drawn by the graphics chip` | `report.verdict`, `report.renderer` | `GPU` |
| `frames a second`, `slowest 1%`, `worst frame` | `report.fps`, `report.low`, `report.worst` | As E5. Not judged on the title screen |
| `game drawn at` | `report.drawn`, `report.screen` | A size, not `nothing yet` |
| The console's name | `report.model` | `Xbox Series X` |
| `shell` and a version | `report.shell` | `0.1.6.0` |
| `shell memory` … `of` … `MB` | `memory.used`, `memory.limit` | Limit 3072 or more, about 5000 expected, and no `NOT RUNNING AS A GAME` |
| `step:` and for how long (after 0.1.6.0 only) | `report.steps` | Not judged: when it stops, this is where. `title` is the menu, `play` the world |
| `problem:` (after 0.1.6.0 only) | `report.problems` | None. Any: send it word for word |
| Not shown | `report.page`, `report.platform` | Contains `platform=xbox`; is `xbox` |

**Judging it.** Take E1 to E7 in order; the first that is not a pass decides the next step. A missing or unreadable picture is **not known**: ask for that
one again, never count it as a pass or a fail. All seven pass: change `console` in `released.json` to the date, model and frame rates. That proves
install, graphics and a kept save only; controller, sound and sign-in have a checklist of their own
(`xbox/docs`, from the validation branch; not merged here yet).
**No result starts a run by itself:** the preflight and the package run each need Charlie's own go-ahead ([FIRST-RUN.md](FIRST-RUN.md)).

## When a value does not match

For E4 to E6. Go from the top: a row can make the ones under it meaningless. **Never uninstall for any of these:** it deletes the saves.

| Capture | What does not match | It means | Result | Next |
| --- | --- | --- | --- | --- |
| E4, E5 | `shell` is lower than `0.1.6.0` | An earlier package is installed | Not known | Add 0.1.6.0 over it: saves stay. Then E2 to E7 again. No new build |
| E4, E5 | `shell` is higher than `0.1.6.0` | Not a package that was handed out | Not known | Stop and find out where it came from. 0.1.6.0 cannot go over it. No new build until that is known |
| E4, E5 | `NOT RUNNING AS A GAME`, or a limit under 3072 MB | App type is not Game: every other number is void | Fail | Set Game, close it fully, start again, new E4 to E6. No new build |
| E4, E5 | No memory line | The box had only just opened | Not known | Wait ten seconds, new picture. No new build |
| E4, E5 | A limit of 3072 MB or more, but not about 5000 | It runs as a game with another share of memory | Pass | Write the number down. No new build |
| E5 | Memory used is over nine tenths of the limit | It may close itself later | Fail | Send E5 and E6, and say if it closed. Performance work in the game. No new build |
| E4, E5 | `Xbox Series S`, `Xbox One` or another console's name | The console names itself differently, or it is another console | Fail | Check which console it is. If it is a Series X, set that in the game's Settings and take E5 again. The name check then needs a new build |
| E4, E5 | `Desktop` | The shell did not know it was on an Xbox, so Xbox mode and its own memory check are off | Fail | Send E4 and the OS version. Needs a new build |
| E4, E5 | `GPU`, but the name has neither `AMD` nor `Direct3D11` in it | The chip is drawing under a name not seen before | Pass | Send the full name, and let E5 decide. No new build |
| E4, E5 | `SOFTWARE`, for example `SwiftShader` or `Microsoft Basic Render Driver` | The processor is drawing | Fail | The SOFTWARE row below. No new build before Edge has been compared |
| E4, E5 | `UNKNOWN`, or `no renderer name` | The name is hidden | Not known | The UNKNOWN row below: E5 decides. No new build |
| E4, E5 | `nothing yet` where the size should be | The game has not drawn | Not known | Wait for the title screen, new picture. Still so after two minutes: fail, send it. No new build until the cause is known |
| E5 | 0 frames a second, or taken within ten seconds of opening the box | Too little was measured | Not known | Keep walking for a minute, new picture. No new build |
| E5 | Average 55 or more, slowest 1% under 30 | It stutters | Fail | The "below that" row: performance work. No new build |
| E5 | Average under 55 | Too slow | Fail | The "below that" row: performance work. No new build |
| E5 | Only the worst frame is long | One hitch, often loading | Pass | Write it down. No new build |
| E6 | `report.shell`, `report.model`, `report.verdict` or `report.renderer` differ from E5 | The file is from an earlier start | Not known | Show the box for ten seconds, download it again. No new build |
| E6 | `at` is well before E5 (it is in UTC) | The box was already away: the file is written only while it shows | Not known | Show the box for ten seconds, download it again. No new build |
| E6 | Only frame rates, memory used or worst frame differ a little | They change every second | Pass | Go by E5. No new build |
| E6 | `report.platform` is not `xbox`, model is an Xbox | Written while loading, or Xbox mode did not come on | Not known | A minute in the game, download again. The same again: fail, a fix in the game. No new build |
| E6 | `report.page` has no `platform=xbox` | The game was not opened the shell's way | Fail | Close it fully, start again, download again. The same again: send it. No new build until the cause is known |
| E6 | It is empty or cut off | Caught while being written | Not known | Download it again. No new build |

## What the console's answer decides

The frame rates are this project's working limits, not Microsoft's. Read them from E5, after a minute's walk.

| The console shows | It means | Next | Capture |
| --- | --- | --- | --- |
| **GPU**, 55 or more a second, slowest 1% at 30 or more | The shell works | Record it in `released.json`. Go on to controller, sound, suspend and saves. No new build | E5 |
| **GPU**, below that | Right chip, too much work for it | Keep the shell. Performance work, starting from the size drawn and worst frame in E5. No new build | E5 |
| **GPU** and **NOT RUNNING AS A GAME** | The numbers do not count | Set the app type to Game, close it fully, start again, new E4 to E6. No new build | E4 |
| A model other than **Xbox Series X** in the box | The shell took it for another console and chose lower graphics | Set the console in the game's Settings for now and take E5 again. The shell's console check needs a new build | E4 |
| **SOFTWARE** | The processor is drawing | Check it is a Game and the console is up to date, then start again. Still SOFTWARE: play the same place in the console's Edge. Edge smooth: use Edge for now and try WebView2 graphics settings in a new build. Edge slow too: this design is in doubt; take it to Charlie before more shell work | E4, E8 |
| **UNKNOWN** | The name is hidden | Judge by the frame rate in E5. 30 or more is very unlikely to be the processor: go on as for GPU. Under 30: go on as for SOFTWARE. No new build for the hidden name itself | E5 |
| **NO WEBGL2** | The game cannot draw | As SOFTWARE: Game, console up to date, then Edge. No new build before that | E4, E8 |
| No box, game runs | The report did not start | Hold both sticks in for 1.5 s. Still none: send E6 if there is a file. The shell then needs a new build | E4 |
| Install refused: dependency, `0x80073CF3` | A `Microsoft.` file is missing or wrong | Add all five in one go. No new build | E2 |
| Install refused: `0x80073CFB`, `0x80073D06` | Same or newer version already there | Start the one that is there and look at the box (E4). It says 0.1.6.0: nothing to install, go on. Another version: a new build with a higher number. Do not uninstall | E2 |
| Install refused: `0x800B0109`, `0x800B0100` | The console does not accept the signature | Download again and try once more. Refused again: per-build certificates do not suit the console, so a new build only after signing is changed | E2 |
| Install refused: `0x800B0101` | Outside the certificate's dates | Check the console's date and time first. Really expired: new build, see Certificate | E2 |
| Install refused: `0x80073CFD` | The console's system is too old | Update the console. No new build | E2 |
| Install refused: `0x80073CF0`, `0x80073CF2`, `0x8007000B`, `0x80080204`, `0x80080205`, `0x80080206` | The file cannot be read as a package. 0.1.6.0 is whole in Drive and was installed on Windows, so first suspect the copy on the phone or a broken upload | Download all six files again, keep the phone awake, add them once more. No new build unless a fresh copy gives the same code | E2 |
| Install refused: `0x80073CF4` | No room | Free some space, but never by uninstalling Veyrmarch. No new build | E2 |
| Install refused: `0x80073D02` | Veyrmarch or a file it uses is open | Close it fully, or restart the console, and add again. No new build | E2 |
| Install refused: `0x80073CFF`, `0x80073D01` | The console does not allow it | Is it still in Developer Mode, with an account signed in? No new build | E2 |
| Install refused: `0x80073CF6`, `0x80073CF9` | A general failure that hides the cause | Restart the console, check for space, add again once. The same again: send the whole message. No new build until the cause is known | E2 |
| Install refused: any other code, or none | Not known | Look at **My games & apps** (E3): it may be there. If not, restart the console and add again once. The same again: stop, send the whole message and which files were added. No new build until the cause is known | E2 |
| Install says done, but Veyrmarch is not listed | A `Microsoft.` file was probably chosen as the app | Add again with `Veyrmarch_…_x64.msix` first, then the five others. No new build | E3 |
| Installs, then closes at once | Memory, a dependency, or a shell fault | Confirm Game and all five files, restart the console, start once more. The same again: send E8, and a crash report if Device Portal lists one. A new build only when that shows a shell fault | E8 |
| "This console is running Veyrmarch as an app, not as a game." | App type is not Game | Set Game, close it fully, start again. It says so with Game set: send E1 and E8. No new build until the cause is known | E8 |
| "Waking the march…" for over two minutes | The page is not loading | Does the live game open in the console's Edge? If not, it is the network or the site. If it does: close Veyrmarch fully, start once more, then send E8. No new build until the cause is known | E8 |
| "Veyrmarch could not be reached." | Network, or the site is down | The console's internet connection, then press A. Send the reason in brackets if it stays. No new build | E8 |
| "The game's window could not be opened." | WebView2 did not start | Update the console, restart it, press A. The same again: send the whole message, which gives the reason. No new build until that is understood | E8 |
| "The game stopped." | The page's process ended, often for lack of memory | Press A, or close it and start again; the last save is kept. Twice: send E8 with the minutes, and E5's memory line. No new build until the cause is known | E8 |
| The save is not there after starting again | It was not written, or another world or character was opened | Look through the game's own list first. Not there: stop playing in that world, do not uninstall, send E7 and what is missing. No new build until the cause is known | E7 |
