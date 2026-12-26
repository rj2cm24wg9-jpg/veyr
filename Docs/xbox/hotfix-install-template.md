# Hotfix: install or update instructions

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

> **NOT READY. There is no new package of the browser app. Do not install anything from this page.**
> The web change needs no install: follow the retest in `safe-startup-release.md`.

Ready only when every blank is filled, the unused path is deleted and the line above is removed. Which path:
`hotfix-decision.md`. 0.1.6.0 stays in Ready to Install, untouched.

Fix: ________  Route: web / package  Live web commit: ________  Deployed (UTC): ________  Package: none / 0.1.N.0

## Path A: web fix (no new package)

1. Quit Veyrmarch fully (**Menu** button on its tile, **Quit**), then start it.
2. Test (below). Nothing is installed.

Going back: the change is undone on the server (`safe-startup-release.md`); then quit and start again. Nothing to remove on the Xbox.

## Path B: new package 0.1.N.0 (higher than 0.1.6.0)

1. Keep 0.1.6.0 installed. **Do not uninstall it.**
2. Save the new `Veyrmarch_0.1.N.0_x64.msix` and every `Microsoft.` file from the new build to the iPhone.
3. Device Portal, **My games & apps**, **Add**: the `.msix`, then all `Microsoft.` files. Add no certificate.
4. If it is refused, copy the message and code and stop. Do not uninstall to get past it.
5. Check App type is **Game**, start it, and confirm the box says shell 0.1.N.0.

New certificate expires: ________. After that do not try to install it, and do not change the console's clock.

Going back: putting 0.1.6.0 over a newer version is likely to need an uninstall, which **deletes the package's saves**.
Stop and ask first. The 0.1.6.0 files are kept in Drive for this.

## Test and send back

- [ ] Fill sections 2 to 4 of `hotfix-capture.md` again, so before and after can be compared
- [ ] The menu answers the controller and a world can be walked in

It is fixed only when the person at the Xbox says so.
