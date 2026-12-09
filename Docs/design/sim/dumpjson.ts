const root = process.argv[2];
const q:any = await import(root + "/src/game/data/quests.ts");
const p:any = await import(root + "/src/game/data/progression.ts");
const b:any = await import(root + "/src/game/data/bosses.ts");
const ex:any = await import(root + "/src/game/data/explore.ts");
const mi:any = await import(root + "/src/game/data/mining.ts");
const out = { quests: Object.values(q.QUESTS), LEVEL_XP: p.LEVEL_XP, MOB_XP: p.MOB_XP, bosses: Object.values(b.BOSSES).map((x:any)=>({id:x.id,xp:x.xp,crowns:x.crowns,zone:x.zone,hp:x.hp})), finds: ex.FINDS, veins: mi.VEINS };
console.log(JSON.stringify(out));
