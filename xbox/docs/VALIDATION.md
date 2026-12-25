# Package validation

Unzip the CI download, then, with Node 22:

```bash
node xbox/validate/validate-package.mjs path/to/Veyrmarch-Xbox-0.1.N.0
```

Exit code 0 means every check passed. After the first launch, download `LocalState/renderer.json` ([how](DEVICE_PORTAL.md)) and run:

```bash
node xbox/validate/validate-package.mjs --report renderer.json
```

Tests (need `openssl`): `node --test xbox/validate/validate-package.test.mjs`

## What is checked

| Area | Must be |
| --- | --- |
| Identity | `Veyrmarch.Shell`, publisher `CN=Veyrmarch` (change either and the console installs a second app, without the saves), four-part version |
| Architecture | x64; `Windows.Universal` or `Windows.Xbox` |
| Capabilities | `internetClient` only: no restricted (`rescap`) or device capability |
| Contents | `Veyrmarch.exe`, `resources.pri`, both bridge scripts, real PNGs (not LFS pointers) |
| Dependencies | Every `PackageDependency` is in the folder, x64 or neutral, at least `MinVersion` |
| Secrets | No `.pfx`, `.key`, `.pem`, `.snk` or `.env`; no service key, secret key, signed token or private key in any file of the app (8-bit and UTF-16) |
| Certificate | One `.cer`, subject equal to the publisher, for code signing, in date, the same one found in the package's signature |

**Not checked:** the signature's hashes (CI's `signtool verify` does that) or anything that needs a console.

## Game classification

A sideloaded UWP package cannot declare itself a game; no manifest setting for it is documented. It is chosen on the
console, so the only check is after launch: the report's memory limit is over 3 GB (a Game gets 5 GB, an app 1 GB).
`--report` also fails if the game is drawn in software or Xbox mode is off.

## Certificate handling

- CI makes a certificate per build and deletes the private key; only the public `.cer` ships. No signing secret is stored.
- A new certificate with the same publisher name still updates the app.
- The Xbox is not expected to need the `.cer` (community install guides have no such step; Microsoft does not say either way).
- On a Windows PC only: installing needs the `.cer` in **Trusted People**. Do not add it anywhere else.
