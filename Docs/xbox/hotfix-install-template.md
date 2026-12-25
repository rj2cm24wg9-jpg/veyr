# Hotfix: install or update instructions (TEMPLATE, do not install from this)

Fill in every blank and delete the path that does not apply. 0.1.6.0 stays in Ready to Install, untouched.

Fix: ________  Live web commit: ________  Deployed (UTC): ________  Package: none / 0.1.N.0

## First, on 0.1.6.0 (no install)

1. Xbox: **Dev Home**, highlight Veyrmarch, **View**, **View details**: **App type** must be **Game**. If it was App,
   change it, close Veyrmarch and start it again before anything else.
2. Photograph the box at the top of the screen (GPU / SOFTWARE, frames a second, memory).
3. Open <https://veyrmarch.vercel.app> in **Edge on the Xbox**. Say whether it is slow there too.

## Path A: web fix only (no new package)

1. Quit Veyrmarch fully (**Menu** button on its tile, **Quit**), then start it.
2. Test (below). Nothing is installed, so saves are not touched.

## Path B: new package 0.1.N.0 (higher than 0.1.6.0)

1. Keep 0.1.6.0 installed. **Do not uninstall it.**
2. Save the new `Veyrmarch_0.1.N.0_x64.msix` and every `Microsoft.` file to the iPhone.
3. Device Portal, **My games & apps**, **Add**: the `.msix`, then all `Microsoft.` files. Add no certificate.
4. If it is refused, copy the message and code and stop. 0.1.6.0 is still there.
5. Check App type is **Game**, start it, and confirm the version shown is 0.1.N.0.

New certificate expires: ________. After that do not try to install it, and do not change the console's clock.

## Going back

After a web fix: the web release is rolled back on the server; nothing to do on the Xbox.
After a new package: going down to 0.1.6.0 is likely to need an uninstall, which **deletes the package's saves**. Ask
first. The 0.1.6.0 files are kept in Drive for this.

## Test and send back

- [ ] Title menu answers the controller within a second
- [ ] **Play** or Single Player enters a world in under two minutes. If not, say what is on screen and for how long
- [ ] Walk in Hearthfen for a minute: photograph the box
- [ ] `renderer.json` (Device Portal, **File explorer**, **LocalAppData**, `Veyrmarch.Shell_…`, **LocalState**)

It is fixed only when the person at the Xbox says so.
