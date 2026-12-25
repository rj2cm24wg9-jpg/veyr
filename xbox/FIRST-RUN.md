# The first real Windows run

Run 6 made 0.1.6.0. Since then signing, installing and packing changed, and the update test was added. All of that has run only
against stand-ins on Linux. This is the order for the first run on a real Windows machine. **0.1.6.0 stays the package to install
throughout**; nothing here touches it, Drive or a console.

## The switch

`make` in [run.json](run.json) decides how far a run goes:

- `preflight` (**as it is now**): build tools, NuGet packages, then a rehearsal on a scrap package. No build, nothing to download.
- `package`: the same, then the real build, tests and upload.

So a push by accident, or a merge to `main`, makes no package until someone changes this file.

## Order

1. **Get Charlie's go-ahead**, for the preflight and again for the package run. Each run uses up a version number, a preflight too. If the preflight is run 7, the package
   is 0.1.8.0 or later.
2. **Check on this side:** `node --test xbox/test/*.mjs`. All pass, none skipped (`PWSH=/path/to/pwsh` if PowerShell is not on the path).
3. **Start the preflight.** Put the date and reason in `why` in `run.json`, leave `make` at `preflight`, commit **without** `[skip ci]`, push.
   Changing the file is what starts the run. Expect well under 15 minutes.
4. **Read the summary page.** Green says "Preflight passed. No package was made". Read any notes. Red names the check, what was expected, what was
   found and what to do. Fix it, add that failure to `test/dry.test.mjs` if the dry run missed it, and repeat step 3. **Do not go on with a red preflight.**
5. **Start the package run.** Set `make` to `package`, commit without `[skip ci]`, push. Let it finish: another push to the branch cancels it.
   The limit is 70 minutes; the steps' own limits stop a hang sooner.
6. **Read it in this order** (the table below). A red step ends it: nothing has the name `Veyrmarch-Xbox-…`.
7. **Check a green package:** download it, unzip, `node xbox/tools/check.mjs <folder>`. Look at `screen.png` and `screen-update.png` in
   `xbox-start-proof-1`: both must show the game, not only a window.
8. **Write it down.** Add the entry from the summary page to `released.json` only if the package is handed out. **In the same commit** put
   its version in place of the old one in `RELEASE.md`, "Install evidence" and "When a value does not match", and run step 2 again: the tests want
   both to be about the last entry, and a push of only these files starts no run that would say so. In `RELEASE.md`, take out what is said to be
   unproven and now is proven. Leave `make` at `package` from then on.
9. **Stop there.** Whether it goes to Drive or replaces 0.1.6.0 is a separate decision, made after the console's answer about 0.1.6.0.
   Its first answer was a menu too slow to use. The repair is in the live game, so the retest ([RETEST.md](RETEST.md)) needs no package and comes first.

## What each step proves, and what it leaves if it fails

| Step | New on Windows | If it fails |
| --- | --- | --- |
| build tools | The search for Visual Studio and the SDK's files | Nothing made |
| restore | The comparison with `nuget.json` | Nothing made |
| rehearse signing (PowerShell 7) | The version, install guide and pictures; the checks before signing, on a right package and three wrong ones; a key that cannot be exported; the held SDK's `signtool` and `makeappx` | Scrap removed, key and trust removed |
| rehearse the update (PowerShell 5.1) | The same there; install commands and service present, live game up | As above |
| build | Nothing: as in run 6 | No package |
| sign | `making\` renamed to `ship\` only when signed, verified and listed | No `ship\`, so nothing is uploaded |
| what is inside | The tool versions and shipped files compared | Signed package kept 7 days as `.msix.failed` |
| it installs, starts… | Little: run 6 did this. It now also wants the game drawn | As above; app and certificates removed |
| an update… | **All of it** | As above. The message says which version Windows left installed, and whether its file is still there |
| what is offered… | The comparison with `SHA256SUMS.txt` | As above |

The last step takes the app and the trusted certificates off the machine, whatever happened. The private key is gone earlier: it is deleted as
soon as the package is signed, or signing has failed.

## Which failures to expect first

Judged by what is newest, not by experience:

1. A **file or version** in `toolchain.json` that the machine names differently. Accept it as `RELEASE.md`, Build tools, says.
2. **`signing`, "No certificates were found"**: `signtool` cannot use the key. Do not make the key exportable to get past it without a review.
3. **The rehearsal's own scrap package** refused by `makeappx` or `signtool`. It has no app in it. Fix `tools/preflight.ps1`; the real package is not in question.
4. **`install update.msix`**: read the `0x` code in `RELEASE.md`, and the state in the message.

## If it stops on the version or the certificate

| The message | It means | Do |
| --- | --- | --- |
| `package version`: 0.1.6.0 (or lower) is not above 0.1.6.0 | GitHub's count started again. Nothing was built, and 0.1.6.0 is not affected | Raise the minor number in `Package.appxmanifest`, add its line to `counts.json`; step 3 again |
| `package version`: run number … is used up | Above 65535 | Rename `xbox.yml` and raise the minor number in one commit |
| `controller bridge tests` fails on "the workflow that counts…" | The workflow file was renamed, or there are two. Nothing was built | As the message says: a new minor number with its line, never a changed line |
| `the certificate's dates` | The machine's clock, or the certificate command, is not as expected. Nothing was signed; the key is removed | Re-run failed jobs once, then look at `Set-Signature` |
| `the package can still be installed` (`check.mjs`) | That folder's certificate has expired, or this computer's clock is wrong | Check the clock. Expired: build a new version. Never sign the old one again |

The first run cannot collide by itself: the count is at 6, so the next is 7. More in `RELEASE.md`, Version and Certificate.

## Rules for the runs

- At most one **Re-run failed jobs**, and only when the cause was GitHub's machine, nuget.org or the live game being down. Never re-run runs 1 to 6.
- Do not loosen a check, raise a time limit or take a step out to get a green run.
- Do not hand out, rename or repair a `failed-do-not-install-…` package.
- No key, certificate file or secret goes into the repository, GitHub's secrets or Drive. The build needs none.

## What stays unproven after a green run

The rehearsal installs nothing, so the first real install is in the package run. And Windows is not the console: graphics speed, a controller, sound,
suspend and an update over 0.1.6.0 there are still for the console to answer.
