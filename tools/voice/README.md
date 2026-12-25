# How Veyrmarch speaks

Everybody in the game speaks from recordings made beforehand. The game never calls a service: it looks a line up by who
says it and the words (`web/src/voice/key.ts`), and plays the file if there is one. A line without a recording is simply
read, so words can change at any time and nothing breaks. Until a boss has been recorded his lines are read out by the
player's own device, where it has a voice, as they were before there were recordings (`readOut` in `web/src/voice/speech.ts`).

Everything here is generated from data and held together by one test (`web/src/voice/pack.test.ts`).

| File | What it is |
| --- | --- |
| `cast.json` | who speaks: the character, how they sound, and the voice they were given |
| `delivery/<who>.json` | how lines are to be said: the shown line, and the same line directed |
| `lines.mjs` | every line the game can say, read out of the game itself, and how much of it is recorded |
| `delivery.mjs` | checks that the directed words are the shown words |
| `script.mjs` | prints the script for people to read: the characters, what you can ask them, what is overheard, the bosses |
| `plan.mjs` | what has to be recorded now, what it would cost, and the batches to record it from |
| `ingest.mjs` | takes the finished takes in: cuts, levels and encodes them, and writes the manifest |
| `manifest.json` | every recording and everything about it (written by the tools; the source of the next two) |
| `build.mjs` | writes the list the game reads (`web/src/voice/pack.gen.ts`), which volumes Settings has a use for (`recorded.gen.ts`, beside it) and the rights register (`Docs/audio/VOICE_REGISTER.csv`) |
| `listen.py` | optional: hears the recordings back and lists the ones that say something else |
| `retired.json` | the last number of every recording that was dropped: if its line comes back, the next take goes on from there, so no name is ever used twice |
| `originals/` | the takes as they came. Ignored by git: keep them somewhere safe yourself |

Run everything from the root of the repository. It needs Node 22, `ffmpeg` and `curl`, and `npm ci` once in `web/`: the
lines are read out of the game's own modules.

```sh
alias voice='node --experimental-strip-types --no-warnings'
voice tools/voice/lines.mjs --place Hearthfen      # also --who mara, --own, --missing, --json
voice tools/voice/delivery.mjs
voice tools/voice/plan.mjs --place Hearthfen
voice tools/voice/build.mjs --check
(cd web && node --experimental-strip-types --test src/voice/pack.test.ts && npm run check:assets)
```

## To add or change a line

1. Write it where the game has it: `web/src/game/data/folk/<name>.ts` for a person's own words, `web/src/voice/scenes/`
   for people overheard, or the quest, conversation or table it belongs to. `lines.mjs --who <id>` shows it at once.
2. If it should be said in a particular way, add it to `delivery/<who>.json`. A line without direction is said as written.
3. If a line that was recorded has changed or gone, `build.mjs --prune` drops the old recording, and the direction of the
   old words has to go from `delivery/` too. The test names both.

A direction is the same words in the same order. You may add plain words in square brackets for how it is said
(`[deadpan]`, `[short pause]`, `[to herself]`), change the punctuation (`...` holds a pause), and put a word in CAPITALS.
One to three a line; nothing anybody does, and no accents. Never in the game's own line: it would be on the screen. When a voice gets a name wrong, put the sound between slashes
in place of the word (`/ˈkɒrɪn/`), exactly as it stands under `pronunciation` in `cast.json`: one name, one sound.

## To add a person

1. Give them words in the game (above), under a new id.
2. Give that id an entry in `cast.json`, with every field the others have. Write it before choosing a voice: it is what the
   voice is chosen by. `"voice": null` until then, and every tool says "not cast" and carries on.
3. Cast them with the owner: `"voice": {"id", "name", "source", "licence"}`. `source` says where the voice is from (the
   voice library, or designed for this game). `licence` is `confirmed` once the owner has confirmed what
   `Docs/audio/RIGHTS_ELEVENLABS_VOICE.md` asks; with any other word there, the asset gate keeps the recordings out. It can
   be confirmed, or taken back, after recording: run `build.mjs`, which carries the word into the register.
4. `tag` stays `""` unless the voice loses its accent: then it is one direction (`"[Welsh accent]"`) put before every line.
   `stability` and `similarity` go from 0 to 1. Changing any of these means recording that person again.

The people of Harrenvale, the Dark Mire and the Wasteland have their lines and no profile yet: `lines.mjs` lists them.

## To add a boss

Beyond the entry in `cast.json` (channel `boss`): say in `FIGHTS` in `lines.mjs` what is heard at the fight, and add the id
to `BOSSES` in `web/src/voice/speech.ts`, because a boss's line reaches the game without a name. `lines.mjs` stops and
says so until it knows a new boss. The line at the attack circles is read from `web/src/game/data/bosstune.ts`.

What is told about somebody, and not said by them, belongs to `narrator`. Boe is a dog: he never speaks, in any voice.

## To add a creature

Growls, howls and squeals are sound effects and are not made here (`web/src/audio/samples.ts`,
`Docs/audio/RIGHTS_ELEVENLABS_SFX.md`). A creature that says words is a person, or a boss, as above.

## To record

**Ask first.** Every take costs credits, and whether, what and when to record is the owner's decision each time. Show
them the table `plan.mjs` prints. Never go over the month's credits: overage is money.

Takes are made in the owner's ElevenLabs account through the connector in a Claude session, on one flow, so that every
prompt and setting can be looked up later.

1. `voice tools/voice/plan.mjs --place Hearthfen --max-credits <what was agreed> --out <an empty folder outside the repository>`
   writes files of at most 64 lines: who, the voice, the model, the settings, and the prompts in order.
2. `account_get_usage`: the plan is a paid one, there is no overage, and what is left covers the batch. If not, stop and say so.
3. `creative_create_flow`: one flow for the whole lot.
4. For each file: `creative_add_flow_list_node` (`modality: "text"`, the prompts as `items`, in order);
   `creative_add_flow_node` (`node_type: "tts"`, the file's model as `model_id`, its `voice_id`, and the settings as
   `model_parameters`, whose names `creative_get_model_schema` gives); then `creative_connect_flow_list` from the list to
   the speech node with `mode: "each"`.
5. `creative_run_flow_nodes` with `estimate_only: true`. If it is more than was agreed, ask again.
6. The same call to record, with `generations_count: 1`. **Never leave that out: speech makes two takes by itself, and
   costs double.** Then `creative_get_flow_run_status` until it is done. A slow answer is not a failure, and running a
   node again charges again.
7. Write the results down as `{"<key>": "<address>"}`, beside the batch and not in the repository: the addresses are
   signed. They should come in the order of the list. Nobody has tried that yet, so listen to the first, the last and one
   between before you trust it.
8. `voice tools/voice/ingest.mjs <batch.json> <takes.json> --flow <flow id> --made <date>`, then `voice tools/voice/build.mjs`.

For another take of a line, change its direction and plan again. For another take of the same direction, keep only that
line in the batch file and take it in again: it becomes the next version.

## To listen

Hear every new voice yourself before recording a second batch with it, and every take `ingest.mjs` says to listen to.
`<python with faster-whisper> -I tools/voice/listen.py <model folder>` then finds the takes that say other words. Last, in
the game, with the sound on: the greeting as you pass, the talk panel, a boss.

`ingest.mjs` brings everybody to the same loudness, a one-word line and a long one alike. If someone seems too loud in the
game, look at the mix (`web/src/voice/speaker.ts`), not at their files.

## What may never be done

- No real person's voice, living or dead, and no imitation of one: no cloning, and no direction that names anybody.
- No key, token or account detail in the repository. No signed address either.
- No call to the service from the game, a script or a test. No recording without the owner's word, and no overage.
- No voice for what is not said: narration never goes to the person whose name stands over it.
- No `.mp3` or `.wav` under `web/public`: Git LFS would swallow them.
