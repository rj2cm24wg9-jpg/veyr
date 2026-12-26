# Xbox package validation

**Installed but slow or stuck? Start at [HOTFIX.md](HOTFIX.md).**

Companion to the shell and pipeline work (`claude/xbox-dev-shell`, `claude/eager-ritchie-ur8szf`). Nothing here has run on a console.

| File | For |
| --- | --- |
| [ACCEPT_GODOT.md](ACCEPT_GODOT.md) | **The Godot game, the primary one:** may a new package go to the console? One command, what passes, and what was refused |
| [GODOT_0.2.20.0.md](GODOT_0.2.20.0.md) | 0.2.20.0 against 0.2.18.0, kept for the comparison |
| [VALIDATION.md](VALIDATION.md) | The browser shell, now the fallback: what a package must pass, and the script that checks it |
| [DEVICE_PORTAL.md](DEVICE_PORTAL.md) | Installing from an iPhone |
| [TRIAGE.md](TRIAGE.md) | A failure on install or first launch: likely cause and what to send |
| [FIRST_LAUNCH_CHECKLIST.md](FIRST_LAUNCH_CHECKLIST.md) | What to test on the first run |

## Package `0.1.6.0`, built from `8165b2c2` (25 Dec 2026)

[CI run 51785871867](https://github.com/rj2cm24wg9-jpg/veyr/actions/runs/51785871867) passed, and the downloaded
`Veyrmarch-Xbox-0.1.6.0` passes all 24 checks of `validate-package.mjs`. CI also installed and started it on Windows,
where it drew in software, as expected on a machine with no graphics chip. **It has not run on a console.**

| Open | |
| --- | --- |
| Graphics | Whether WebView2 on the console uses the graphics chip. The first-launch report answers it |
| Game type | Set by hand on the console; `--report` checks that it took |
| Single Player saves | **Save to file** is untested in the shell: treat uninstalling as losing those worlds |

## Sources

- [Xbox Device Portal](https://learn.microsoft.com/en-us/previous-versions/windows/uwp/xbox-apps/device-portal-xbox)
- [App and Game resources](https://learn.microsoft.com/en-us/previous-versions/windows/uwp/xbox-apps/system-resource-allocation)
- [Package error codes](https://learn.microsoft.com/en-us/windows/win32/appxpkg/troubleshooting) (Windows in general, not Xbox in particular)
- [WebView2 on Xbox](https://blogs.windows.com/msedgedev/2023/11/01/webview2-for-xbox-announcement/)
- Community, for menu names Microsoft does not document: [xbased](https://github.com/crazyriddler/xbased/blob/main/docs/XBOX.md)
