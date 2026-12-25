# Hearthfen on the Xbox development shell

Use Godot 4.7.2 with its matching official Web templates. From this directory run

    mkdir -p build
    godot --headless --export-release Web build/index.html
    python3 web_check.py
    python3 -m http.server 8181 --bind 127.0.0.1 --directory build

For local desktop verification open http://127.0.0.1:8181/index.html. The Xbox package cannot navigate to this address. The shell reviewed at 9b063c02 starts at its configured HTTPS home and restricts navigation to the same scheme, host and port. A future authorised integration must serve the entire build directory together on that origin, for example under /godot/, and navigate the top-level view to /godot/index.html. Do not run it in an iframe or behind the Three.js menu. This branch changes neither the home route nor the shell.

- Keep relative filenames, case and trailing directory slash. Serve .wasm as application/wasm, .pck as application/octet-stream and JS including worklets as text/javascript. Exclude these routes from SPA fallback and stale service worker responses. Publish the matching set atomically. Revalidate unversioned files.
- Require WebGL 2, WebAssembly, browser storage and canvas focus. Allow the generated inline bootstrap via a matching CSP hash or nonce, same-origin requests and WASM compilation. Check IndexedDB persistence after closing the shell. Do not erase site storage to recover startup.
- Single-threaded compatibility renderer. No SharedArrayBuffer, pthreads, COOP/COEP requirement or isolation service worker. Do not turn threads on without verifying crossOriginIsolated, COOP same-origin and COEP require-corp or credentialless, all resource policies and WebView2 support.
- The injected shell bridge provides navigator.getGamepads() and posts ready. Do not add another reader. Check a neutral sample, A, B, Menu, loss/rest, focus return and a fresh press. Verify renderer and input on the actual device. Browser emulation cannot prove Xbox speed or capture unsampled taps.

## Controller checks

D-pad moves the selection, A chooses, Menu opens diagnostics, and A there restores Low. In the quarry use View for first person, X to mine ahead and Y for inventory. Menu then Y shows offline chat. Left and right choose a phrase, A tries to send, B closes. Resume with Menu. Reopen the same origin to verify the stone count after IndexedDB sync.

The chat adapter follows Task A at 6fc9f1b4. It emits method names and argument arrays for a future multiplayer host. No bridge is attached in solo. An authorised online implementation must own consent, trust lists, room updates, voice1 signalling, connection loss and microphone permissions. Never put voice data in save files or diagnostics. No PTT button has been reserved.

## Repeatable Xbox bridge smoke test

The test reads the unmodified bridge from the shell commit. Fetch that history if missing. Use Node and the repo's Playwright dependency. From godot/ run

    git fetch origin claude/xbox-dev-shell
    git fetch origin codex/xbox-proximity-voice
    mkdir -p build/host build/adapter
    git -C .. archive 833e65b0 web/src/net/voice | tar -x -C build/adapter
    ../web/node_modules/.bin/esbuild build/adapter/web/src/net/voice/npc/shell.ts --bundle --format=iife --global-name=VeyrNPC --target=es2022 --outfile=build/npc.js
    godot --headless --export-release Web build/host/index.html
    GODOT_WEB_DIR=build/host python3 web_check.py
    python3 -m http.server 8181 --bind 127.0.0.1 --directory build

In another terminal from godot/ run

    NPC_HOST=build/npc.js SHOTS=build/smoke node xbox_smoke.cjs

Set CHROMIUM_PATH for system Chromium or PLAYWRIGHT for a separate absolute module path. The smoke test opens an isolated local browser profile. It uses simulated Windows button flags and checks the canvas accessible name after each transition. It allows multiple animation frames for each input. This tests routing, not very short taps or real hardware latency.

In play, losing the last pad or application focus pauses the slice. Reconnect does not resume. While paused, physical X (keyboard F) restores Low without leaving the world. Menu resumes. Browser storage is origin-specific. Do not switch hosts or ports when checking persistence.

## Save and return

Menu then View (keyboard Esc then V) unloads the quarry and returns to the 2D Low menu. Enter again to reload the same local quarry. Y opens the bag with stone and remaining blocks. A failed local write leaves the cell, collision and inventory unchanged. Check storage and retry mining. A session-only warning means the browser cannot guarantee persistence. A successful local write is not confirmation of an asynchronous IndexedDB flush.

Run the isolated save failure and recovery checks with `godot --headless --script res://loop_tests.gd`. They use temporary save paths and never modify the player's quarry.

## Hearthfen conversations

The 12 village IDs come from web/src/game/play/npcs.ts on main at 42561bd2. Godot stages them in the quarry for this greybox. A / E starts or advances dialogue, B / Space closes it. Swapping A and X moves talk to X. During dialogue use Y / I once to opt into local speech input, then hold it on a fresh press and release to finish. No host means subtitles only. Move away, time out, pause or lose focus to interrupt.

village_lines.json contains 24 existing entries from web/src/net/voice/npc/manifest.json on codex/xbox-proximity-voice, verified against 2bb63083. Use the first two HAILS per speaker except miners_wife, whose first two bell.initial entries introduce the bell. This does not advance any quest. Import only approved recordings at res://voice/<clip>.mp3 before exporting. The spatial player follows the selected speaker and uses the manifest range. Missing clips stay silent.

The optional Web host uses Task A at 833e65b0. For an approved build, load the bundled npc.js before the engine in the same top-level page. Supply approved MP3s under ./npc-voice/<clip>.mp3 for this host. Without the host the game uses imported local audio or subtitles. The standalone ZIP does not bundle a recognizer or recordings.

VeyrNPC.create receives the manifest subset. open receives speaker, source, listener and the current greet/repeat line only. choose resolves captions and spatial audio. No quest, trade, inventory or reward action is exposed. Voice uses optIn, down, up, cancel, close and dispose. The host requires local-only recognition and explicit permission. No automatic language downloads. The smoke test uses Task A with simulated local recognition and an empty audio response to test fallback without a microphone or audio service.
