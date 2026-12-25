# Release checklist: from build run to Ready to Install

A package goes into Drive only when **every** gate passes. If one fails, upload nothing and record why.

## Gates

Set `RUN` to the run id from the address of the `xbox` run.

```bash
RUN=51785429977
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

1. Move whatever is in **Ready to Install** (except the blank template) to **Previous Versions**.
2. Upload every file from `ship`, unchanged, plus the filled-in version info, named `Version info 0.1.N.0`.
3. Change no sharing settings.
4. Read the folder back: same file names and sizes.

## Install verification (on the console)

- [ ] iPhone holds the `.msix` and every `Microsoft.` file
- [ ] Device Portal reports the install succeeded (record any error code)
- [ ] App type set to Game before first launch
- [ ] It starts; report box says GPU; shell memory limit about 5000 MB
- [ ] `renderer.json` saved: Device Portal, File explorer, LocalAppData, `Veyrmarch.Shell_…`, LocalState
- [ ] `node validate-package.mjs --report renderer.json` passes
- [ ] First launch checklist done (`xbox/docs/FIRST_LAUNCH_CHECKLIST.md`, same branch as the validator)
- [ ] Results written into the version info

Passing gates 1 to 6 means the package is well formed and starts on Windows. It does not mean it works on an Xbox.

## Build history, 25 December 2026

| Run | Id | Branch, commit | Result | Why |
| --- | --- | --- | --- | --- |
| 1 | 51780326472 | xbox-dev-shell `daf67276` | failure | APPX1618: logo PNGs were Git LFS pointers |
| 4 | 51782499190 | eager-ritchie `77be8939` | cancelled | Signed artifact made; install step hit a PowerShell 7 module error; superseded by run 5 |
| 5 | 51785429977 | eager-ritchie `d4ffea10` | failure | Contents check: `Properties\Default.rd.xml is missing` from the package; no artifact |
| 6 | 51785871867 | eager-ritchie `8165b2c2` | success | All gates passed; uploaded to Ready to Install ([version info](versions/0.1.6.0.md)) |

Run 4's artifact (0.1.4.0) passed the validator 24/24 and matched its digest. **It was not uploaded:** gate 1 failed,
and the next commit changed a build setting it was made without.

## Open decisions (not made here)

- **Which shell ships.** `claude/xbox-dev-shell` (has a `--bridge 1` controller test; logo blocker unfixed) or
  `claude/eager-ritchie-ur8szf` (logos fixed; opens `?platform=xbox`, which the planning review advises against).
- **Signing.** The pipeline branch makes a new certificate per build and deletes the private key. Its notes and the
  validation branch say an update still installs because the name and publisher match. The planning review (Notion,
  GB-XBOX-3, blocker B2) says to keep one certificate or an update may fail. Neither has been tried on a console.
  A kept certificate means storing a private key somewhere secret, never in the repository or Drive.
