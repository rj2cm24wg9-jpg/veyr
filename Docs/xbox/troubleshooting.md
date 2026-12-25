# Troubleshooting

Before uninstalling anything, read "Back up before uninstalling" in Update and reinstall.

| Problem | Try |
| --- | --- |
| Developer Mode will not activate | Developer account fully registered? Use the Xbox Dev Mode app and the code it shows now |
| No `.zip` or Artifacts on GitHub | Signed in? Request the desktop website. The run must have a green tick |
| No green run at all | No package has been built yet. Nothing to install |
| Device Portal will not open | Same Wi-Fi? `https://` typed? Address as Dev Home shows it now? Turn off VPN and iCloud Private Relay |
| Certificate warning | Expected for the Xbox's own address: Show Details, visit this website |
| Portal sign-in fails | It is the portal's username and password, not your Microsoft account. Set new ones in Dev Home |
| Files greyed out in Safari | Upload from a computer browser on the same Wi-Fi |
| Install fails, "dependency" | Add every `Microsoft.` file |
| Error `0x80073CF3` | A dependency is missing or the wrong kind: add every `Microsoft.` file together |
| Error `0x80073D06` or `0x80073CFB` | A higher or same version is installed: use a newer build, do not uninstall |
| Install fails, other | Is someone signed in on the Xbox? Photograph the message. Do not uninstall to get past it |
| "Running Veyrmarch as an app" | Set App type to Game (install guide, step 3), close it, start it again |
| Closes by itself | Same: check it runs as a game |
| "Veyrmarch could not be reached" | Check the Xbox's internet connection, then press A |
| "The game stopped" | Press A. If there is no A option, close Veyrmarch and start it again |
| No sound | TV and console volume, then Settings, Sound and Music on. Note whether effects or music is missing |
| Edges cut off | Settings, Screen margin, raise it |
| Slow or stuttering | Settings: Steady 30 or lower graphics. Hold both sticks 1.5 s and photograph the report |
| Report says SOFTWARE | Stop and send the photo |
| Buttons act twice, or do nothing | Turn the controller off and on. Note which button and screen |
| Characters missing | The package and Edge save separately; so do Play and Single Player. Paste your player key |

If the package will not work at all, play in **Edge on the Xbox** at <https://veyrmarch.vercel.app> and choose Xbox.

## Reporting a problem

Send: package version, console model, what you did, what you saw, a photo or Device Portal screenshot (with the
graphics report showing). If you can, also `renderer.json`: Device Portal, File explorer, LocalAppData,
`Veyrmarch.Shell_…`, LocalState. **Never send your player key or the Device Portal password.**
