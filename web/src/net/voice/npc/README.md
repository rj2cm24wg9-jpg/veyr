# NPC voices

This folder has no side effects on game state. A host must import it, supply the current NPC and mount captions. Nothing starts a microphone on import. No changes to save data, input bindings, proximity chat or quest progression are needed here.

## Muse batch

Use Node 24 and Python 3.10+ in this directory. Both offline commands run without keys or network access.

```sh
python3 generate.py
python3 generate.py --manifest > npc-plan.json
```

The second exports the complete JSON clip plan for review. It contains no audio or evidence of paid generation. There are 41 NPCs. The estimate counts Unicode characters once per unique voice and line using standard premade voices and Multilingual v2 at one credit per character. Each clip belongs to exactly one batch. These are estimates, not account readings.

| Batch | Coverage | Rows | Clips | Estimated credits |
| --- | --- | ---: | ---: | ---: |
| story | Greetings, quest conversations, graphs, hails and boss dialogue | 444 | 422 | 28,027 |
| replies | Spoken fallback, work and farewell responses | 123 | 57 | 1,292 |
| states | World flags and the bell aftermath | 34 | 34 | 2,475 |
| progress | Quest level warnings, handovers, item counts and Ember | 83 | 83 | 4,230 |
| ambient | Injuries, weather, time and trophy reactions | 607 | 498 | 26,488 |
| rumours | Hidden places | 385 | 198 | 20,466 |
| renown | All three ranks of each mark | 1,365 | 702 | 43,830 |
| **Total** | | **3,041** | **1,994** | **126,808** |

The account ceiling is the smaller of 131,000 and the subscription limit. A completely unused 131,000 allowance would leave 4,192. Use the live reading to decide what fits. No purchases, overage, upgrades or new subscriptions.

### Voice assignments

| Premade profile | Voice ID | NPC IDs |
| --- | --- | --- |
| Adam | `pNInz6obpgDQGcFmaJgB` | hale, brannoc |
| Alice | `Xb7hH8MSUJpSbSDYk0k2` | mara, watch4, phem |
| Bella | `hpp4J3VqNfWAUOO0d1Us` | wenna |
| Bill | `pqHfZKP75CvOlQylNhV4` | penn, gorse |
| Brian | `nPczCjzI2devNBz1zQrb` | voss, caldus |
| Callum | `N2lVS1w4EtoT3dr4eOWO` | guard1, watch2 |
| Charlie | `IKne3meq5aSn9XLyUdCD` | corrin, hob |
| Chris | `iP95p4xoKVk53GoZ742B` | watch1, tam |
| Daniel | `onwK4e9ZLuTAKqWW03F9` | bramble, ivo |
| Eric | `cjVigY5qzO86Huf0OWal` | holt, bran |
| George | `JBFqnCBsd6RMkjVDRZzb` | tanic, v1, aldo |
| Harry | `SOYHLrjzK2X1ezoPC6cr` | guard2, watch3 |
| Jessica | `cgSgspJ2msm6clMCkdW9` | child2 |
| Laura | `FGY2WhTYpPnrIDTdsKH5` | elspeth, liss |
| Lily | `pFZP5JQG7iQjIQuC4Bku` | sera, maree, wenda |
| Matilda | `XrExE9yKIg1WjnnlVkGX` | miners_wife, ros, merren |
| River | `SAz9YHcvj6GT2YYXdXww` | child1, kit |
| Roger | `CwhRBWXzGAHq8TQ4Fs17` | v3, odo |
| Sarah | `EXAVITQu4vr4xnSDxMaL` | v2, nell, nell_abb |

### Paid run and review

1. Verify the Creator receipt, commercial game use, model and each voice's availability, non-Beta status and standard rate on generation day. Regenerate anything made free or before paid activation. Never copy old renders into this batch. The script conservatively accepts 24 Dec 2026 UTC through **before** 24 Jan 2027 UTC and also checks the live billing cycle.
2. Use one operator, one checkout and a dedicated key restricted to subscription read and TTS. Disable overages and set the key's credit limit to the remaining authorized amount. Pause other usage during generation. The account API cannot reserve credits atomically. Supply only the process environment variable `ELEVENLABS_API_KEY` from a secret manager. Never set a Vite variable or put the key in files, command arguments or chat.
3. Read the meter with `python3 generate.py --balance`. Once verified, run `python3 generate.py --generate --confirmed-commercial-non-beta` for all seven batches. If the whole plan does not fit, use `--batch story` or another table name on each command, starting with story and replies. The script checks the whole selected cost against the account before posting anything. Only scripted NPC text goes to ElevenLabs. No speech or transcript from players goes to the generator. Record the printed usage counts before and after, verify the delta in the dashboard and retain the private receipts. An estimate is never proof of spend.
4. A missing meter, changed rate, delayed update, timeout or existing output stops the batch. Do not retry a charge or delete a partial directory. Reconcile receipts, provider history and any pending request first. No automatic resume. A second checkout cannot see a previous run.
5. Only a successful batch writes `paid-batch/<batch>/manifest.json`. Run `python3 generate.py --verify` with ffprobe on PATH, optionally adding `--batch story` for a single batch. It checks exact manifests, files, audio hashes, MP3 format, sample rate, positive duration, receipt dates, model, voice, tier and deltas. Compare receipts with dashboard history. Listen to at least one line per NPC, every quest branch transition and all flagged clips for missing words, clipped ends, names, consistent voices and matching subtitles. Verify that the assigned voices fit the cast, especially child roles. Clear the asset register before release. Keep receipts private. In the host asset pipeline flatten the approved MP3s into one directory and concatenate the corresponding manifest arrays. Filenames are unique across batches. Output is gitignored.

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

Provide a target with `npcId`, current nonnegative world-unit `distance` and optional `questState`. Return undefined when interaction ends. Use the exact eligible state selected by the game, never player input. Examples are `flag:gate`, `graph:hello`, `q_ashen:offer` and zero-based `<questId>:step:<index>`. Routing picks a single reply. For complete conversations keep the game's line order and choice checks. Use `play` for every host-selected line, including any new dynamic lines outside the plan. It captions first even when playback is unavailable, blocked or inaudible. Gain is sampled at reply start. Render captions as text.

In NPC focus, reserve standard Xbox LB + R3 only when free under custom bindings. Suppress competing proximity transmission and controller actions while that chord owns input. On remap use `mic.update(held)` with the host binding instead of polling. Call `mic.cancel()` on target change and `mic.optIn(false)` on revocation. No consent persists.

Browser SpeechRecognition may use a remote service. The adapter requires explicit on-device support (`processLocally`) and a working local en-US pack. Unsupported browsers, missing permissions and some WebView2 runtimes require typed input. No cloud fallback, automatic pack download, audio recorder, transcript log or storage. For local Whisper, import `localWhisper` from `./whisper.ts` and pass `localWhisper(nativeHost)` as the fourth argument to `pushToTalk`. Implement `WhisperHost.listen(signal)` in the native host. It returns an object with `finish()` which releases input immediately and resolves the decoded text. The abort signal cancels capture and pending inference. Use a bundled licensed model, feed transient mono 16 kHz PCM only while pressed, stop tracks on release, deliver one final result, then clear buffers. Abort must stop capture and discard pending results. This is an adapter contract, not a bundled Whisper engine.

## Checks

```sh
node --test npc.test.ts whisper.test.ts
python3 -m unittest test_generate.py
```

Python tests use fake meter readings. They never contact ElevenLabs.
