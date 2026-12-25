# First-launch failure triage

Find the row, do the one thing, send what it asks. **Do not uninstall** to fix anything: Single Player worlds would be lost.

## Always send

1. Console model, package version (`0.1.6.0`), and the step of [DEVICE_PORTAL.md](DEVICE_PORTAL.md) you were on.
2. A photo of the whole screen or message, with any code readable.
3. Whether this was a first install or over an older Veyrmarch.

**Never send** the Device Portal password or your player key, and keep both out of photos.

## Device Portal (before the install)

| Seen | Likely cause | Do | Also send |
| --- | --- | --- | --- |
| Page will not load | Different network, VPN or Private Relay, console asleep, wrong address | Same Wi-Fi, `https://` and port from Dev Home, VPN off | The address in Dev Home, the Safari error |
| Certificate warning | Normal: the console made its own | Show Details > visit this website, for that address only | Nothing |
| Sign-in refused | Portal username or password | Set new ones in Dev Home | Nothing |
| Files greyed out | The zip is still packed, or Safari's file picker | Unzip in Files; else use a computer on the same Wi-Fi | Which files were greyed |
| Upload stops | iPhone slept or Safari went to the back | Keep it unlocked and in front | Which file it was on |
| Refused at the first file | The `.zip` or `.cer` was chosen | Unzip first; choose `Veyrmarch_…_x64.msix` in **Add**. The Xbox does not need the `.cer` | Which file you chose |
| Two `Veyrmarch_…msix` files to choose from | An older download, or the same one twice | Choose the higher version number, from a freshly unzipped folder; take the `Microsoft.` files from that same folder | The names of both |
| Only a folder where the files should be | The zip was unzipped twice, or into its own folder | Open the folder; the files are inside | Nothing |
| Says done, but no Veyrmarch in the list | A `Microsoft.` file was probably chosen as the app | **Add** again, choosing `Veyrmarch_…_x64.msix` first, then the five `Microsoft.` files. Uninstall nothing | A photo of the list |

## Install (APPX errors)

The meanings are [Microsoft's for Windows](https://learn.microsoft.com/en-us/windows/win32/appxpkg/troubleshooting); none has been seen on a console yet. Send the code exactly, and the list of files you added.

| Code | Likely cause | Do |
| --- | --- | --- |
| `0x80073CF3` | A dependency missing or wrong: often only one of the two VCLibs files was added | Add all five `Microsoft.*` files in one Add |
| `0x80073CFB` | Same version already there with different contents | Stop. It needs a newer build |
| `0x80073D06` | A newer version is already there | Stop: do not uninstall to force the older one. Keep playing the installed one and send its version |
| `0x80073CFD` | Console system older than the package needs | Update the console, retry. Send the console's OS version |
| `0x80073CFF` | Sideloading not allowed | Check the console is in Developer Mode |
| `0x800B0100`, `0x800B0109` | The console does not accept the signature, or the download is damaged | Download again, retry once. If it repeats over an older install, say so: the certificate changes each build |
| `0x80080204` | Invalid manifest: a build fault | Stop |
| `0x80073CF6`, `0x80073CF9` | Registration or general failure, sometimes space | Restart the console, check free space, retry once |

## Launch

| Seen | Likely cause | Do | Also send |
| --- | --- | --- | --- |
| "Running … as an app, not as a game" | App type not set | Set **Game**, close fully, start again | Photo of the app-type screen if it says Game already |
| Closes at once or during loading | Memory (app type), a dependency, parental controls, or a shell fault | Confirm Game and all five files | When it closed; the app's crash dump from Device Portal if one is listed |
| "The game's window could not be opened" | WebView2 did not start on this console | Update the console, press A | The full message (it carries the reason) |
| "Could not be reached" | No route to veyrmarch.vercel.app | Check the console's network, press A | The code in brackets; does Edge on the console open the site? |
| "The game stopped" | The page's process ended, often memory | Press A once | What you were doing, how long in |
| Black or stuck loading screen | Slow network, or the page failed | Wait two minutes, restart once | How far the bar got; does Edge load it? |
| Controller does nothing | Window lost focus, or the bridge did not load | Open and close the Xbox guide; reconnect the pad | Whether A works on the app's own screens |

## Graphics: the report box

Send a photo of the box (title screen, and after a minute in Hearthfen) and `renderer.json` for every row except the first.

| Box says | Likely meaning | Do |
| --- | --- | --- |
| **GPU**, smooth | Working | Carry on with the [checklist](FIRST_LAUNCH_CHECKLIST.md) |
| **GPU**, slow or stuttering | Right chip, too much work | Check it is a Game. Note the console set in Settings |
| **SOFTWARE** | The processor is drawing: not a Game, an old console system, or WebView2 has no graphics chip here | Confirm Game, restart once. If still SOFTWARE, stop, open the same place in the console's Edge and say whether that is smooth |
| **UNKNOWN** | The renderer's name is hidden | Judge by frames a second |
| **NO WEBGL2** | The game cannot draw | As SOFTWARE |
| No box | Already put away, or the report did not start | Hold both sticks in for 1.5 s. Still none: say so |

The pipeline's `xbox/RELEASE.md` holds the frame-rate limits and what each answer decides for the next build.

## No renderer.json

It is written only while the box is on screen. In order:

1. Show the box (both sticks, 1.5 s), wait ten seconds, then look again in **LocalAppData** > `Veyrmarch.Shell_…` > **LocalState**.
2. Box shows but there is no file: send the photo of the box, which holds the same numbers.
3. No box: the page or the report script did not load. Send the launch row's details.

With the file: `node xbox/validate/validate-package.mjs --report renderer.json` (add `--version` for a build newer than the one in
`installed.json`). "Xbox mode is on" can fail if the file was written during loading: wait a minute in the game and download it again.
