# Xbox package validation

Companion to the shell and pipeline work (`claude/xbox-dev-shell`, `claude/eager-ritchie-ur8szf`). Nothing here has run on a console.

| File | For |
| --- | --- |
| [VALIDATION.md](VALIDATION.md) | What a package must pass, and the script that checks it |
| [DEVICE_PORTAL.md](DEVICE_PORTAL.md) | Installing from an iPhone |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Install and launch errors |
| [FIRST_LAUNCH_CHECKLIST.md](FIRST_LAUNCH_CHECKLIST.md) | What to test on the first run |

## Review of the pipeline branch at `07766439` (25 Dec 2026)

`claude/xbox-dev-shell` is at `9b063c02`; it adds a `--bridge 1` controller test that the pipeline branch does not have.
The two merge without conflicts. CI for the pipeline branch (run 51781461594) was still queued, so no package existed.

| | Finding | Fix |
| --- | --- | --- |
| **Blocker (read from the code, not yet seen failing)** | `xbox.yml`, "what is inside": each dependency is looked for as a file named `<identity>*`. `Microsoft.VCLibs.140.00` ships as `Microsoft.VCLibs.x64.14.00.appx`, so the step should throw, and the upload comes after it | Match on each file's own manifest identity, as `validate-package.mjs` does |
| **Save loss risk** | `xbox/INSTALL.md` and `README.md` say to copy the player key before uninstalling. The key covers online ("Play") characters only | Single Player: **Save to file** on the My Characters screen. Whether the console lets that file out of the app is untested, so do not uninstall a build holding a Single Player save that matters |
| Small gap | CI's secret scan reads text one way; strings compiled into .NET binaries are UTF-16 and are missed | `validate-package.mjs` reads both |
| Unknown | No Microsoft page says the WebView2 runtime is on every console, or that WebGL in it uses the graphics chip | The first-launch report answers both |

## Sources

- [Xbox Device Portal](https://learn.microsoft.com/en-us/previous-versions/windows/uwp/xbox-apps/device-portal-xbox)
- [App and Game resources](https://learn.microsoft.com/en-us/previous-versions/windows/uwp/xbox-apps/system-resource-allocation)
- [Package error codes](https://learn.microsoft.com/en-us/windows/win32/appxpkg/troubleshooting) (Windows in general, not Xbox in particular)
- [WebView2 on Xbox](https://blogs.windows.com/msedgedev/2023/11/01/webview2-for-xbox-announcement/)
- Community, for menu names Microsoft does not document: [xbased](https://github.com/crazyriddler/xbased/blob/main/docs/XBOX.md)
