// The Warden trail's wiring into Game.ts: the exact lines, kept here because Game.ts belongs to other lanes.
//   node scripts/warden-trail/seam.mjs            shows whether the seam fits the Game.ts beside it
//   node scripts/warden-trail/seam.mjs --write    puts it in (the one step left when this work is merged)
// It also needs the Cookie to Bram missions (q_chalk_hands, q_warden_oath) in data/quests.ts; without them the trail shows nothing.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Each addition goes straight after its anchor, a line that stands once in Game.ts. */
export const SEAM = [
  {
    after: `import type { Cookie } from "./play/boss";\n`,
    add: `import { WardenTrail } from "./world/warden-trail";\n`,
  },
  {
    after: `  let followQuest: string | null = null;\n`,
    add: `  const wardenTrail = new WardenTrail({
    root: (z) => zones.get(z)?.root ?? null, ground: (x, z) => groundAt(x, z), col: () => world!.col, eye: () => camera.position,
    book: () => quests, ctx: questCtx, npc: (id) => npcs.find((n) => n.def.id === id && n.rig.group.visible) ?? null,
    start: (id) => questCall(id, "start"), talk: openTalkLines,
    following: () => followQuest,
    follow: (id) => {
      followQuest = id;
      try { localStorage.setItem(followKey(hotbarCharId), id); } catch { /* storage is optional */ }
    },
    char: () => hotbarCharId, held: () => mainWeapon().id, bramText: REWARD_TEXT.bram,
    embers: (x, y, z, n) => sparks.burst(n, x, y, z, 1.4, 0xffa646, 2.8, 0.24, { up: 1.6, grav: -0.35 }),
    banner: (title, sub) => showBanner(title, sub),
  });\n`,
  },
  {
    after: `    for (const [zid, zb] of zones) for (const it of zb.interacts ?? []) interacts.push({ ...it, zone: zid });\n`,
    add: `    interacts.push(...wardenTrail.interacts());\n`,
  },
  {
    after: `    const L = MORE_LINES;\n`,
    add: `    const closing = wardenTrail.closing(id);
    if (closing) {
      firstTime(talkMem, id, "boss", "bram"); // said here, so not said again as news
      firstTime(talkMem, id, "trophy", mainWeapon().id);
      openTalkLines(npc.def.name, npc.def.role, closing.lines, closing.end);
      return;
    }\n`,
  },
  {
    after: `    for (const g of zoneGlowTimes.values()) g.value = t;\n`,
    add: `    wardenTrail.update(rdt, t);\n`,
  },
  {
    after: `      companion.dispose();\n`,
    add: `      wardenTrail.dispose();\n`,
  },
];

/** Game.ts with the seam in it. Throws when an anchor is missing or stands more than once. */
export function wire(source) {
  if (source.includes("warden-trail")) return source;
  let out = source;
  for (const { after, add } of SEAM) {
    const n = out.split(after).length - 1;
    if (n !== 1) throw new Error(`seam anchor stands ${n} times in Game.ts: ${after.trim()}`);
    out = out.replace(after, () => after + add);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL("../../src/game/Game.ts", import.meta.url);
  const source = readFileSync(file, "utf8");
  const wired = wire(source);
  if (process.argv.includes("--write")) writeFileSync(file, wired);
  console.log(wired === source ? "already wired" : process.argv.includes("--write") ? "wired" : `fits: ${SEAM.length} additions, ${wired.split("\n").length - source.split("\n").length} lines`);
}
