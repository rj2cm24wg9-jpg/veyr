# Hotfix decision: web fix or new package?

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

For 0.1.6.0 on Series X (main menu appears, not playable). **The cause is not established.** A web change
that may help is live (`safe-startup-release.md`) and has not been retested on the console. No new package of it exists or
is planned: new work goes into the Godot game.

## What a web fix can and cannot reach

The package loads `https://veyrmarch.vercel.app/?platform=xbox`; the game is not inside it. The shell's own code (full
screen page, controller bridge, report box, memory warning) is inside it. That source is on branch
`claude/eager-ritchie-ur8szf`, **not on `main`**. A web fix can only be tried on the console after it is deployed to
production: the shell opens no other address.

## Decide

Do the retest in `safe-startup-release.md`, then fill `hotfix-capture.md`. Take the first line that matches.

| Finding | Route |
| --- | --- |
| App type was **App**, and it plays after setting **Game** | No code change. Record it and retest |
| Box says **SOFTWARE** or **NO WEBGL2** in the app and **GPU** in Edge on the same Xbox | Shell or package |
| Edge on the same Xbox is also slow, stuck or will not enter a world | **Web** |
| Edge plays well, the app does not, box says **GPU**, App type **Game** | Not settled: shell suspected. A change in `web/` may still cure it |
| Edge was not tried, or the box was not captured | Not settled. Get the capture; do not build a package on a guess |

The test that settles the route is where the fix is made: only `web/**` changed means **web**; anything in `xbox/**`
means **package**.

## Web route (no new MSIX)

Gate and rollback criteria for the Safe Startup change: `safe-startup-release.md`.

- [ ] Fix on a branch, targeted tests, merge through the merge queue on core gates
- [ ] Production deploy is READY; write down the commit
- [ ] Xbox: quit Veyrmarch fully, start it. If only art or models changed, quit and start a second time: the first run
      can still show the kept copy
- [ ] Charlie runs the capture again
- [ ] If it is worse: undo **that change** (revert it through the merge queue), then quit and start again. The previous
      deployment may still contain it

## Package route

- [ ] Change starts from the shell's branch, and the Xbox build passes, install test included
- [ ] Version is higher than 0.1.6.0. The build sets it to `0.1.<run number>.0`; check the number it gave
- [ ] Identity unchanged: name `Veyrmarch.Shell`, publisher `CN=Veyrmarch`
- [ ] Capabilities unchanged: `internetClient` only. The shell refuses the microphone and the build rejects any other
      capability, so voice (#296, not used by the game) needs no package now. Adding it is Charlie's decision
- [ ] A new run, never a re-run; the dry run and console sequence in `update-over-0.1.6.0.md`
- [ ] **Signing is not the same certificate.** Every build makes a new one and throws its key away. The publisher name
      stays the same; an in-place update on a console has never been tried
- [ ] New checksums, new certificate thumbprint and expiry, new version record; audit passes
- [ ] 0.1.6.0 files and `versions/0.1.6.0.md` kept unchanged for rollback
- [ ] Charlie approves the upload; then fill `hotfix-install-template.md`
