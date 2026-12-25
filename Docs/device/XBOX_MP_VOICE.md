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

Hold View + Menu for two seconds, or add `?diag=1` to the address. It shows errors, stalls, graphics, network,
controllers, microphone and voice state, and whether the last run stopped while on screen, with a QR code of the
short form. B closes it. Join codes, tokens and ids are removed before anything is kept.

## On the console, check

1. Join a world from a phone or computer with the on-screen keys; each sees the other move.
2. Nameplates readable and inside the screen edge, in third and first person (R3).
3. Buy or sell at a stall. Fight a shared boss: both see the same health.
4. Press the Xbox button, return: still connected to the same world.
5. View + Menu: photograph the report, note the gpu and fps lines.
6. Turn voice chat on in Settings: note what it says about the microphone; hear a phone player; walk away and hear
   them fade.

Player-to-player trading has server functions but no screen, so there is nothing to test for it.

## Checks

From `web/`: `node --experimental-strip-types --test src/diag/diag.test.ts src/voice/voice.test.ts`, then
`npm run mp:build && node scripts/mp/xbox-mp.mjs` (controller, through the shell bridge) and
`node scripts/mp/voice-mp.mjs` (two clients, fake microphone). Run one at a time. They cover one machine and a local
realm: not a console, an iPhone, a real microphone or two home networks.
