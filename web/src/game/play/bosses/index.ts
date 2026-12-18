import { registerBoss } from "../bossapi";

/** Bosses beyond Cookie. Each loads with its zone (see Game.ensureZone). */
registerBoss("boe", () => import("./boe").then((m) => m.createBoe));
registerBoss("finlay", () => import("./finlay").then((m) => m.createFinlay));
registerBoss("bram", () => import("./bram").then((m) => m.createBram));
registerBoss("grave_king", () => import("./graveking").then((m) => m.createGraveKing));
registerBoss("stevie", () => import("./stevie").then((m) => m.createStevie));
registerBoss("gus", () => import("./burgercrew").then((m) => m.createGus));
registerBoss("sal", () => import("./burgercrew").then((m) => m.createSal));
registerBoss("pete", () => import("./burgercrew").then((m) => m.createPete));
