import { CAVE_IDS } from "../../data/caves";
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
registerZone("burger", () => import("./burger").then((m) => m.buildBurger));
// the caves (data/caves.ts): one chunk builds them all, each from its own seed
for (const id of CAVE_IDS) registerZone(id, () => import("./caves").then((m) => m.caveBuilder(id)));
