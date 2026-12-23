# Cookie #1 — encounter mechanics pilot

This branch changes only Cookie's encounter. Charlie approved Cookie as boss #1; this pilot aims for the easiest fight, not a measured ranking against the fourteen other slots. It does not change the approved boss order, tier unlocks, quest gates, or the hosted schema.

| Part of fight | Pilot change |
|---|---|
| Opening: peck and call | The peck holds its aim through the latter half of a longer floor warning. The attack resolves once inside the marked cone, rather than lunging farther than the warning. Step/dodge out, block while facing Cookie, or time a parry at impact; the existing player defence windows are unchanged. Cookie pauses longer after a missed peck. The opening music-box call now warns before the toys arrive. |
| Below 66%: open coat | The bow warns of a stationary spin. The beam has the same length and half-width for the warning and damage. Step to the side of the line; the beam keeps its existing block behavior. |
| Below 33%: music box | A single marked falling toy targets the player while Cookie is perched. Cookie holds the next attack until that warning resolves. The existing slam and knockdown recovery remain. At 15% and below, Cookie glows red and the music box accelerates the drop cadence, but the warning time and impact damage do not change. |
| Co-op and reward | The runner uses the existing party count to cap living summoned toys at one solo or two in a group. HP and co-op damage still go through the existing party/realm paths. The existing Cookie's Blade is the unique prize; Cookie's Pick, the core, flags and payout rules stay as they are. No new item or migration. |

The existing runner still sends the same Cookie state, pose, drops and toy snapshots. The same attack geometry is used when drawing runner and puppet warnings. Damage and player defences still use the established combat path; the solo browser harness drives real `vm_boss_hit` calls through its debug strike hook, not an HP or reward override.

**For Muse:** [Spec 05](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd) and [S03](https://app.notion.com/p/43c9e6f3587b81c09cebd4fe34f21c15) are the relevant tracker context. S03 was Queued (order 34, Needs S02/E08 pilot); it also asks for co-op reconnect and recipe/unlock verification. This branch does not claim that gate or live completion.

**Drive-first:** Searched the [Master Asset Library](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe) and indexed penguin assets in [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB). The connector returned candidates such as [Polyfork Penguin Base](https://drive.google.com/file/d/1SnavymZxUQrr6gmuPK9Ltu1FjMkIGIfH/view) and [Gobkit Penguin](https://drive.google.com/file/d/1Ay5LPqW2pBq_Y993yoOQwyTZxtp6rD4-/view). Neither was imported, so no licence permission is assumed. The shipped Cookie rig and toys are retained rather than replacing the encounter's silhouettes or creating new art. No Blender-driven asset change was needed.
