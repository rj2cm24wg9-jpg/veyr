# Package validation

Unzip the CI download, then, with Node 22.2 or newer (an older one says so and stops):

```bash
node xbox/validate/validate-package.mjs path/to/Veyrmarch-Xbox-0.1.N.0
```

Exit code 0 means every check passed. Under each `FAIL` is a line saying what to do and exactly what to send back. After the first launch, download `LocalState/renderer.json` ([how](DEVICE_PORTAL.md)) and run:

```bash
node xbox/validate/validate-package.mjs --report renderer.json
```

## Safe Startup (every package above 0.1.6.0)

```bash
node xbox/validate/validate-package.mjs <download folder> --source <xbox/Veyrmarch of the commit CI built>
```

Without `--source` such a package fails. The downloaded scripts are never run: they must match the source's (line endings
aside), and the source's `bridge.js` and `diag.js` are run in a stand-in page.

| Guard | What the shell must do |
| --- | --- |
| Low on software drawing | On SwiftShader, Basic Render Driver or no WebGL2, `veyrmarch.quality` ends as `low`, also over 0.1.6.0's stored `high` |
| Less resolution | There, `veyrmarch.gfx` holds `scale` 0.85 or less |
| Graphics chip left alone | A stored `high` stays `high` |
| Diagnostics | `renderer.json` says GPU, SOFTWARE or NO WEBGL2, and holds renderer, frame rates, size drawn and `quality` |
| Controller | A, B, up and down reach `navigator.getGamepads()` and let go again |

`--report` also fails a report under 20 frames a second or with a frame over 500 ms. These limits are this validator's choice,
not a measured console target. **Not covered:** how fast the menu really is, the web game's own menu and loading, and CI does
not run this validator.

### Audit of `7c929565` (candidate after #289)

`claude/determined-noether-2ud854`, against the merged `cd259a4d`: its own commit changes only `Docs/perf/xbox.md` and
`web/scripts/xbox-startup.mjs`. No shipped web code, shell, package or workflow. **Verdict: safe to leave unmerged; nothing
in it changes what the console runs.** Checked 25 Dec 2026: the script's syntax, a build, and one run with 0.1.6.0's
`bridge.js` in headless Chromium (software drawing). No full suite.

It reports, and the run reproduced, that **a short press can be lost**: of ten 100 ms presses the game saw 10 at the title
and 0 in the world. The packaged `bridge.js` keeps only the latest state, so a press released before the next read is gone
(confirmed directly). The **Controller** guard above holds each press until it is read, so it passes anyway and does not
cover this. No package is needed if the game remembers presses from the shell's messages (`web/src/input`); otherwise
`bridge.js` has to hold them. Headless frame lengths are not the console's: whether Charlie's console drops presses is unknown.

### Remaining headless checks on `main` (`d74ba132`)

**Godot is the primary engine, Xbox first; the web build that 0.1.6.0 opens is fallback and reference.** This is a record of
that web build, not a call for web work. Run on 25 Dec 2026 in headless Chromium, drawing in software: counts and behaviour,
never console speed. "Before" is `9b6b446e`, the last commit before the Safe Startup fix (#289).

| Check | Result | Class |
| --- | --- | --- |
| Benchmark method | pass | |
| Benchmark, Low, views 1-6 | pass: at most 89 draw calls, 219,838 triangles, 0 shadow triangles (limits 120, 250,000, 0) | |
| Campaign simulator | pass | |
| Endings; character sheet | pass | |
| Music | pass, 32 of 32 | |
| Music in a fight | stuck once between title and world (628 s), then passed in full on a rerun | Intermittent, **not new**: Before stuck too, in its one run |
| Location notice: desktop, phone, phone-wide | pass, 9 of 9 each. CI failed this job or the map on `029a03fe` | Known family; no failure in these runs |
| Map: desktop, phone | pass | |
| Map: phone-wide | **FAIL** 2 of 2: the interaction prompt and minimap at 844x390 | Pre-existing: the same line on Before |
| Black-frame: Low, desktop-dpr1, both passes | pass, no bad frame | |
| Black-frame: every other leg | **not run**: about 30 CI jobs of up to 75 minutes. CI on `main` is cancelled by each merge, so most have no recent result | Unknown |
| `sim/` (.NET) | not run here, no `dotnet`. CI passed it on `9b6b446e`, and nothing in `sim/` has changed since | |

**The stuck entry** stopped after the first click at the title, with no page error. The cause was not traced. It resembles "loads
indefinitely" on the Series X, but nothing links the two.

**Needs the Series X, if 0.1.6.0 is still being tested:** whether a world opens after closing and reopening, and more than once
in a row; whether quick taps register in the world; the app type and `renderer.json`. Headless cannot answer any of them.

## If a line says FAIL

Each `FAIL` has a `Next:` line under it. **Never uninstall** to fix one: Single Player worlds would be lost.

| It says | Next step |
| --- | --- |
| Cannot open or unpack, block map or `SHA256SUMS.txt` mismatch, a file missing from the folder | Download the zip again, unzip into a new folder, check again |
| A file name does not match | Unzip again and rename nothing |
| Version not above the installed one | Keep what is on the console; a higher version is needed |
| No `dist/`, or `dist/` older than the source (a note, `--game` only) | `npm run build` in `web/`, check again |
| Anything else about the package | It needs a new build: send the whole output and the CI run link |

An error on the console itself, during install, is in [TRIAGE.md](TRIAGE.md#install-appx-errors).

## The next package

The same command also checks it against [installed.json](../validate/installed.json), the build on the console (`0.1.6.0`):

- Name and publisher unchanged, so it updates in place and keeps saves.
- Version above the installed one (an equal version passes only for the installed build itself).
- Certificate thumbprint: a change is printed as `note`, because CI makes a new certificate for every build.
  `--same-cert` turns it into a failure, for the day signing uses a kept certificate.

For its report: `--report renderer.json --version 0.1.N.0`. Once the new build is on the console and working, replace the record:

```bash
node xbox/validate/validate-package.mjs --describe path/to/folder > xbox/validate/installed.json
```

Tests (need `openssl`): `node --test xbox/validate/validate-package.test.mjs`

## What is checked

| Area | Must be |
| --- | --- |
| Identity | `Veyrmarch.Shell`, publisher `CN=Veyrmarch` (change either and the console installs a second app, without the saves), four-part version |
| Architecture | x64; `Windows.Universal` or `Windows.Xbox` |
| Capabilities | `internetClient` only: no restricted (`rescap`) or device capability. `--source` (below) checks what is called |
| Names | `.msix` and `.cer` are named for the manifest's version and architecture; no bundle (the build makes one package) |
| Block map | Every file in every package matches `AppxBlockMap.xml` by name, size and hash; `SHA256SUMS.txt` matches when present |
| Console system | Asks for exactly `10.0.17763.0`, as 0.1.6.0 does; the program it starts is in the package |
| Dependency fit | Each is from the publisher the app asks for, and installs on every console the app does |
| Contents | `Veyrmarch.exe`, `resources.pri`, both bridge scripts, real PNGs (not LFS pointers) |
| Damage | Every file in every package unpacks and matches its checksum and length |
| Dependencies | No other package in the folder; exactly the five expected ones are declared; every one is in the folder, x64 or neutral, at least `MinVersion` |
| Secrets | No `.pfx`, `.key`, `.pem`, `.snk` or `.env`; no service key, secret key, signed token or private key in any file of the app (8-bit and UTF-16) |
| Certificate window | Started and not expired; under 90 days left is a `note` (no timestamp, so an expired build may stop installing) |
| Certificate | One `.cer`, subject equal to the publisher, for code signing, the same one found in the package's signature |

**Not checked:** the signature's hashes (CI's `signtool verify` does that) or anything that needs a console.

## What the code calls

```bash
node xbox/validate/validate-package.mjs --source xbox/Veyrmarch --game web/src
```

Fails when the shell calls something whose capability is not declared, and **fails when anything needs the microphone** unless the
shell both declares it and grants the page's request. A package is also refused if its own files use or declare it.

The scripts are parsed (with the TypeScript under `web/`, so run `npm ci` there first). Direct use, casts, destructuring,
literal computed names and `in` checks are read; an alias, a computed name, a hand-over of `navigator` or code built from text is
printed as `NOT CHECKED` and counted in the last line. So are unmapped APIs and, in the shell, reflection and native calls.

**npm packages.** With `--game`, the imports are followed from `main.tsx` and the workers into `web/node_modules`, and files of the
game outside the folder are read too. A microphone need fails as above. `eval`, `new Function`, other `navigator` use and imports
that cannot be followed are printed per package with a count. It reads whole files the game imports, including parts the build
may drop, so a finding says the code is there, not that it runs.

**The page.** `--game web/src` also reads `web/index.html` and `web/public` (scripts, inline scripts, event handlers, frames given
the microphone, markup in SVG). A run-time load is quiet only when it names a script that was read; a computed address, another
host or a missing file is printed as not judged.

**WebAssembly and `dist/`** are listed, not read, and never fail the check. Each `.wasm` named or found is a line; so is each
script, page and module in `web/dist` that is not an unchanged copy from `public/`, grouped by extension and folder; a file that
mentions the microphone keeps its own line. Add `--list` to name every file. The total on the last line counts files, not lines.
Run `npm run build` first; a missing or old `dist/` is said.

Not covered: what is inside anything listed as not checked, and whatever version the live site is serving.

## Game classification

A sideloaded UWP package cannot declare itself a game; no manifest setting for it is documented. It is chosen on the
console, so the only check is after launch: the report's memory limit is over 3 GB (a Game gets 5 GB, an app 1 GB).
`--report` also fails if the game is drawn in software or Xbox mode is off.

## Certificate handling

- CI makes a certificate per build and deletes the private key; only the public `.cer` ships. No signing secret is stored.
- A new certificate with the same publisher name should still update the app. CI's update test for this has not run yet, and no console has tried it.
- The Xbox is not expected to need the `.cer` (community install guides have no such step; Microsoft does not say either way).
- On a Windows PC only: installing needs the `.cer` in **Trusted People**. Do not add it anywhere else.
