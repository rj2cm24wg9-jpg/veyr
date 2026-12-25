# Install from iPhone Safari

`xbox/INSTALL.md` (on the pipeline branch, shipped as `INSTALL.txt`) is the player's copy. This adds what to check around it.
Microsoft does not document Safari or the exact button names on the console's pages: if a screen differs, photograph it.

## Before

- [ ] Xbox in Developer Mode, a user signed in, iPhone on the same Wi-Fi. No VPN or iCloud Private Relay.
- [ ] Never forward port 11443 or expose Device Portal to the internet. The portal password goes to nobody.
- [ ] If a Veyrmarch with a Single Player save is installed: **update over it, do not uninstall**.

## Steps

1. **Download.** Safari, signed in to GitHub: the repository's **Actions** > **xbox** > newest green run >
   **Artifacts** > `Veyrmarch-Xbox-…`. Files app > Downloads > tap the zip once to unpack.
2. **Portal on.** Xbox: **Dev Home** > **Remote Access Settings** > **Enable Xbox Device Portal** > set username and password.
3. **Open it.** Safari: the address Dev Home shows, `https://<console>:11443`. Accept the certificate warning
   (**Show Details** > **visit this website**) for that address only. Sign in.
4. **Add.** **My games & apps** > **Add** > choose `Veyrmarch_…_x64.msix` > **Next** > add all five `Microsoft.*` files
   (two VCLibs, one of them ending `.Desktop`; NET.Native Framework; NET.Native Runtime; UI.Xaml) > **Start**. Do not add the `.cer`.
5. **Set it as a Game**, before first launch: Dev Home > highlight Veyrmarch > View button > **View details** >
   **App type: Game**. Or in Device Portal **Settings**: **Treat UWP apps as games by default**.
6. **Launch**, then work through the [checklist](FIRST_LAUNCH_CHECKLIST.md).

## Getting the report off the console

Device Portal > **File explorer** > **LocalAppData** > `Veyrmarch.Shell_…` > **LocalState** > `renderer.json`.
