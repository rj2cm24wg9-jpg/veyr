# 0.2.61.0: ready to install, and what holds package 3

Read on 26 December 2026, 13:38 UTC. Godot is the primary game, Xbox first. Notes only, by the graphics session: it packages, uploads
and accepts nothing. The steps themselves are the texts in the Drive folder; this page does not replace them.

**Checked** = looked at for this page, in Drive, in the build's own files or in GitHub's records. **Reported** = another session's word,
not repeated here.

## Where it stands

| | | |
| --- | --- | --- |
| Install | **0.2.61.0**, waiting for Charlie's installation from Safari on an iPhone | |
| Seen on an Xbox | **No version of the Godot game is confirmed to have started on one** | Reported |
| Package 3 | **Not validated.** Not for Drive, not to be called ready | Checked, below |

## 0.2.61.0

| What | Found | |
| --- | --- | --- |
| Drive folder "Veyrmarch Godot 0.2.61.0 - READY TO INSTALL - 26 Dec" | 18 files, 4 of them in "ONLY FOR GOING BACK"; every one private | Checked |
| Game file in Drive | `Veyrmarch_0.2.61.0_x64.msix`, 145,447,909 bytes, the size of the build's file | Checked |
| SHA-256 of the build's file (run 51943408572) | `0c92cbb7a50888919f9b2fc4f9d0f8f55ce5fbf280ea8c34f18540bf9e6cbdb9`, as `SHA256SUMS.txt` says | Checked |
| The same of the copy in Drive | Only its size was compared; its checksum was not computed | Open |
| Commit `6a901f0ed` | `godot` green; `xbox-native` green with all 8 "like a console" jobs. They are stand-ins, not an Xbox | Checked |
| Two consoles, update over 0.2.51.0, way back | `xbox-two-consoles` run 51949967446 green, all 6 jobs, on Windows | Checked |
| Way back 0.2.61.1 | Checksum as listed. Its game, engine and data files are those of 0.2.51.0 to the byte | Checked |
| Acceptance, licences, nothing held inside | The validation, character and bundling sessions say yes | Reported |

## Charlie, in this order

1. Read `0 - READ FIRST, BEFORE YOU UPDATE.txt`. It was added after the others, and `1 - INSTALL.txt` does not mention it.
2. Veyrmarch Godot is on the Xbox already and starts? Walk back to Hearthfen, then Menu, Save. A journey saved where the new cave opens
   can load with the hero stuck in the ground (reported).
3. Copy the saves to the iPhone, one folder for each console. In the Device Portal the bin stands beside the disk: never press it.
4. Install over the old version. **Do not uninstall it: that deletes the journey.** The browser game's app is another one and stays.
5. View details: version 0.2.61.0, **App type: Game**.
6. Do the same on the second console. The network language went from 1 to 3 (checked), so 0.2.61.0 and 0.2.51.0 cannot play together.

**He should see** a title picture for a while, then Hearthfen, with the old journey if there was one. A new journey hears the bell by
itself after about a quarter of a minute. Goblins, Cookie, houses and weapons are still simple shapes, and only Cookie can be fought as a
boss: that is this version, not a fault. The new look of Hearthfen is not in it.

**He should send** whether it is a Series X or S, whether the title and Hearthfen came, whether five minutes of walking went well, a
photo, and `start.log`, also when all went well. After a failure fetch `start.log` first, before the next start.

**Stop and ask** when the update is refused (photo of the code; change no setting, do not uninstall), when the journey is not the old one
(quit, do not play on), or when saves are there but cannot be downloaded.

## Going back

- Only when 0.2.61.0 is worse than 0.2.51.0 was on that Xbox. Logs first, then the saves, then **0.2.61.1** from "ONLY FOR GOING BACK",
  on both consoles.
- Not the file of 0.2.51.0 itself: a lower number is expected to be refused.
- Holes and caves dug outside the copper hill are lost once the older game saves, also after updating again. Only the copy keeps them
  (reported).
- Tried on Windows, never on a console.

## The gate for package 3

`main` at `3acbf4a96` is not it. Checked at 13:38 UTC:

| Must be true, all on one and the same commit | `3acbf4a96` |
| --- | --- |
| `godot` green | **No.** Run 51954074612: `page_tests`, 67 checks, 2 failed, in `_behind_a_menu` (Play together, Write to friends) |
| `xbox-native` green with every "like a console" job | Yes, run 51954065683, 8 of 8. It does not make up for the line above, and a new head needs its own |
| Validation session accepts that `.msix` by its SHA-256 | No acceptance seen |
| `xbox-two-consoles` green over 0.2.61.0, journey kept, with a way back numbered above it | No run seen |
| Licences and held files cleared for what is new in it | No clearance seen |
| Then Muse uploads the whole set, and sizes and checksums are compared with the records | Not before all of the above |

The fix of `_behind_a_menu` belongs to the two-console multiplayer session, what the failure means to the validation session. Two more
things to know:

- Package 3 must be numbered above 0.2.61.1, so that it also goes over a console that went back.
- The new look of Hearthfen comes last and has never run on a console. No head of it that is red on GitHub should go in: `ec08dda00` and
  `1631abb23` were red, one check each. `fe233f423`, the map graphics session's branch that holds the same look, was green, but is not on
  the newest `main`.
