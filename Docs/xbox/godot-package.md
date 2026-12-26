# The Godot package and the old browser app: which is which

Godot is the primary game, Xbox first; the web game and its Xbox app are the backup. There is one Godot package at a time.
0.2.18.0 came from lane 6's branch; the next one comes from `main`. This page only keeps the two apps apart.

| | Veyrmarch Godot | Old browser app |
| --- | --- | --- |
| Package name | `Veyrmarch.Game` | `Veyrmarch.Shell` |
| Versions | 0.2.x | 0.1.x (0.1.6.0) |
| Contains the game | Yes. A change needs a new package | No. It opens the live website |
| Dependencies to add | One: `Microsoft.VCLibs.x64.14.00.appx` | All five `Microsoft.` files |
| Saves | Its own, on the console | Its own, on the console |
| Problem report | View + Menu while it opens; `start.log` | Both sticks held 1.5 s; `renderer.json` |
| Instructions | In its folder in Ready to Install; `xbox-native/README.md` on its branch | `README.md` here |

Different package names mean two apps side by side: neither updates, replaces or removes the other. `update-check.mjs`
refuses a Godot package for that reason, which is right.

**No Godot version is confirmed on a console yet.** 0.2.7.0 lost the graphics card at its start on a Series X.

## Seen in Ready to Install, 26 December 2026, 05:43 UTC (read only, nothing changed)

- **0.2.18.0 is the newest and the one to install.** Its folder is named "READY TO INSTALL". The game file has 62,404,758 bytes, the size
  the folder's list gives. Its SHA-256 in Drive was not computed. The build it comes from (run 51847102125) does have the SHA-256 the
  folder lists, `f349e71a…aeb29`.
- That run is marked failed. The package was built, installed and played with the stand-in driver; the failed job is the one
  that takes the graphics card away in play. Its known-issues file says so.
- Godot 0.2.7.0, 0.2.8.0, 0.2.9.0 and 0.2.15.0 lie loose beside the 0.1.6.0 files. They are older; leave them.
- The rollback file of 0.2.18.0 names 0.2.9.0 as the previous version. 0.2.15.0 is newer and also there.

Texts for the package after it, who builds, accepts and uploads it, and why nothing newer may be uploaded yet: `godot-next/`. This list will go out of date: look in the folder.
