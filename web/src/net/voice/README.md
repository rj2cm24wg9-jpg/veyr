# Proximity voice and chat for the Godot web shell

## The player control

Voice is one On/Off setting, off by default. There is no push-to-talk and no per-player approval step.

- Bind the host's Settings toggle to `VoiceRoom.set_voice(on)` (or `VoiceShell.set_voice`). Call it from the button press so the browser allows audio. The host saves the value and applies it again on the next launch and room. The module stores nothing.
- On opens the mic to the three nearest eligible players who also have voice on, within 24 m in the same zone, or to party members on the party channel. Each player can mute or block any other.
- A refused, missing or blocked mic leaves the player listening only, and the panel says so.
- Losing focus, the Xbox guide button or a suspend releases the mic and brings it back by itself. So does a fresh roster after a network gap. A headset change, hardware mute or withdrawn permission does not: turn voice off and on. That includes a headset swapped while voice was released: a rejoin that would open a different mic stops instead. Players who have not answered an invitation only fill call slots that nobody with voice on needs.
- Turning it off releases the microphone.

## Integration notes for the Godot lane

Nothing here edits the Godot project.

- `hearthfen.patch` is written against `a64c86f0` and no longer applies to `codex/godot-hearthfen-slice` at `164e91f`. Re-apply its hunks by hand.
- That branch's `chat.gd` still offers mute, push-to-talk and open modes. `VoiceRoom` ignores mode and hold commands. Replace those controls with the one Settings toggle.
- NPC speech lives on `codex/npc-voice-elevenlabs`. `voice_package.py` pins its NPC sources to commit `833e65b0`, which stays reachable on `codex/xbox-proximity-voice`.

The web export can load the voice bundle independently of React, Three.js, Supabase SDK or the existing game. It does not run in a native Xbox export. A native host needs platform capture, permissions and signalling adapters with the same behaviour.

## Build and load

From web, run the following and package the output beside the Godot web export.

```sh
node_modules/.bin/esbuild src/net/voice/bridge.ts --bundle --format=iife --global-name=VeyrVoice --target=es2022 --outfile=/tmp/voice.js
```

Use a classic script tag before engine startup, `<script src="voice.js"></script>`. Use HTTPS with microphone permission, including iframe permission where embedded. On WebView2 the host must permit microphone access for the trusted origin. No script injection or JavaScriptBridge.eval needed.

Copy VoiceShell.gd into the shell project. Instantiate once per live room. Keep control of presence, transport and permission policy in the shell. The adapter deliberately has no database credentials or network subscription.

```gdscript
var comms = preload("res://VoiceShell.gd").new()

func entered_room(my_connection_id: String):
    if not comms.start(my_connection_id):
        print("Browser communications unavailable")

func network_tick(camera: Camera3D, feet: Vector3, zone: String, peers: Array, connected: bool):
    var right := camera.global_basis.x
    var listener := {"zone": zone, "x": feet.x, "y": feet.y, "z": feet.z,
                     "rightX": right.x, "rightZ": right.z}
    var batch := comms.tick(listener, peers, connected)
    # Forward each batch.events entry once through the existing room event queue.
    # Render batch.state and append batch.messages as plain text.
    return batch
```

## Wire contract v1

- JavaScriptBridge.get_interface("VeyrVoice").create(cid) returns a session. Connection IDs and zone keys use 1–96 ASCII letters, digits, underscores or hyphens. Use fresh connection IDs for a new session. Never use a device key. Pass metres in a common coordinate system. Convert both listener and peer vectors consistently if mirroring Z between engines.
- At 5–10 Hz send frame(JSON.stringify({connected,listener,peers})). Peers are up to 64 fresh, unique, eligible same-zone players with {cid,x,y,z,zone}, excluding self. Source positions from multiplayer state, never from voice events. Omit stale or blocked players. A malformed frame fails closed. Supply the first frame before joining.
- Call link.voiceOn(true) from the player's press. A gamepad poll may lack browser activation. Offer a focusable HTML toggle with a direct click handler if needed. Text is separate: link.allowText(cid,true) per player, and it works even if microphone permission fails.
- link.muteVoice(cid,bool) closes one player's audio. link.disconnect() on transport loss releases the mic and clears text approval. The On setting rejoins when fresh frames arrive. For account switch or room exit call comms.stop() to dispose and release capture, then start fresh.
- Each poll() returns one JSON string with {state,events,direct,messages}. VoiceShell.tick already calls it. Only one consumer should drain it. State contains status, mode, transmitting, speaking and peers[{cid,state,speaking}]. Send events through Room.event or its equivalent. At the incoming bundle boundary call comms.incoming(bundle_sender_cid,event) for chat1 only. The first argument must come from the transport, never the payload. Never log descriptions, addresses or text.
- protocol.ts contains the pure TypeScript ports, microphone gating, signal validation, spatial math and peer selection. index.ts owns browser capture and WebRTC. bridge.ts adapts the ports to JSON. Outgoing and incoming queues are bounded. A stalled shell stops transmission after the 1.5 s freshness window plus up to one watchdog tick.

## Text alongside voice

link.say(text) queues an explicit public zone message {k:"chat1",seq,zone,text}. Return true means queued only. Use a plain Label, never HTML, BBCode or commands. Resolve display names from room presence. Receive filtering is opt-in per connection. Messages are best effort, single line, at most 240 UTF-16 units, one per second per sender. Receivers reject duplicate or older sequence numbers during continuous approval. The in-memory inbox holds the newest 32 lines until poll. No history, read receipts, transcription, private messages or offline delivery.

Zone filtering and recipient fields do not hide broadcasts from other room members. Warn the sender before posting. Keep public rollout gated on platform communication privileges, authenticated senders, moderation, reporting and server-side abuse controls. UI blocks must apply to both channels and persist in the shell's eligibility list.

### Targeted chat contract (chat2)

Use `shell.tick(listener, peers, connected, {"id":"party_epoch_7","members":["a","b"]})`. The optional fourth argument comes from trusted party state and includes the local connection ID. Use a fresh opaque group ID when a party reforms. An empty dictionary means no party. Include only same-zone peers in the position list. Party members can be in another zone and need no position. Membership does not grant microphone access.

1. Enable these channels only with an authenticated, recipient-only transport. Use `shell.send_text("proximity", text)` or `shell.send_text("party", text)`. A true return means queued locally. Both channels and legacy public chat share one send per second. A pending direct batch must drain first.
2. Read `batch.direct` separately from `batch.events`. Deliver each chat2 packet only to its `to` connection, binding sender identity at the transport. Never put it in Room.event, public logs, analytics or a broadcast fallback. Reject delivery on the server if membership, range, permissions or limits no longer hold. No authenticated unicast service is included. The existing anonymous Room alone cannot provide this guarantee.
3. For authenticated delivery call `shell.direct(sender_cid, packet)`. The public incoming path rejects chat2. Proximity uses strictly less than 24 m in 3D in the same zone. Party uses current membership and matching group ID. Eligibility is checked again at poll. Render batch.messages as plain text using from, channel and text. A missing channel denotes legacy public zone chat.
4. Require explicit text approval with `shell.allow_text(cid)`. Use `shell.mute_text(cid, true)` for receive-only text suppression. Use `shell.block_peer(cid, true)` to revoke voice and text and exclude the peer from outgoing targeted packets. Unblocking requires renewed approval for incoming text. Public zone messages remain public. Mute and block flags last only for this session and connection ID. Reapply account-level platform restrictions on every new connection.
5. No persistent storage. Pending packets and replay counters live only in memory. Dispose on exit. The shell must also clear displayed lines on block and exit. No delivery guarantee or offline queue.

## Verification

Run node --experimental-strip-types --test src/net/voice/*.test.ts and node src/net/voice/bridge-smoke.mjs from web. The latter loads the IIFE in Chromium with synthetic input, exchanges text between two sessions and verifies mic refusal, focus-loss rejoin, Off and disposal. `node src/net/voice/onoff-smoke.mjs` connects two sessions through room-host.ts with real WebRTC audio and drives only the On/Off setting. It does not test Godot WASM, real console permissions or a media route. Check VoiceShell.gd with Godot --headless --check-only --script in a Godot 4 project. Repeat on the actual export and Series X before claiming readiness.

Branch module only. No game entry point imports this code yet. Keep it out of solo play and the default startup bundle. No assets, migrations, persistent preferences, recording, transcription or service keys.

### Real Godot web export smoke

From web with Godot on PATH and the matching official single-threaded release template installed, run

```sh
GODOT_WEB_TEMPLATE=/path/to/web_nothreads_release.zip CHROMIUM_PATH=/usr/bin/chromium node src/net/voice/godot-smoke.mjs
```

This creates a temporary Godot project, bundles the bridge, exports WebAssembly and serves it only on loopback. Three GDScript sessions check party and proximity delivery, public-route rejection, mute and block. Two exchange a text event twice, verify a single delivery, turn voice on from a click with fake microphones, route a voice invitation and test Off and disposal. It stops before ICE negotiation completes. It needs a free loopback port and uses the `chat.gd` from `HEARTHFEN_REF`. `VOICE_SHOTS` saves screenshots and `VOICE_XBOX_BRIDGE` runs the Xbox shell's pad script. No claim of headset audio, multiplayer authentication or Xbox compatibility follows from this check.

## Private signalling and party voice

Only chat1 uses the public queue. Both chat2 and voice1 must go through batch.direct and comms.direct. Never use the original anonymous Room as a voice transport. Keep the voice toggle and private send inactive until a trusted transport is available.

Use link.voiceChannel("party") after a valid roster frame for centred party audio across zones. Select "proximity" for spatial audio. Changing channels drops existing links and reconnects on the new channel if voice is on. Group replacement returns to proximity. Both peers must select the same channel. Keep submitting fresh authoritative roster frames. A network change cannot revoke an already negotiated peer connection by itself. The shell must immediately drop ineligible peers, including on platform block, logout or revoked privileges.

On a trusted endpoint call delivery.ts deliver(authority, authenticatedHandle, packetJSON). Never let the client supply the handle, roster, policy, quota, time or delivery functions. Resolve both live sessions synchronously from validated connection bindings, using fresh IDs per login. The server rejects expired or mismatched recipients, stale or distant proximity pairs and party mismatches. Implement permitted with two-way blocks, platform privileges and consent. Implement consume with atomic replay and rate checks per session, message and destination, counting party fanout separately. Unicast must target just that authenticated connection and recheck expiry if queued. Drop rejected messages. No broadcast fallback. No endpoint, server credentials, account mapping or persistence are provisioned here.

Show policy-blocked when the host denies microphone access, no-input when capture hardware is missing and device-busy on a read failure. Stop and require the setting to be turned off and on after capture mute, device change or loss. Output may follow the OS default device. Test headset unplug and private output on Series X before release. Never infer console support from desktop success.

### Local decoded media test

Install @roamhq/wrtc 0.10.0 in a disposable directory outside the repository. From web run

```sh
NODE_PATH=/tmp/voice-native/node_modules node --expose-gc --experimental-strip-types src/net/voice/media-smoke.mjs
```

The native binding needs explicit cleanup and collection before process exit in this environment. The harness substitutes synthetic capture and a PCM sink for hardware, uses delivery.ts with local test identities and real libwebrtc peer connections, then checks silence, open-mic energy and silence again. No live accounts, relay or device are involved. This measures decoded samples before Web Audio spatial playback. The separate Chromium media test still needs a permitted ICE route.


## Trust boundary and remaining gates

Supabase anonymous Room events are broadcasts. Sending SDP through that channel would expose ICE metadata and fingerprints to other participants. Anonymous connection IDs are not cryptographic identities. Session checks and peer approval reduce accidents but cannot prevent impersonation, forged positions or malicious signalling. Use only in trusted groups pending authenticated signalling review. WebRTC encrypts peer media. A recipient can independently record it. The module does not store audio.

By default only host candidates are used. A reviewed STUN URI may be passed as the second constructor argument with explicit network disclosure. No endpoint is provisioned. No TURN relay, credentials or guaranteed Internet connectivity. Restricted UDP, symmetric NAT, VPN or browser policy can prevent a route. An invitation nobody answers is repeated every 8 s. An answered call that does not connect within 15 s is dropped and backs off before retry. No fallback to sending audio over the game channel.

From web run node --experimental-strip-types --test src/net/voice/*.test.ts and node src/net/voice/smoke.mjs (CHROMIUM_PATH may point to system Chromium). The smoke uses fake microphones and in-page Room transport. It requires a real ICE route and checks remote audio energy before playback gain. It cannot establish headset audibility.

Before release verify two actual anonymous room clients on Series X Edge and the intended WebView2 host, desktop and mobile over HTTPS. Check OS and host microphone permission denial and revocation, headset removal, output routing, first and third person left/right, range and zone changes, mute, Off, reconnect and suspend. Test blocked networks and different NATs, inspect game traffic for signalling only, compare Low frame and network budgets with voice off and three live peers. Treat missing microphone or WebRTC support as unavailable. Never bypass console permissions.
