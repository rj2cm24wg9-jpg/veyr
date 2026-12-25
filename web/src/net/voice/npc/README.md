# NPC voices

This folder has no side effects on game state. A host must import it, supply the current NPC and mount captions. Nothing starts a microphone on import. No changes to save data, input bindings, proximity chat or quest progression are needed here.

## Muse batch

Use Node 24 and Python 3.10+ in this directory. Both offline commands run without keys or network access.

```sh
python3 generate.py
python3 generate.py --manifest > npc-plan.json
```

The second exports the complete JSON clip plan for review. It contains no audio or evidence of paid generation. The first batch covers 41 NPCs, 601 rows and 519 unique voice/text pairs. At one credit per character for Multilingual v2 with standard premade voices the estimate is **31,930 credits**. The batch maximum is 33,000. The account ceiling is the smaller of 131,000 and the subscription limit. These are estimates and ceilings, not account readings.

1. Verify the Creator receipt, commercial game use, model and each voice's availability, non-Beta status and standard rate on generation day. Regenerate anything made free or before paid activation. Never copy old renders into this batch. The script conservatively accepts 24 Dec 2026 UTC through **before** 24 Jan 2027 UTC and also checks the live billing cycle.
2. Use one operator, one checkout and a dedicated key restricted to subscription read and TTS. Disable overages and set the key's credit limit to the remaining authorized amount. Pause other usage during generation. The account API cannot reserve credits atomically. Supply only the process environment variable `ELEVENLABS_API_KEY` from a secret manager. Never set a Vite variable or put the key in files, command arguments or chat.
3. Once verified, run `python3 generate.py --generate --confirmed-commercial-non-beta`. Only scripted NPC text goes to ElevenLabs. No speech or transcript from players goes to the generator. Record the printed usage counts before and after, verify the delta in the dashboard and retain the private receipts. An estimate is never proof of spend.
4. A missing meter, changed rate, delayed update, timeout or existing output stops the batch. Do not retry a charge or delete a partial directory. Reconcile receipts, provider history and any pending request first. No automatic resume. A second checkout cannot see a previous run.
5. Only a successful batch writes `paid-batch/manifest.json`. Review voice assignments and pronunciation, verify paid provenance against `receipts.jsonl` and clear the asset register before release. Keep receipts private. Supply only approved MP3 files and manifest to the host through its asset pipeline. Output is gitignored.

## Talk and listen

```ts
import { bindXbox, pushToTalk, speaker } from "./index.ts";

// The host loads an approved manifest, or passes [] for captions alone.
const voice = speaker(showNpcSubtitle, clips, "/audio/npc/");
const mic = pushToTalk(currentNpc, voice.reply, showTextInput);
const detach = bindXbox(mic, getActiveController);
// Only on explicit user consent
mic.optIn(true);
// Existing interaction displays each story line through voice.play(target, line).
// Typed questions can call voice.reply(target, text) with the mic off.
// When leaving NPC interaction
detach();
voice.stop();
```

Provide a target with `npcId`, current nonnegative world-unit `distance` and optional `questState`. Return undefined when interaction ends. Use the exact eligible state selected by the game, never player input. Examples are `flag:gate`, `graph:hello`, `q_ashen:offer` and zero-based `<questId>:step:<index>`. Routing picks a single reply. For complete conversations keep the game's line order and choice checks. Use `play` for every host-selected line, including dynamic progress, rumours or weather outside this batch. It captions first even when playback is unavailable, blocked or inaudible. Gain is sampled at reply start. Render captions as text.

In NPC focus, reserve standard Xbox LB + R3 only when free under custom bindings. Suppress competing proximity transmission and controller actions while that chord owns input. On remap use `mic.update(held)` with the host binding instead of polling. Call `mic.cancel()` on target change and `mic.optIn(false)` on revocation. No consent persists.

Browser SpeechRecognition may use a remote service. The adapter requires explicit on-device support (`processLocally`) and a working local en-US pack. Unsupported browsers, missing permissions and some WebView2 runtimes require typed input. No cloud fallback, automatic pack download, audio recorder, transcript log or storage. For local Whisper, supply a fourth argument to `pushToTalk` returning a fresh LocalRecognizer backed by whisper.cpp in a native host or WASM worker. Use a bundled licensed model, feed transient mono 16 kHz PCM only while pressed, stop tracks on release, deliver one final result, then clear buffers. Abort must stop capture and discard pending results. This is an adapter contract, not a bundled Whisper engine.

## Checks

```sh
node --test npc.test.ts
python3 -m unittest test_generate.py
```

Python tests use fake meter readings. They never contact ElevenLabs.
