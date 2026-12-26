# Release audit: is Ready to Install still what was recorded?

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

Run it before installing, and after anything new goes into the folder. It only reads. It checks the file list, sizes,
SHA-256, the certificate thumbprint and who can see the files. It does not check that the package works on an Xbox,
and does not replace the gates in `release-checklist.md`.

## The easy way: ask a Claude session with the Drive connector

> Run the release audit in Docs/xbox/release-audit.md on Ready to Install. Read only: change nothing in Drive.

The session lists the folder (every page), reads the sharing of the folder and each file, downloads each file, writes
`listing.json`, and runs the command below. Keep `listing.json` and the downloads outside the repository.

## On a computer (Node 22 or later)

1. In Drive, download the **Ready to Install** folder and unzip it.
2. From the repository:

```bash
node tools/xbox-release-audit/audit.mjs --record Docs/xbox/versions/0.1.6.0.md --files "PATH/TO/Ready to Install"
```

This checks the files but cannot see sharing, so it ends **INCOMPLETE**. Then check sharing by hand (below).

## From the iPhone only

The files cannot be hashed there, so this is a partial check, not a pass:

- [ ] The folder holds the files listed in the version record and `Version info 0.1.6.0.txt` (the blank template may be
      there too), some possibly in a subfolder. Nothing else, and no name twice
- [ ] Each size matches the record (Drive rounds sizes, so this is approximate)

## Sharing by hand

In Drive, open **Share** on the folder and on **every** file: only you are listed, and general access is
**Restricted**.

## The result

| Verdict | Exit code | Meaning | Do |
| --- | --- | --- | --- |
| **PASS** | 0 | Everything matches and is owner-only | Go on to the install |
| **FAIL** | 1 | Something differs, is missing, extra or shared | Do not install. Follow the "What to do" line |
| **INCOMPLETE** | 2 | Something could not be checked | Not a pass. Check the `??` lines |

## `listing.json`

```json
{ "complete": true,
  "folder": { "permissions": [ { "role": "owner", "type": "user", "emailAddress": "…" } ] },
  "files": [ { "name": "…", "size": "123", "permissions": [ { "role": "owner", "type": "user" } ] } ] }
```

`complete` is true only when no further page of results remains. The permissions are as Drive returns them.
`--owner you@example.com` also requires that the single owner is that account.

A subfolder is an entry with `"type": "folder"` (its sharing is checked too), and a file inside it carries
`"in": "<subfolder name>"`. `complete` then means every subfolder was listed as well.

## What it says about common changes

| Change | Result |
| --- | --- |
| Files gathered into a subfolder (handy for picking them on a phone) | **PASS**, with a `note` |
| A file renamed (for example gained `.zip`) | **FAIL**, naming the new name |
| Two copies of one file, or a file from another version | **FAIL** |
| Sharing not read, or returned empty | **INCOMPLETE** |
| Record saved with Windows line endings | Treated as the same record |
| Record says the run did not succeed, or names another version's package | **FAIL** or refused |
| A newer or older version's file is in the folder | **FAIL**, saying which way round it is |
| Godot files (0.2.x) are in the folder, as they are since 25 December | **FAIL**, because this record does not cover them. Leave them where they are. To check the browser app alone, use `--files` on its own subfolder plus its `.cer`, `INSTALL.txt` and version info |
| A new record repeats an older record's package or certificate SHA-256 | **FAIL** (compared with the other files in `versions/`) |
| The signing certificate has expired, or the record gives no readable date | **FAIL**, or **INCOMPLETE**; under 90 days left is a `note` |
| `--template <text of the Drive template>` shows missing fields | a `note`; the verdict is unchanged |

Tests: `node --test tools/xbox-release-audit/audit.test.mjs`

## Before offering a newer package

`node tools/xbox-release-audit/update-check.mjs <new .msix>` reads its manifest and says whether it can update 0.1.6.0.
See `update-over-0.1.6.0.md`.
