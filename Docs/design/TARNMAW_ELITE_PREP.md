# Tarnmaw — Hunting Grounds hound baseline

Fresh main: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`.

The [default tracker view](https://app.notion.com/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) showed 53 rows and no next page. Pushed W02 and E02/P04 heads have not changed: W02 has excavation but no fill transaction; E02/P04 do not supply an approved backfill material contract. W10 #15 remains on B3's existing branch; W01, W02, W04, W05 and W14/W06 already have lane work. S07 #51 has a B3 branch, Q08 #52 is in Astra review, and B09 #53 needs a decision.

The blank P07 and B04 tracker fields do not justify parallel work: B1 has HUD/crafting and farming branches, and B04 still depends on V09. No existing Tarnmaw branch was found.

Tarnmaw is an optional candidate based on the shipped Hunting Grounds hound `hh1`, not part of the 15-boss campaign. The solo fixture stages a fresh character 3.5 m from the authored 50 HP hound and waits for its attack tell. It sets up a sideways roll, uses Space on desktop or a touchscreen tap on emulated mobile, then requires a dodge action, movement, and no HP loss through the hound's recovery. Both runs moved 2.99 m and reported no browser console or page errors. Other hounds remain active; the desktop recovery frame includes another attack tell.

From `web`, build and start `npx vite preview`, then run:

```sh
node scripts/tarnmaw-hound.mjs --out /path/to/evidence
node scripts/tarnmaw-hound.mjs --mobile --out /path/to/evidence
```

Use `--url http://127.0.0.1:4176/` for a preview on port 4176. This is an encounter baseline, not new elite behavior or proof of normal progression access, physical-device input, rewards, or hosted combat. A variant on the existing key needs combat-owner agreement; a new key would need synchronized realm spawn data. Actor definitions, keys, gates, rewards and saves are unchanged. Slot 6 stays undecided.
