# Install from an iPhone (Safari)

> **This page is for the old browser app (0.1.x) only.** The main game is now **Veyrmarch Godot** (0.2.x). It is a separate
> app with its own saves, and has its own install, rollback and known-issues pages beside it in Ready to Install: follow
> those, not this page. Installing it does not update or remove the browser app. Keep both.

For the first install of 0.1.6.0, follow `README.md`. This page is for later packages.

You need: the Xbox in Developer Mode with someone signed in and Device Portal on (Device Portal guide), and the
iPhone on the **same Wi-Fi**. These steps have not yet been run on an iPhone or a console.

The 0.1.6.0 signing certificate expires on **25 Dec 2029 12:40 UTC**. After that do not try to install it, and do not
change the console's clock to get round it.
For a later package, the same applies to the expiry date in its version info.

## 1. Get the files onto the iPhone

From Drive, when a package is in **Veyrmarch / Xbox Development / Ready to Install**: save **every** file there,
including any in a subfolder, to the Files app (in the Drive app, the file's menu, **Open in**, **Save to Files**).
Do not tap the `.msix` or `.appx` files to open them.

Or from GitHub:

1. Sign in to github.com in Safari.
2. Open <https://github.com/rj2cm24wg9-jpg/veyr/actions/workflows/xbox.yml> and tap the newest run with a green
   tick. If the page looks cut off, tap **aA**, then **Request Desktop Website**.
3. Under **Artifacts**, tap **Veyrmarch-Xbox-0.1.N.0**.
4. In **Files**, Downloads, tap the `.zip`. It becomes a folder.

You should have:

- `Veyrmarch_0.1.N.0_x64.msix`: the game
- several files starting `Microsoft.`: what it needs
- a `.cer` file: for a Windows PC only; the Xbox should not ask for it. If an install complains about a certificate,
  stop and report it; add nothing

## 2. Install

1. In Safari, type the Xbox's address from Dev Home, with `https://`.
2. Safari warns that the connection is not private, because the Xbox made its own certificate. **Only for that
   address on your own Wi-Fi:** **Show Details**, **visit this website**. Sign in.
3. On **My games & apps**, tap **Add**.
4. Choose `Veyrmarch_0.1.N.0_x64.msix`, then **Next**.
5. Add **every** file starting `Microsoft.` as a dependency, then **Start**. Wait until it says it is done.

If Safari shows the files greyed out, do this part in a browser on any computer on the same Wi-Fi.

## 3. Make it a Game, before the first launch

As an app it gets 1 GB of memory and part of the graphics chip; as a game, 5 GB. Either:

- Device Portal, **Settings**, tick **Treat UWP apps as games by default**; or
- Dev Home, highlight Veyrmarch, press **View**, **View details**, set **App type** to **Game**.

Close Veyrmarch if it is open, then start it.

## 4. First launch

A box appears at the top saying what is drawing the game:

| It says | It means |
| --- | --- |
| GPU | The graphics chip is drawing. This is what we want |
| SOFTWARE | The processor is drawing. Send a photo, carry on, and say whether a world loads |
| NO WEBGL2 | The game cannot draw. Send a photo |
| UNKNOWN | The browser will not name the chip. Send a photo |
| NOT RUNNING AS A GAME | Go back to step 3 |

Photograph the box on the title screen and again after a minute in Hearthfen. **Hold both sticks in for 1.5
seconds** to hide it; the same brings it back. Keep it up until a world has loaded, then record the result
under "Console result intake" in `release-checklist.md`.
