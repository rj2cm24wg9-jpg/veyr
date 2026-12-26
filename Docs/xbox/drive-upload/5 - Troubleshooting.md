# Troubleshooting

> **This page is for the old browser app (0.1.x) only.** The main game is now **Veyrmarch Godot** (0.2.x). It is a separate
> app with its own saves, and has its own install, rollback and known-issues pages beside it in Ready to Install: follow
> those, not this page. Installing it does not update or remove the browser app. Keep both.

Before uninstalling anything, read "Back up before uninstalling" in Update and reinstall.

## If the install or the first launch fails

Find what you see, take the pictures, then do only the step in the last column. **Never, to get past a failure:**
uninstall or reset Veyrmarch (that deletes its saves), add a certificate, change a security or network setting, or
leave Developer Mode. Keep the player key, the Device Portal password and your network address out of pictures.

| What you see | Screenshot | Safe next step |
| --- | --- | --- |
| Device Portal will not open or sign in (before anything is installed) | Safari's message; Dev Home showing Remote Access, with the address cropped out | Check the iPhone is on the same Wi-Fi, type `https://` and the address Dev Home shows now. Say if a VPN or Private Relay is on |
| Certificate not trusted while installing (`0x800B0109`, or words like "root certificate") | The whole message with its code; the list of files you chose | Stop. Add nothing. Send the pictures. Safari's warning when opening Device Portal is a different thing and is expected |
| Version already installed (`0x80073CFB`, or `0x80073D06` for a higher one) | The message and code; My games & apps showing Veyrmarch and its version | Start the copy that is already there. Send both pictures and say which version you were adding |
| A dependency or package is missing (`0x80073CF3`, or "dependency", "framework") | The message with the name it asks for; the list of files you chose | Choose all five `Microsoft.` files in the same Add and try once more. If one is not on the iPhone, save it from Drive again |
| Install seems to hang | The progress screen, and the time you started | Wait ten minutes with the page open and the Xbox on. Then reload Device Portal and look in My games & apps. If it is not there, restart the console and try once more |
| App closes on launch | The last thing on screen (a short video is best); the app's details showing App type and version | Check App type is Game, restart the console, start it once more. If it closes again, stop and send the pictures, with `renderer.json` if there is one |

If the second try fails the same way, stop and send what you have. Nothing is lost by waiting.

## Install error codes

These are Microsoft's meanings for Windows in general; none of the fixes has been tried on a console. Photograph the
whole message first.

| Code | Meaning | Try |
| --- | --- | --- |
| `0x80073CF3` | A dependency is missing, conflicts or is the wrong kind | Add all five `Microsoft.` files together |
| `0x80073CFB` | This version is already installed, with different contents | Use a higher version. Do not uninstall |
| `0x80073D06` | A higher version is installed | Use a higher version. Do not uninstall |
| `0x80073CFD` | The console is below what the package needs | Update the console |
| `0x80073CFF` | Sideloading is not allowed | Check the console is in Developer Mode |
| `0x80073CF6`, `0x80073CF9` | Registration or general failure | Restart the console, check free space, try again |
| `0x800B0100` | Signature missing or broken | Download the files again |
| `0x800B0109` | Signing certificate not trusted | Stop and report it. Add no certificate |
| `0x800B0101` | Signing certificate expired | Stop and report it. A new package is needed. Do not change the console's clock |
| `0x80080204` | Invalid manifest | A build fault: report it |

The 0.1.6.0 signing certificate expires on **25 Dec 2029 12:40 UTC**. After that do not try to install it, and do not
change the console's clock to get round it.

A public `.cer` is safe to hold, but do not add it anywhere to get past an error. A private key (`.pfx`, `.pvk`) is
never needed to install.

## Problems

| Problem | Try |
| --- | --- |
| Developer Mode will not activate | Developer account fully registered? Use the Xbox Dev Mode app and the code it shows now |
| No `.zip` or Artifacts on GitHub | Signed in? Request the desktop website. The run must have a green tick |
| No green run listed | Use the files in Drive, Ready to Install ("0 - Start here") |
| Device Portal will not open | Same Wi-Fi? `https://` typed? Address as Dev Home shows it now? A VPN or iCloud Private Relay can block it: pausing one is your choice |
| Certificate warning | Expected for the Xbox's own address: Show Details, visit this website |
| Portal sign-in fails | It is the portal's username and password, not your Microsoft account. Set new ones in Dev Home |
| Files greyed out in Safari | Upload from a computer browser on the same Wi-Fi |
| Install fails, "dependency" | Add all five `Microsoft.` files in the same Add |
| Install fails, other | Is someone signed in on the Xbox? Photograph the message and code. Do not uninstall to get past it |
| "Running Veyrmarch as an app" | Set App type to Game ("0 - Start here", step 4), close it, start it again |
| Closes by itself | Same: check it runs as a game |
| "Veyrmarch could not be reached" | Check the Xbox's internet connection, then press A |
| "The game stopped" | Press A. If there is no A option, close Veyrmarch and start it again |
| No sound | TV and console volume, then Settings, Sound and Music on. Note whether effects or music is missing |
| Edges cut off | Settings, Screen margin, raise it |
| Slow or stuttering | Hold both sticks 1.5 s and photograph the report first, then try Settings: Steady 30 or lower graphics |
| Stuck on a loading percentage | Wait two minutes, photograph it, close and start again. Report the number |
| Report says SOFTWARE | Photograph it, carry on, and say whether a world loads. Send `renderer.json` |
| Report says NO WEBGL2 | Stop and send the photo and `renderer.json` |
| No report box | It shows once per version. Hold both sticks in for 1.5 s |
| Buttons act twice, or do nothing | Turn the controller off and on. Note which button and screen |
| Characters missing | The package and Edge save separately; so do Play and Single Player. Paste your player key |

If the package will not work at all, play in **Edge on the Xbox** at <https://veyrmarch.vercel.app> and choose Xbox.

## Reporting a problem

Send: package version, console model, what you did, what you saw, and a photo or Device Portal screenshot, with the
report box showing if the game runs. Also `renderer.json` (Device Portal, **File explorer**, **LocalAppData**,
`Veyrmarch.Shell_…`, **LocalState**): it holds the last reading taken while the box was showing, so show the box for
about ten seconds where the problem is before copying it. **Never send your player key or the Device Portal password.**
