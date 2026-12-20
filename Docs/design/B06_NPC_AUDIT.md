# B06 · NPCs and companions — shipped NPC audit

[B06 #43](https://app.notion.com/p/43c9e6f3587b81958cb0e5cbeacba90c) is Queued with no agent or branch in Notion. Its next action is to follow a villager through day and night, change reputation, and verify dialogue and recruitment persist. B05 #42 has a B3 audit at `d3be7b0`; both full items still list W09 as a dependency. No elite fallback is needed.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This audit uses the shipped clock, villager routes and dialogue on a fresh solo save. It does not add a reputation or recruitment system, change gameplay, or require the unlanded W09 caller.

From `web/` with a production preview running, use `node scripts/b06-npc-audit.mjs --out <evidence-dir>` and repeat with `--mobile`. Pass `--url` for a non-default port. The script holds the test hour per frame because the solo heartbeat normally resynchronizes the clock. It checks that Mara starts more than 4 m from home at 13:00 and reaches within 0.4 m of home at 23:00. Separately, it completes Tanic's first conversation, waits for the device snapshot transaction, then re-enters the same save and checks his follow-up rather than the first greeting.

Desktop and emulated mobile both measured Mara at `(9.40, 7.40)` by day and `(12.09, 15.87)` at night, and showed Tanic's flint-and-wood follow-up after reload. Both reported no browser errors. Each run captures the forge by day, the home approach at night, and the dialogue after reload.

This verifies the shipped schedule and one quest dialogue flag, not free-running clock synchronization, generic dialogue memory, reputation, recruitment, or multiplayer.
