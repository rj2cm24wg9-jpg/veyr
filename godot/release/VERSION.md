# Hearthfen Web content 0.1.1 · release 2026122502

Private test handoff for Muse. Godot 4.7.2 stable, source `323eb81ddbd93686f74c8b51e4c635fa6097647b`. Content and MSIX have independent versions. This ZIP contains Web content only. No signing material or package changes.

## Changes since 0.1.0

The WebView2 suspend message now pauses the quarry even when the window keeps focus. It cancels movement, combat and dialogue. Press Menu to resume. Mining commits at the time of the edit. Suspension does not overwrite the last save or guarantee that WebView2 has flushed pending IndexedDB writes. The menu also checks for the NPC script and both audio worklets in future manifests before offering an update. Keep the 0.1.0 directory available to running clients.

## Mount in the shell

1. From this directory run `sha256sum -c SHA256SUMS`. Extract `Hearthfen-WebView2.zip` intact. Check the unpacked sizes and SHA-256 values against the matching `content-manifest.json` before publishing. The ZIP has 10,271,215 bytes and expands to 39,910,384 bytes.
2. Use a dedicated same-origin HTTPS path such as `/godot/index.html` in the test shell. The reviewed shell at `9b063c02` still opens the live root. Muse owns that route and MSIX integration. Keep the top-level WebView, existing navigation allowlist, injected controller bridge and permission denials. Avoid an iframe, hidden Three.js page or second controller reader.
3. Serve `.wasm` as `application/wasm`, `.pck` as `application/octet-stream`, JS and worklets as `text/javascript` and JSON as `application/json`. Exclude the entire directory from SPA rewrites and other service workers. Allow WebGL 2, WASM and the generated inline bootstrap under the host CSP. No threads, SharedArrayBuffer, COOP/COEP, isolation service worker or cross-origin resources are required.
4. Follow the cache rules in the manifest. Give each new release a higher number and its own immutable directory. Stage and verify that directory first. Switch the root launcher and manifest together with `Cache-Control: no-store`. Keep the prior directory for running sessions. The stable launcher selects the build. Next launch picks it up automatically. The title checks metadata with a five-second timeout. Menu then X checks again or applies an available update. The check never navigates during gameplay. A failed check leaves the current game usable. This is a freshness check, not signature verification. Verify bytes at packaging time.

## First play

Launch at Low. Menu opens diagnostics with content, engine and shell versions, renderer hint, storage, controller count and recovery. A restores Low. B returns. Enter with A. In the Xbox shell use X near Tanic, A or D-pad right for next, D-pad left for repeat and B to close. R3 changes camera. A outside dialogue mines, Y opens inventory, RT strikes. Menu pauses and View from pause returns to the title. Re-enter to check the stone count. Disconnect pauses until explicit resume. The quarry uses a separate local save. Keep the same origin, package identity and WebView profile. Never clear site data for an update.

The 12 NPCs have two captioned lines each. No recordings ship. Microphone input is disabled in the shell. This greybox is solo and does not connect to production accounts or realms. Physical Series X performance, suspend, audio and persistence across an MSIX upgrade remain unverified. Retain the [Godot MIT licence and component notices](https://godotengine.org/license/) in distribution.
