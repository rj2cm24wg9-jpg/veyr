# Elite encounter stingers

Drive-first: folders 12 (boss and musical discovery) and 13 (creature/boss and combat effects) were checked. The two cues are non-overlapping excerpts of one previously unused recording. No existing boss, combat, portal/quest or soundtrack recording is reused.

| Cues | Exact Drive path under Veyrmarch Master Asset Library | Drive ID | Publisher / licence |
| --- | --- | --- | --- |
| Engage, defeat | `12 — Music and Soundtracks / 07 Boss and Grave King / fearme31_0.ogg` | `1fEjyUDvDoV8qG8hm7UuYIePGOzZhK8Tu` | [Fear Me](https://opengameart.org/content/fear-me) by Centurion_of_war, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The publisher's attachment is 1,246,558 bytes and its SHA-256 matched Drive file metadata: `1ce69398a2519c4632859ca0b4e38efa14f9e407636fc884e6378fe95f095bc6`. Only delivery encodings are committed. Engage uses 0.05–2.30 s; defeat uses 35.35–38.35 s. Both have short fades, use 48 kHz stereo, and target Opus 128 kbps and AAC-LC 160 kbps. Measured format differences are 0.2 LU per pair. Total: **197,106 bytes** (Opus 92,536; AAC 104,570). See the lock for exact processing, per-file bytes and SHA-256.

## Hook and producers

- `Audio.elite({ elite, type: "engage" | "defeat", at })` uses the spatial effects bus and existing event deduplication. Playback lazy-loads, synthesizes when the recording is not decoded, and briefly lowers music and ambience without relaxing combat ducking.
- The mob loop tracks one local encounter across chase, tells, attacks and recovery. It emits defeat only for an engaged mob and resets on idle/death. Includes kennelmaster, rocking horse, standard bearer, grave confessor, witch and Ironclad Warlord. These actors have no discrete elite phase or enrage state; no health threshold or unused recording was added. The established map and tutorial classifications are unchanged.
- The boss arena loop preloads on local activation and observes one state stream (runner simulation or applied snapshots), dispatching tell entry, numeric phase advances, explicit enrage and dying. Existing attack Foley and intro bell are unchanged. Confirmed encounter finish and rematch win substitute the boss victory cue for generic reward audio. Already-cleared loads, remote finishes with no observed local fight and abandoned rematches do not play victory.

## Release

No source audio or new uncleared material. Existing uncleared baseline material is still on release hold. Charlie’s human ear-checks are owed: elite engage readability and defeat tail against mob Foley, whether the shared motif fits each elite, duck timing/recovery, and boss tell/phase/enrage/death/victory balance on headphones and phone speakers. Browser evidence is not an ear-check.
