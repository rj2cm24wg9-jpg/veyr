# Flintmantle — Dark Mire caiman baseline

Fresh main: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`.

The [tracker saved view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) returned 53 rows without another page. W10 remains on B3's existing branch. B1's protected W02 checkpoint exposes cut, bounds and snapshot, not a transactional fill hook. A2's E02 contract is still proposed, and P04's pushed overflow work includes a separate migration. W01/W02/W04/W05 and W14/W06 have lane branches; W07/W08/W12/W13 have existing owners. S07 is B3's, Q08 is in Astra review, and B09 needs a decision. No matching Flintmantle remote branch existed.

Flintmantle is an optional encounter candidate based on the authored Dark Mire caiman `mc1`, outside the strict 15-boss order. The fixture leaves the actor, spawn key, quest gates, rewards and saves unchanged. Slot 6 remains untouched.

The solo fixture loads the Mire and positions a fresh character near the shipped 160 HP caiman. It checks for the authored enemy and its windup, then rolls sideways using Space or an emulated touchscreen tap. It asserts that the dodge action started, that the character moved, and that HP stayed unchanged through the caiman's recovery. Desktop moved 2.70 m and mobile moved 2.99 m; both reported zero HP loss and no browser console or page errors. The tell differs between the two runs; this is not a per-attack guarantee.

From `web`, run `npm run build` and start `npx vite preview`. Then run:

```sh
node scripts/flintmantle-mire.mjs --out /path/to/evidence
node scripts/flintmantle-mire.mjs --mobile --out /path/to/evidence
```

Use `--url http://127.0.0.1:4176/` if the preview is on port 4176. This is a baseline, not a shipped new elite: it does not test regular progression access, hosted combat, physical-device input or rewards. A production variant on the existing key needs combat-owner agreement; a new key would require synchronized realm spawn data.
