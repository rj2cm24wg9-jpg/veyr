# NPC voice handoff

This directory is an offline casting pipeline and an optional Godot web module. No game entry point loads it yet. It contains no audio, API credentials, approved casting or new game lore.

## Coverage and schema

Run from web/src/net/voice/npc using Node 24 and Python 3.11+. Run `node catalogue.mjs` to verify the snapshot and `node catalogue.mjs --write` only after reviewing source changes. The five NPC arrays in play/npcs.ts and world/zones/*_npcs.ts yield 41 speakers. Check new rosters separately when integrating with newer main or Godot. The collector uses game data at build time only.

manifest.json is an array of Line objects (dialogue.ts). Every entry has a unique id (speaker, state, zero-based line index), stable npc ID, display name, role, profile key, questState selector, exact line and matching subtitle, range in metres and clip key. Range 12 m is a proposed default. The clip key hashes speaker and exact text, so repeated lines share one file without conflating speakers. Different casts must be staged as separate batches. No inferred actor identities or clones.

Includes idle and flagged dialogue, scripted topics, dialogue graph nodes, offers, ready steps, NPC turn-ins, named hails, boss reactions, wife beats and road branches. Coverage is by speaker, not every possible utterance. Generated inventory counts, level warnings, narration, player choices, generic weather and trophy inserts and unmapped crowd chatter remain caption-only. q_wasteland ends on a boss step without a speaking NPC. Its two thanks lines need a speaker/trigger decision. Keep existing quest and story decisions intact. Review candidate lines for unreachable states and the intended speaker before rendering.

## Muse production gate

1. Run `python3 -B generate.py` offline. 444 state entries deduplicate to 422 clips, 27,829 Unicode characters at one credit each. The allowance is 33,000 of at most 131,000. No API quote is available here. This is exact input arithmetic, not a guaranteed invoice. If an exact provider quote is required, hold generation until confirmed. Do not enable overage. No automatic paid retries.
2. Before generating, search the Master Asset Library and Meshy folders for existing cleared recordings, check each licence and obtain Charlie's recorded commercial exception for ElevenLabs outputs. Do not infer CC0 or CC-BY. Use only non-Beta assets generated during the verified active Creator period, 24 Dec 2026 through 24 Jan 2027 UTC inclusive, shortened to the actual entitlement if necessary. Keep pre-paid/free-tier music quarantined. Regenerate required music separately as new original work under paid commercial terms after approval. A later subscription does not retroactively clear old files. This runner does speech only.
3. Outside the repository prepare cast.json keyed by every profile. Each value must contain voice_id (20 alphanumeric characters), commercial true, beta false, rate 1 and evidence (reference to commercial rights and reviewed voice provenance). Review all roles, including children, with authorised performers or licensed stock voices. Verify eleven_multilingual_v2 is still generally available at the stated rate. Confirm the balance and paid dates directly. The script cannot independently verify voice rights.
4. With an exclusive account window and the environment variable ELEVENLABS_API_KEY provisioned privately, run only after approval
   `python3 -B generate.py --generate --cast /private/cast.json --out /private/new-batch --approve-estimate 27829`.
   Use a new external directory. The script checks subscription and remaining capacity, writes pending receipts before requests and compares account deltas and available character-cost headers. A timeout, delayed meter or unexpected charge stops the run. Never restart a partial batch with a new directory. Reconcile pending request IDs and balance in the dashboard first. Report actual usage from ledger and provider history, including any uncertain final request. Archive receipts, rights evidence and reviewed outputs in the private vault. Never ship receipts or cast data. Stage approved clips only at ./npc-voice/<clip>.mp3 alongside the web export.

## Godot web contract

From web run `node_modules/.bin/esbuild src/net/voice/npc/shell.ts --bundle --format=iife --global-name=VeyrNPC --target=es2022 --outfile=/tmp/npc.js`. Include npc.js before engine startup and load the manifest as JSON text. No provider key reaches the client.

```gdscript
var npc = JavaScriptBridge.get_interface("VeyrNPC").create(manifest_text)
# Only while the quest engine actually offers Mara's quest
npc.open(JSON.stringify({"npc":"mara", "listener":listener, "source":speaker,
    "choices":{"quest":{"id":"mara.q_mara.offer.0","questState":"q_mara.offer"}}}))
npc.choose("quest")
var hud = JSON.parse_string(npc.poll())
```

Use listener and source positions in metres as in the parent bridge (listener also needs rightX and rightZ). Supply the legal current line for greet, quest, trade or repeat. The engine resolves graph conditions, party eligibility and quest progression. Speech cannot execute gameplay actions. Poll for caption, audio and mic. Render caption as plain text immediately and keep visible through audio failure. Gain and pan are calculated at reply start. On movement out of range, state change, actor change or zone transition call close and re-open with a fresh scene. Use dispose on teardown.

Mic starts off. Suspend multiplayer capture via leaveVoice before NPC input. Never bind party PTT and NPC PTT simultaneously. Use explicit optIn(true), then down on a fresh controller press and up on release. Call cancel on pad loss, pause or interrupted input. Use close on exit. A browser may require a user click for audio. Local-only SpeechRecognition needs processLocally support and an installed en-GB pack. No cloud fallback, transcript logging, stored recordings or automatic language downloads. Browser/WebView2 support and Xbox headset permissions vary. Keep controller choices available at all times. Native Xbox needs a platform adapter. A possible future local Whisper adapter would use a reviewed offline model, transient in-memory buffers, the same intent allowlist and measured console latency and memory before adoption. No model is bundled.

## Checks

- `node --experimental-strip-types --test npc.test.ts`
- `python3 -B -m unittest test_generate`
- `CHROMIUM_PATH=/usr/bin/chromium node smoke.mjs`

Verify approved clip pronunciation, gain, interruption, real recognition, controller release, permissions and subtitle readability on Series X before release. The browser smoke intentionally serves a missing clip.
