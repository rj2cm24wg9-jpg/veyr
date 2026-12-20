# The Second Bell — storyline audio

[Master storyline](https://app.notion.com/p/43c9e6f3587b81338d38dc89b1d05c90) supplies the planned sequence. [Campaign implementation](https://app.notion.com/p/43c9e6f3587b81c3a673d43b9d39ecc6) distinguishes it from current saves. This slice does not make planned fights playable, change requirements, edit terrain, or introduce a progress field. The gameplay priority remains the [terrain pilot](https://app.notion.com/p/43b9e6f3587b81269165cec548e31dd9).

| Act | Theme | Existing quest-book presence activating music |
| --- | --- | --- |
| I — The bell with no rope | Skye Cuillin | `q_cookie` |
| II — A good dog | Stealth in the Woods | `q_collar` |
| III — Everyone accounted for | Clash Defiant | `q_causeway` or `q_keep` |
| IV — The passenger | Oppressive Gloom | `q_wasteland` |
| V — The last order | Celtic Impulse | No producer; shipped Stevie is optional. |

The highest present mapped quest selects the act; restoring a save selects its music without playing chapter stingers. Act themes run in calm outdoor scenes and yield to combat and bosses. The existing deck crossfades, mute, and synth fallback apply. These full recordings have a 2 s playback outro and a 6 s gap rather than a hard loop. Chapter stingers share the music volume, load on first use, and replace generic quest sounds for the same transition. Objective and ending-screen feedback are unchanged. When integrating the portal/quest branch, keep one stinger dispatch for these events rather than stacking `questStinger` and `storyline`.

| Chapter | Act | Existing producer and stinger coverage |
| --- | --- | --- |
| 1. Cookie | I | `q_cookie` start and completion |
| 2. Bram | I | None; existing boss is optional |
| 3. The Shift Below | I | None |
| 4. The Keeper of Tolls | II | None |
| 5. Boe | II | `q_collar` start and completion |
| 6. Mother of the Weir | II | None |
| 7. The Reed Marshal | III | None |
| 8. The Keeper of the Dry Page | III | None |
| 9. The Widow of the Kiln | III | None |
| 10. The Hollow Choir | III | None |
| 11. Finlay | III | `q_keep` start and completion |
| 12. The Last Passenger | IV | None |
| 13. The Grave Confessor | IV | None; bone gate is a `q_wasteland` objective |
| 14. The Grave King | IV | `q_wasteland` completion only; its start predates the Confessor |
| 15. Stevie | V | None; the optional fight is not the planned final and hardest fight |

All sources cost £0. Drive folder 12 listed successfully; five sources matched their publisher copies by SHA-256. Clash Defiant uses the publisher bytes, with no verified full Drive hash (connector size limit). The current Mythica publisher download matches Drive; the older staged publisher variant was not used. Stingers are separate 0.00–2.80 s and 18.00–22.10 s excerpts of Mythica, with fades and no loops. See [credits](../../AUDIO_ASSET_CREDITS.md), [asset register](../art/ASSET_REGISTER.csv), and [lock](../../tools/audio02/storyline-audio.lock.json) for exact Drive paths/IDs, creators, licence evidence, changes, gains, and hashes. No existing recordings were deleted or overwritten.

Charlie still owes the headphone and phone speaker pass: act fit and separation, return from combat and bosses, stinger timing against dialogue and UI, quiet section audibility, and tails and gaps. Act V gameplay verification waits for its campaign producer.
