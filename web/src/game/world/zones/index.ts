import { registerZone } from "../zone";

/**
 * The zones beyond Hearthfen and Cookie's Castle. Each is its own chunk, downloaded and built
 * the first time someone walks toward it.
 */
registerZone("kingdom", () => import("../keeper-approach").then((m) => m.buildKingdomApproach));
registerZone("hunt", () => import("./hunt").then((m) => m.buildHunt));
registerZone("kennel", () => import("./kennel").then((m) => m.buildKennel));
registerZone("mire", () => import("./mire").then((m) => m.buildMire));
registerZone("keep", () => import("./keep").then((m) => m.buildKeep));
registerZone("waste", () => import("./waste").then((m) => m.buildWaste));
registerZone("citadel", () => import("./citadel").then((m) => m.buildCitadel));
registerZone("mine", () => import("../shift-approach").then((m) => m.buildMineApproach));
registerZone("burger", () => import("./burger").then((m) => m.buildBurger));
