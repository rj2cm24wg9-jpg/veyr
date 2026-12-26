# Updating over 0.1.6.0: signing and identity risk

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

No newer package of this app exists. A Godot package (0.2.x) is **not** an update to it. Nothing here has been tried on a console.

## What decides whether it is an update

| Item | 0.1.6.0 | A newer package | Consequence |
| --- | --- | --- | --- |
| Name | `Veyrmarch.Shell` | must be the same | Otherwise a second app with empty saves |
| Publisher | `CN=Veyrmarch` | must be the same, letter case too | Same |
| Version | 0.1.6.0 | must be higher | A lower one is refused by default |
| Certificate | one per build, key thrown away | **always different** | See below |

Microsoft's [package identity](https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/package-identity-overview)
page derives the package family from name and publisher only, and its
[update page](https://learn.microsoft.com/en-us/windows/msix/app-package-updates) says updates happen within one family
and need a higher version by default. **Neither page says anything about a changed certificate with the same subject,
and nothing was found for Xbox.** So an in-place update is expected, not established.

**Never re-run an old build.** The version is `0.1.<run number>.0` and a re-run keeps the run number: run 6 again would
make a second 0.1.6.0 with other contents and another certificate. Always start a new run.

## Update in place, or uninstall

| | In place | Uninstall, then install |
| --- | --- | --- |
| App settings, player key, **Single Player** worlds | expected to stay | **deleted** |
| **Play** characters | on the server | need the player key again |

**Save to file** is untested inside this app, so do not count on it. 0.1.6.0 was reported unable to enter a world, so it
may hold no Single Player world; that has to be confirmed by the person at the Xbox, not assumed.

## Dry run, before anything is uploaded (no build, no console)

- [ ] `node tools/xbox-release-audit/update-check.mjs <new .msix>` exits 0: name, publisher, architecture, higher
      version, matching file name
- [ ] New version record with new checksums, thumbprint and expiry; `audit.mjs` run on it
- [ ] Every `Microsoft.` file of the **new** build is with it
- [ ] 0.1.6.0 files and `versions/0.1.6.0.md` unchanged

The check reads the manifest only. It does not check the signature (the Xbox build does) and cannot predict the console.

## On the console, once Charlie approves a package

1. Keep 0.1.6.0 installed. Fill in `hotfix-capture.md` sections 1 to 4 if not done. Copy the player key, if any, somewhere private.
2. Say whether any Single Player world was ever entered in the app.
3. Quit Veyrmarch. Device Portal, **My games & apps**: note the version shown.
4. **Add** the new `.msix` with all the `Microsoft.` files. Do not add the `.cer`.
5. **Refused:** photograph the message and code, check 0.1.6.0 still starts, and stop.
6. **Accepted:** there must be **one** Veyrmarch in the list, showing the new version. Two means the identity changed: stop.
7. App type **Game**. Start it: the box appears by itself and says the new shell version.
8. Check the player key is still in **Settings**. If it is gone, say so before doing anything else.
9. Capture again, then test.

Uninstalling happens only if Charlie says yes after step 5, knowing it deletes the app's saves.

## Keeping the way back

- The 0.1.6.0 files stay in Ready to Install until Charlie approves a newer package. They then move together to
  Previous Versions, so the two sets cannot be mixed up. Nothing is deleted.
- Putting 0.1.6.0 back over a newer version is a downgrade: expect to have to uninstall first, losing saves made since.
  Whether Device Portal offers any way round that is unknown.
- 0.1.6.0's certificate expires 25 Dec 2029 12:40 UTC.
