# Xbox package validation

Companion to the shell and pipeline work (`claude/xbox-dev-shell`, `claude/eager-ritchie-ur8szf`). Nothing here has run on a console.

| File | For |
| --- | --- |
| [VALIDATION.md](VALIDATION.md) | What a package must pass, and the script that checks it |
| [DEVICE_PORTAL.md](DEVICE_PORTAL.md) | Installing from an iPhone |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Install and launch errors |
| [FIRST_LAUNCH_CHECKLIST.md](FIRST_LAUNCH_CHECKLIST.md) | What to test on the first run |

## Review of the pipeline branch at `2805aecf` (25 Dec 2026)

`claude/xbox-dev-shell` is at `9b063c02`; it adds a `--bridge 1` controller test that the pipeline branch does not have.
At `07766439` the two merged without conflicts. No package has been built and checked yet: run 51782359014 was queued.

| | Finding | State |
| --- | --- | --- |
| Build blocker | CI looked for `Microsoft.VCLibs.140.00` by filename; the file is `Microsoft.VCLibs.x64.14.00.appx` | Fixed in `2805aecf` (read, not yet run) |
| Save loss risk | The install guide said the player key keeps saves; it covers online characters only | Guide fixed in `2805aecf`. **Save to file** is still untested on a console: treat uninstalling as losing Single Player worlds |
| Small gap | CI's secret scan reads text one way; strings compiled into .NET binaries are UTF-16 and are missed | Open; `validate-package.mjs` reads both |
| Unknown | No Microsoft page says the WebView2 runtime is on every console, or that WebGL in it uses the graphics chip | The first-launch report answers both |

## Sources

- [Xbox Device Portal](https://learn.microsoft.com/en-us/previous-versions/windows/uwp/xbox-apps/device-portal-xbox)
- [App and Game resources](https://learn.microsoft.com/en-us/previous-versions/windows/uwp/xbox-apps/system-resource-allocation)
- [Package error codes](https://learn.microsoft.com/en-us/windows/win32/appxpkg/troubleshooting) (Windows in general, not Xbox in particular)
- [WebView2 on Xbox](https://blogs.windows.com/msedgedev/2023/11/01/webview2-for-xbox-announcement/)
- Community, for menu names Microsoft does not document: [xbased](https://github.com/crazyriddler/xbased/blob/main/docs/XBOX.md)
