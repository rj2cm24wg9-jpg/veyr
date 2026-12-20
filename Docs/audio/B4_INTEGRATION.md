# B4 audio integration

This is a code-only reconciliation of the B4 branches from main `0dc5edd`. The delivered audio is inherited unchanged. Existing credits, asset register rows and source/delivery locks remain the provenance records.

## Cue precedence

- A bow plays its release and bow impact, not a melee swing or a second crit impact. Known plate/mail contacts use the armour cue; other melee contacts use the weapon/surface cue, then the generic hit or crit. A guarded blow plays the block cue rather than a second body-impact sound.
- On a mob attack, use a mapped creature cue, otherwise the mob's mapped weapon swing, otherwise a generic swing.
- A portal arch uses spatial fixture travel audio instead of the generic realm departure. Other cross-zone doors retain departure; arrival and waystone recall are separate beats.
- A quest transition with a quest/chapter stinger does not also play UI quest feedback; UI feedback remains a fallback. Crafting uses the station-specific cue when known. Weather uses the typed precipitation and wind state.
- Dedicated elite motifs take precedence over the shared fallback. A boss-specific victory sound takes precedence over the soundtrack fanfare on that reward screen; the general fanfare remains available for other victories and endings. When elite and quest/realm ducks overlap, use the stronger music reduction rather than multiplying both.

Bram's spawn gap remains unchanged. Named Waylay and Tollbreaker hooks await their gameplay producers; bird takeoff, ambiguous fixtures, steed vocals, swimming, quest failure, fish catch, soil excavation, place thresholds and seasons still lack corresponding transitions. See the catalogue notes for outstanding Charlie listening checks.

Existing ElevenLabs sound effects and ambience were preserved. The four held ElevenLabs music tracks are not in the production build; see `AUDIO_MANIFEST.md` and the rights records for release status. Browser verification does not replace headphone and phone-speaker listening checks.
