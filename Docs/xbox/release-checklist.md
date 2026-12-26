# Release checklist: from build run to Ready to Install

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

A package goes into Drive only when **every** gate passes. If one fails, upload nothing and record why.

## Gates

Set `RUN` to the run id from the address of the `xbox` run. Use a new run, never a re-run of an old one.

```bash
RUN=RUN_ID
gh api repos/rj2cm24wg9-jpg/veyr/actions/runs/$RUN --jq '[.name,.run_number,.head_branch,.head_sha,.conclusion]|@tsv'
gh api repos/rj2cm24wg9-jpg/veyr/actions/runs/$RUN/artifacts --jq '.artifacts[]|[.id,.name,.digest]|@tsv'
```

- [ ] 1. Run conclusion is `success`: bridge tests, build, signing, contents check **and** install-and-start on Windows.
      An artifact can exist on a failed or cancelled run. It does not qualify.
- [ ] 2. It is the newest head of the shell branch chosen for release. A later push cancels a run in progress.
- [ ] 3. Download into an empty folder outside the repository. The zip's SHA-256 equals the artifact `digest`.

```bash
gh api repos/rj2cm24wg9-jpg/veyr/actions/artifacts/ARTIFACT_ID/zip > veyrmarch.zip
sha256sum veyrmarch.zip
unzip -q veyrmarch.zip -d ship
```

- [ ] 4. Package validator passes (exit 0). It is `xbox/validate/validate-package.mjs` on
      `claude/affectionate-dirac-55qgkx` (checked at `f07cf5e4`). Read any change to it before running it.

```bash
git show origin/claude/affectionate-dirac-55qgkx:xbox/validate/validate-package.mjs > validate-package.mjs
node validate-package.mjs ship
```

- [ ] 5. Record the file hashes and certificate thumbprint in a copy of `version-info-template.md`.

```bash
(cd ship && sha256sum * && stat -c '%s %n' *)
openssl x509 -inform der -in ship/*.cer -noout -fingerprint -sha1 -subject -enddate
```

- [ ] 6. No `.pfx`, `.pvk`, `.p12`, `.key`, `.pem`, `.snk` or `.env` anywhere in the folder.

## Upload

Only after Charlie approves this package. Moving 0.1.6.0 deletes nothing: all its files stay together for rollback.

1. Move **only the old browser-app files** (0.1.x) from **Ready to Install** to **Previous Versions**, including those in a
   subfolder. **Never move, rename or trash a Godot file or folder (0.2.x)**: the Godot packaging session (lane 6) is the
   only one that uploads or changes those. The 0.1.6.0 package files are in one the owner made, "Veyrmarch Xbox "; the connector can move the
   files but not remove that folder, so ask the owner to.
2. Upload every file from `ship`, unchanged, plus the filled-in version info, named `Version info 0.1.N.0.txt`, not converted
   to a Google Doc.
3. Change no sharing settings.
4. Run the release audit (`release-audit.md`) against the new version record. It must end **PASS**.

## Certificate expiry

0.1.6.0's signing certificate expires on 25 Dec 2029 12:40 UTC (`versions/0.1.6.0.md`; the workflow makes it for three
years and sets no timestamp server). The release audit fails a record whose certificate has expired and notes one with
under 90 days left.

## Moving to a new version

In this order. The tests fail from step 1 until step 3 is done.

1. Add `versions/0.1.N.0.md`, filled in from `version-info-template.md` with hashes from the new build.
2. In `README.md`, `install-iphone.md`, `update-reinstall.md` and `troubleshooting.md`, change the version, file
   names, build commit, certificate thumbprint and expiry date. Replace `drive-upload/post-install-<version>.md` with
   one for the new version and change its name in `audit.test.mjs`.
3. Run `node tools/xbox-release-audit/drive-text.mjs`, then the tests.
4. Upload (above), then run the audit against the new record.
5. Replace any Drive guide whose text changed (`drive-upload/README.md` has the steps; its old-copy IDs are for the first
   replacement, so look them up again).

## Install verification (on the console)

- [ ] iPhone holds the `.msix` and every `Microsoft.` file
- [ ] Device Portal reports the install succeeded (record any error code)
- [ ] App type set to Game before first launch
- [ ] It starts; report box says GPU; shell memory limit about 5000 MB
- [ ] `renderer.json` saved: Device Portal, File explorer, LocalAppData, `Veyrmarch.Shell_…`, LocalState
- [ ] `node validate-package.mjs --report renderer.json` passes
- [ ] First launch checklist done (`xbox/docs/FIRST_LAUNCH_CHECKLIST.md`, same branch as the validator)
- [ ] Results recorded with `install-result-template.md` (never in the version record)

Passing gates 1 to 6 means the package is well formed and starts on Windows. It does not mean it works on an Xbox.

## Console result intake

One entry per install attempt. A blank or "didn't check" answer stays **unknown**; it is never a pass.

### What to send

1. **Photo of the report box** once a world has loaded (after about a minute in Hearthfen).
2. **`renderer.json`**: Device Portal, File explorer, LocalAppData, `Veyrmarch.Shell_…`, LocalState.
3. Photos of any error, with its code.

Leave the box on screen until the world has loaded. The app writes `renderer.json` only while the box is showing
(about every 5 seconds), so hiding it early leaves a title-screen reading. Holding both sticks for 1.5 seconds hides or
shows it. Never send the player key or the Device Portal password.

### Reading the evidence

| Item | Pass | Fail | If it fails |
| --- | --- | --- | --- |
| Drawing (`verdict`) | `GPU` | `SOFTWARE` or `NO WEBGL2` | Send photo and `renderer.json`. `SOFTWARE`: carry on and record whether a world loads. `NO WEBGL2`: stop. `UNKNOWN`: send `renderer` text and frame rate |
| Loading | Title screen appears **and** a world can be walked in | Stuck, blank or closed | Record the last percentage or message, and how long you waited |
| Xbox mode (`platform`) | `xbox` | empty or other | Empty in a reading taken during loading proves nothing: read it again in the world |
| Game, not app (`memory.limit`) | 3072 MB or more (about 5000 expected) | about 1000 MB | Set App type to Game, restart the app, read again |

Then run the check on the file, with the validator from gate 4:

```bash
node validate-package.mjs --report renderer.json
```

### Install, update and saves

- **First install:** succeeded / failed (code).
- **Update** (only when a newer package is installed over this one, without uninstalling): succeeded / refused (code) /
  not tried. If refused, do not uninstall. This is the test of the new-certificate-per-build question.
- **Saves before an update:** note what exists (Single Player world and something gathered in it; online character
  name) and keep a copy of the player key.
- **Retention**, each kept / lost / not tried: after quitting the app, after restarting the console, after an update.
  Answer for Single Player and online separately: they are stored differently.

### Entry to fill in

Copy `install-result-template.md` to `results/<version>-attempt-<n>.md`.

## Build history, 25 December 2026

| Run | Id | Branch, commit | Result | Why |
| --- | --- | --- | --- | --- |
| 1 | 51780326472 | xbox-dev-shell `daf67276` | failure | APPX1618: logo PNGs were Git LFS pointers |
| 4 | 51782499190 | eager-ritchie `77be8939` | cancelled | Signed artifact made; install step hit a PowerShell 7 module error; superseded by run 5 |
| 5 | 51785429977 | eager-ritchie `d4ffea10` | failure | Contents check: `Properties\Default.rd.xml is missing` from the package; no artifact |
| 6 | 51785871867 | eager-ritchie `8165b2c2` | success | All gates passed; uploaded to Ready to Install ([version info](versions/0.1.6.0.md)) |

Ready to Install was read back after upload (25 December, about 12:47 UTC): all eight package files downloaded and matched
the SHA-256 values in the version info, and each was visible to the owner account only.

Run 4's artifact (0.1.4.0) passed the validator 24/24 and matched its digest. **It was not uploaded:** gate 1 failed,
and the next commit changed a build setting it was made without.

## Open decisions (not made here)

- **Which shell ships.** `claude/xbox-dev-shell` (has a `--bridge 1` controller test; logo blocker unfixed) or
  `claude/eager-ritchie-ur8szf` (logos fixed; opens `?platform=xbox`, which the planning review advises against).
- **Signing.** The pipeline branch makes a new certificate per build and deletes the private key. Its notes and the
  validation branch say an update still installs because the name and publisher match. The planning review (Notion,
  GB-XBOX-3, blocker B2) says to keep one certificate or an update may fail. Neither has been tried on a console.
  A kept certificate means storing a private key somewhere secret, never in the repository or Drive.
