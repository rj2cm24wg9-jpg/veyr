# Start here: first install on Xbox Series X, from an iPhone

> **This page is for the old browser app (0.1.x) only.** The main game is now **Veyrmarch Godot** (0.2.x). It is a separate
> app with its own saves, and has its own install, rollback and known-issues pages beside it in Ready to Install: follow
> those, not this page. Installing it does not update or remove the browser app. Keep both.

Package **0.1.6.0** is in Drive, **Veyrmarch / Xbox Development / Ready to Install**. It passed the package checks and
started on a Windows build machine. **On a Series X it reaches the main menu but is not playable** (very slow, loads without end,
menu not responding; 25 December). Do not reinstall or uninstall it. **If it is already installed:** the game
itself has changed since, with nothing to install. Quit Veyrmarch fully (**Menu** button on its tile, **Quit**), start it,
and go to step 5. Whether that cures it is not known yet.

## Before you start

- [ ] Xbox in **Developer Mode** with someone signed in (`device-portal.md`, section 1). If anything asks for payment, stop.
- [ ] iPhone on the **same home Wi-Fi** as the Xbox, not mobile data. A VPN or iCloud Private Relay can stop it reaching
      the Xbox; whether to pause one is your choice, and turn it back on afterwards.
- [ ] About 20 MB free on the iPhone.
- [ ] If you already have an online character: copy its player key somewhere private (**Settings**, **Player key**).

The 0.1.6.0 signing certificate expires on **25 Dec 2029 12:40 UTC**. After that do not try to install it, and do not
change the console's clock to get round it. Report it: a new package is needed.

## 1. Get the files onto the iPhone

In Safari or the Drive app, signed in to the account that holds the folder, save these seven files to **Files**. Some
may be in a subfolder of Ready to Install:

| File | Choose it in |
| --- | --- |
| `Veyrmarch_0.1.6.0_x64.msix` | step 3, the app |
| `Microsoft.NET.Native.Framework.2.2.appx` | step 3, dependency |
| `Microsoft.NET.Native.Runtime.2.2.appx` | step 3, dependency |
| `Microsoft.UI.Xaml.2.8.appx` | step 3, dependency |
| `Microsoft.VCLibs.x64.14.00.appx` | step 3, dependency |
| `Microsoft.VCLibs.x64.14.00.Desktop.appx` | step 3, dependency |
| `INSTALL.txt` | reading only |

`INSTALL.txt` came with the package and is older than this page: where they differ, follow this page. It says saves stay
when a newer package is installed; that has not been tried.

Do not tap the `.msix` or `.appx` files to open them: they are zip files inside and must stay whole. Their names must
still end `.msix` or `.appx`. If one has gained `.zip`, rename it back.

**About the `.cer` file:** leave it. It is the public half of the signing certificate. The Xbox is not expected to need
it (that comes from community guides; Microsoft does not say). If an install complains about a certificate, stop and report it (error `0x800B0109`).

## 2. Open Device Portal

1. Xbox: **Dev Home**, **Remote Access Settings**, tick **Enable Xbox Device Portal**, set a new username and password.
2. iPhone: in Safari, type the address Dev Home shows, with `https://` (such as `https://192.168.1.50:11443`).
3. Safari says the connection is not private, because the Xbox made its own web certificate. This is not the signing
   certificate above. **For that address on your own Wi-Fi only:** **Show Details**, **visit this website**. Sign in.

Never forward the port or open Device Portal to the internet.

## 3. Install

1. **My games & apps**, **Add**.
2. Choose `Veyrmarch_0.1.6.0_x64.msix`, **Next**.
3. Add **all five** `Microsoft.` files as dependencies, **Start**. Wait until it says it is done.

If it fails, photograph the message **with its code**, copy its words exactly, and look it up in `troubleshooting.md`.
Add no certificate, change no setting and do not uninstall to get past it.
If Safari shows the files greyed out, use a browser on a computer on the same Wi-Fi.

## 4. Set it as a Game, before the first launch

Device Portal **Settings**: tick **Treat UWP apps as games by default**. Or in Dev Home: highlight Veyrmarch, **View**
button, **View details**, **App type: Game**. A game gets about 5 GB of memory; an app gets 1 GB.

## 5. First launch

A box at the top says what is drawing the game.

1. It should say **GPU**. **SOFTWARE** or **UNKNOWN**: photograph it and carry on; whether a world
   loads is what matters. **NO WEBGL2**: stop, photograph it, send it. **NOT RUNNING AS A GAME**: go back to step 4.
2. **Leave the box up.** Go into a world and walk around Hearthfen for a minute. The app saves `renderer.json` only
   while the box is showing.
3. Then hide it: hold both sticks in for 1.5 seconds (the same shows it again).

## 6. Photograph and send back

- [ ] The version Device Portal shows under **My games & apps** (it should be 0.1.6.0)
- [ ] The box on the title screen
- [ ] The box after a minute in Hearthfen (GPU, frames a second, slowest 1%, memory)
- [ ] Any error message, with its code
- [ ] `renderer.json`: Device Portal, **File explorer**, **LocalAppData**, `Veyrmarch.Shell_…`, **LocalState**

And say, in words:

- Console model and OS version, whether it was set to Game first, and whether the install worked first time
- Did the title screen appear? Did a world load? If stuck, at what percentage or message, and for how long?
- Picture to every edge? Sound? Every controller button? Does **B** ever close the game?
- Gather something, wait ten seconds, quit fully, start again: is it still there? After restarting the console?

**Never send your player key or the Device Portal password.** The full form is `install-result-template.md`.

## Other guides

| Guide | For |
| --- | --- |
| `device-portal.md` | Developer Mode and Device Portal in detail |
| `install-iphone.md` | Installing a later package, including from GitHub |
| `controller.md` | Buttons |
| `update-reinstall.md` | Before installing a second package, or uninstalling |
| `troubleshooting.md` | Errors and problems |
| `release-audit.md` | Checking the Drive folder against the version record |
| `install-result-template.md` | Recording what happened on the console |
| `release-checklist.md` | Checks a package must pass, and recording results |

## About this package and the Drive folder

Version record: `versions/0.1.6.0.md`. Built from `claude/eager-ritchie-ur8szf` at `8165b2c2`; which of the two shell
branches is kept long term is not decided. Keep the folders private. **Never put a private key there** (`.pfx`,
`.pvk`, `.p12`, `.key`, `.pem`, `.snk`), nor a password, player key or `.env` file. Some copies of these guides in
Drive are older than this one (`drive-copies.md`).
