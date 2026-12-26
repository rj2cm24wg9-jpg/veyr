# First Xbox hardware test: multiplayer, voice, diagnostics

## The shell cannot use a microphone yet

The WebView2 shell (`xbox/`) blocks voice input in two places:

- `xbox/Veyrmarch/MainPage.xaml.cs` answers every permission request with `Deny`.
- `xbox/Veyrmarch/Package.appxmanifest` declares only `internetClient`.

Package 0.1.6.0 is listen-only: the game says so in Settings and on the play screen ("Xbox app: listening only"),
whether the request is refused, fails or is never answered. Voice chat still lets a console player listen. For them to speak, the shell needs:

```xml
<!-- Package.appxmanifest, inside <Capabilities>, after the other capabilities -->
<DeviceCapability Name="microphone" />
```

```csharp
// MainPage.xaml.cs: allow the microphone to the game's own origin, nothing else
c.PermissionRequested += (o, e) => e.State =
    e.PermissionKind == CoreWebView2PermissionKind.Microphone && Ours(e.Uri)
        ? CoreWebView2PermissionState.Allow
        : CoreWebView2PermissionState.Deny;
```

A package that once denied the microphone
may have the denial stored in its WebView2 profile, so reinstall (or clear the profile) after changing this.

Not verified: that Xbox WebView2 captures headset audio once allowed. If it does not, the fallbacks are Edge on the
console (microphone support there is also untested) or a native audio bridge in the shell.

## Voice chat

- One On/Off choice in Settings (title screen or pause menu). Off until the player turns it on; the choice is kept.
- While on, in an online world, the microphone is open and near players hear it: no button to hold. "Mic on" shows
  on the play screen. Turning it off, or leaving the world, stops the microphone itself.
- Each other player with voice on can be muted (you do not hear them) or blocked (no call at all, so neither hears
  the other) from the same place. The choice is kept by character, on this device.
- The play screen always says where voice stands while it is on: "Mic on", why the microphone is not working, or
  "No voice link: name" when two networks cannot connect. A failed call is retried, less often each time (to once a
  minute). A microphone or headset that goes away is reopened; after a suspend every call is made afresh.
- Full volume within 6 m, fading to silent at 30 m, same zone only.
- Nothing is recorded or stored. Sound goes player to player (WebRTC). Call set-up messages use the world's
  existing Realtime channel.

Limits: there is no TURN relay, so some pairs of home networks will not connect. Players in a call can learn each
other's IP address. Address discovery uses free public STUN servers (Cloudflare, Google).

## Diagnostics

Hold View + Menu for two seconds, or add `?report=1` to the address. It shows errors, stalls, graphics, network,
controllers, microphone and voice state, and whether the last run stopped while on screen, with a QR code of the
short form. B closes it. Join codes, tokens and ids are removed before anything is kept.

## The microphone result to report back

**The console loads the live site.** Voice chat and these diagnostics are on it only after this branch is merged and
deployed. Until then, a test with 0.1.6.0 shows neither, and says nothing about the microphone.

Join an online world, turn Voice chat on in Settings, say something, then hold View + Menu. The second line,
`mic test`, is the answer (photograph it, or scan the code with a phone and copy the text):

| mic test | Meaning |
| --- | --- |
| `LISTEN-ONLY (denied: NotAllowedError)` | The app or browser refused. Expected in 0.1.6.0. |
| `LISTEN-ONLY (failed: no answer)`, or another reason in brackets | The microphone could not be had; the reason is the system's. |
| `MIC OPEN, NO SOUND YET` | Allowed, but nothing has come out of it. Speak and look again; if it stays, the audio is silent. |
| `MIC WORKING (sound picked up)` | Sound is coming from the microphone on this device. |
| `NOT TRIED` | Voice chat was not turned on in an online world. |

Holding View + Menu also opens the backpack or pause menu underneath: after closing the diagnostics, press B again.

`heard another player: yes` means another player's voice arrived and was played.

What 0.1.6.0 can prove: that it falls back to listen-only cleanly and whether the console can hear others. It cannot
show whether Xbox WebView2 can capture a microphone, because that package neither declares nor allows one. Whether to
build a package that does is a separate decision. `MIC WORKING` in Edge on the console would show it for Edge only.

## On the console, check

1. Join a world from a phone or computer with the on-screen keys; each sees the other move.
2. Nameplates readable and inside the screen edge, in third and first person (R3).
3. Buy or sell at a stall. Fight a shared boss: both see the same health.
4. Press the Xbox button, return: still connected to the same world.
5. View + Menu: photograph the report, note the gpu and fps lines.
6. Turn voice chat on in Settings: note the `mic test` line; hear a phone player; walk away and hear
   them fade.

Player-to-player trading has server functions but no screen, so there is nothing to test for it.

## Checks

From `web/`: `node --experimental-strip-types --test src/diag/diag.test.ts src/voice/voice.test.ts`, then
`npm run mp:build && node scripts/mp/xbox-mp.mjs` (controller, through the shell bridge) and
`node scripts/mp/voice-mp.mjs` (two clients, fake microphone). Run one at a time. They cover one machine and a local
realm: not a console, an iPhone, a real microphone or two home networks.
