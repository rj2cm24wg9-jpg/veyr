import { registerZone } from "../zone";

/**
 * The zones beyond Hearthfen and Cookie's Castle. Each is its own chunk, downloaded and built
 * the first time someone walks toward it.
 */
registerZone("kingdom", () => import("./kingdom").then((m) => m.buildKingdom));
registerZone("hunt", () => import("./hunt").then((m) => m.buildHunt));
registerZone("kennel", () => import("./kennel").then((m) => m.buildKennel));
registerZone("mire", () => import("./mire").then((m) => m.buildMire));
registerZone("keep", () => import("./keep").then((m) => m.buildKeep));
registerZone("waste", () => import("./waste").then((m) => m.buildWaste));
registerZone("citadel", () => import("./citadel").then((m) => m.buildCitadel));
registerZone("mine", () => import("./mine").then((m) => m.buildMine));
// PROG-02: the Deep, three caves on one plan (deep.ts)
registerZone("sump", () => import("./deep").then((m) => m.buildSump));
registerZone("wyrm", () => import("./deep").then((m) => m.buildWyrm));
registerZone("heart", () => import("./deep").then((m) => m.buildHeart));
