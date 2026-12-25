# Troubleshooting

Photograph the whole message first: the code matters.

## Install

The meanings are Microsoft's for Windows in general; the fixes have not been tried on a console.

| Code | Meaning | Try |
| --- | --- | --- |
| `0x80073CF3` | A dependency is missing, conflicts, or is the wrong architecture | Add every `Microsoft.*` x64 file in the same Add |
| `0x80073CFB` | Same version already installed, different contents | Use a newer build |
| `0x80073D06` | A higher version is installed | Use a newer build |
| `0x80073CFD` | The console is below a minimum the package needs | Update the console |
| `0x80073CFF` | Sideloading not allowed | Confirm the console is in Developer Mode |
| `0x80073CF6`, `0x80073CF9` | Registration or general failure | Restart the console, check free space, retry |
| `0x800B0100` | No signature or a broken one | Download again; run the validator |
| `0x800B0109` | Certificate not trusted | Install the `.cer` through Device Portal if it offers **Install Certificate** |
| `0x80080204` | Invalid manifest | A build fault: report it |

Uninstalling removes the app's saves. It is the last resort, after **Save to file** (Single Player) and copying the
player key (online).

## Device Portal

| Seen | Try |
| --- | --- |
| Page will not load | Same Wi-Fi; `https://`; port as shown in Dev Home; VPN and Private Relay off; console awake |
| Safari greys out the files | Unzip in Files first; otherwise use a computer's browser on the same network |
| Upload stalls | Keep the iPhone unlocked and Safari in front |

## Launch

| Seen | Likely | Try |
| --- | --- | --- |
| "Running … as an app" | App type not set | Set **Game**, close the app, start again |
| Closes at once | Missing dependency, parental controls, or app-type memory | Check all three; if it only fails as a Game (one community report on Xbox One), note the console model |
| "The game's window could not be opened" | WebView2 could not start | Update the console; report the message |
| "Could not be reached" | Console has no route to veyrmarch.vercel.app | Check the console's network, press A |
| Report says **SOFTWARE** | No graphics chip in WebView2 | Stop: send the photo. Edge on the console with Xbox mode is the fallback |
| Controller dead | Page lost focus or bridge not loaded | Open and close the Xbox guide, reconnect the pad; report the shell version |
