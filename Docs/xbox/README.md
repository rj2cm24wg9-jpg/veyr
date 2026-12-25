# Veyrmarch Xbox guides

For installing the Developer Mode package on a home Xbox from an iPhone. Written 25 December 2026.

**Status: no package is ready to install yet, and none of these steps has been run on a real console.**
The package is built by the `xbox` GitHub workflow from the `xbox/` folder, which is not on this branch
(it is on `claude/eager-ritchie-ur8szf`, with real logo files, and on `claude/xbox-dev-shell`, without that fix).
Package checks are on `claude/affectionate-dirac-55qgkx`. Which shell ships is not decided.

## Drive layout

    Veyrmarch/
      Xbox Development/
        Ready to Install/    the one current package, and its version info
        Previous Versions/   older packages, moved here when a new one arrives
        Guides/              these documents

Keep the folders private. A package folder holds the `.msix`, every `Microsoft.` dependency file, the public
`.cer`, `INSTALL.txt` and a filled-in copy of the version info. **Never put a private key there**
(`.pfx`, `.pvk`, `.p12`, `.key`, `.snk`), nor a password, player key or `.env` file.

## Read in this order

1. Device Portal guide (`device-portal.md`): once, to prepare the console.
2. iPhone install guide (`install-iphone.md`)
3. Controller guide (`controller.md`)
4. Update and reinstall (`update-reinstall.md`)
5. Troubleshooting (`troubleshooting.md`)

For each package, follow `release-checklist.md` and fill in a copy of `version-info-template.md`.
