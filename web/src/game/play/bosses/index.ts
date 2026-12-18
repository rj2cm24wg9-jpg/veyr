import { registerBoss } from "../bossapi";

/** Bosses beyond Cookie. Each loads with its zone (see Game.ensureZone). */
registerBoss("boe", () => import("./boe").then((m) => m.createBoe));
registerBoss("finlay", () => import("./finlay").then((m) => m.createFinlay));
registerBoss("bram", () => import("./bram").then((m) => m.createBram));
registerBoss("grave_king", () => import("./graveking").then((m) => m.createGraveKing));
// PROG-02: the creature bosses share one fight loop (beast.ts) and their specs (beasts.ts)
registerBoss("hollow_bear", () => import("./beasts").then((m) => m.createHollowBear));
registerBoss("broodmother", () => import("./beasts").then((m) => m.createBroodmother));
registerBoss("tuskgrave", () => import("./beasts").then((m) => m.createTuskgrave));
registerBoss("sump_mother", () => import("./beasts").then((m) => m.createSumpMother));
registerBoss("ash_wyrm", () => import("./beasts").then((m) => m.createAshWyrm));
registerBoss("hydra", () => import("./beasts").then((m) => m.createHydra));
