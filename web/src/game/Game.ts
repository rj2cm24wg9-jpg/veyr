import { FirstPerson } from "./engine/firstPerson";
import { aimScore, eyeHeight, pitchLimit, readView, sanitize, saveView, shoulderLook, shoulderTilt, type View } from "./perspective";
import { createPassCounter, createPerfHud, type PerfSample } from "./engine/perfhud";
import { codes, isNativeControlKey, matches, type Binding } from "./bindings";
import { inputMethod, onInputMethod, rumble } from "../input/pad";
import { CONSOLE_LABEL, isXbox, tv, tvRatio } from "../input/platform";
import { XBOX_PROFILE, overBudget, xboxPixels } from "../input/xboxProfile";
import { diagPin, sceneGeometryBytes } from "./engine/diag";
import { menuDrawDue, safePixels, safeStart, softwareGpu } from "./engine/safeStart.ts";
import { attribute, own, tag, tagOf, tagRest } from "./engine/tag";
import { selectDisposable, type Disposable, type DisposeLater, type DisposeResource } from "./engine/dispose";
import { rng, seedRng } from "./engine/rng";
import { hitWindow } from "./engine/anim/markers";
import { cuesDue, hitFeedback, isSwing, stepIndex, strideFor, swingHit, trailOn } from "./systems/combat/cues";
import { sweepArc } from "./systems/combat/sweep";
import { FeedbackGate, clampHitStop, guardFeedback } from "./systems/combat/impact";
import type { HitEvent } from "./systems/combat/types";
import { DAGGER, QUICKSTEP, daggerDuration, openingMul } from "./systems/combat/dagger";
import { GUARD_BREAK_STAGGER, guardBroken, openRiposte, riposteFor } from "./systems/combat/riposte";
import { attackDuration, attackOf, attackStamina } from "./systems/combat/movesets";
import { axeAttack, axeDuration } from "./systems/combat/axe";
import { ARROW_SPEED, arrowFlight, arrowTargets, bowAttack } from "./systems/combat/bow";
import { finishDamage, finishIframe, finishable } from "./systems/combat/finisher";
import { altAfterEquip, rollAllowed, swapPlan, swapping } from "./systems/combat/weapon-swap";
import { hardPoise, isUnaware, openingMulFor } from "./systems/combat/crit-backstab";
import { specialFor, specialOf, type SpecialKind } from "./systems/combat/charged-run";
import { rollFor, rollSpeedMul } from "./systems/combat/equip-load";
import { BARE_BLOCK, HYPER_DAMAGE, blockOf, gsAttack, gsDuration, hyperActive } from "./systems/combat/greatsword";
import { feelFor } from "./systems/combat/feel";
import { ff } from "../ui/flags";
import { switchTarget } from "./systems/combat/lock";
import { createPost, DEFAULT_GRADE, ZONE_GRADES } from "./engine/post";
import { ShadowCache } from "./engine/shadow-cache";
import { createSunShadows } from "./look/sun-shadows";
import { daylight, keyShare, lens, MOON_KEY, roomLight, SKY_FILL } from "./look/daylight";
import { createClouds, skyMood } from "./look/clouds";
import { snowTracks } from "./engine/snowtracks";
import { ATMOSPHERE, WeatherScaffold, type WeatherKind } from "./engine/atmosphere";
import { CLEAR, CLIMATE, fixedWeather, lightningGap, stepToward, freezing, weatherAt, weatherLabel, weatherLine, weatherSeed, type Weather, type WeatherLabel } from "./systems/weather";
import * as THREE from "three";
import { retierSurfaces, surface } from "./engine/surface.ts";
import { groundLoading, setGroundSurfaces } from "./look/ground-textures.ts";
import { dressScans } from "./look/fabric.ts";
import { CACHE_DEFS, CACHES, DESCRIPTIONS, ITEMS, MOB_SPAWNS, MORE_LINES, RECIPES, SET_BONUS, SPEEDS, TRADES, type ItemDef } from "./content";
import { BASE_RECIPES, MODIFIERS, moddedName, RARITY_COLOR } from "./data/items.ts";
import { WORLD_FLAGS, lootKinds, nodeTool } from "./data/world.ts";
import { BOSSES, bossHp, type BossDef } from "./data/bosses.ts";
import { buriedProgress, resolveKillerName, resolveWakeTarget, type BuriedProgress, type WakeKind } from "./data/death.ts";
import { LEVEL_XP, armourCut, levelOf, statsFor } from "./data/progression.ts";
import { QUEST_BY_ID, type QuestStep } from "./data/quests.ts";
import { SELL_RATE, SHOPS } from "./data/shops.ts";
import { autoStarts, carriesOn, followed, hostedQuestCatalogue, isActive, isDone, journal, levelWarning, nextWork, npcBusiness, OPTIONAL_BOSSES, questOpen, readyToStep, roadDone, tracked, type JournalEntry, type QuestBook, type QuestCtx } from "./systems/quests.ts";
import { HEAL_CAP, HEAL_FULL, LOAD_LIMIT, addItem, canMine, chopSeconds, consume, countOf, craftList, equip, equipped, gateOpen, holdsEdge, grantUniques, healCount, isHeal, item, packLoad, recipeLevel, roomFor, strikeDamage, tryCraft, type Stack, uidMinter } from "./rules";
import { HOTBAR_SIZE, assignHotbarSlot, clearHotbarSlot, decodeHotbarAssignment, deriveHotbar, encodeHotbarAssignment, reconcileHotbar, resolveHotbarSlot, stowedWeaponId } from "./systems/hotbar";
import { Audio } from "./engine/audio";
import type { ThemeId } from "./engine/music";
import { TRACKS, type TrackId } from "../audio/manifest";
import { armourCode, armourLook } from "./play/gear";
import { kitOf } from "./play/bosses/shift-kit";
import { Beam, DecalPool, Flashes, Trail } from "./engine/fx";
import { LootPop } from "./engine/lootpop";
import { Lanes } from "./systems/combat/struck";
import { evictUnusedModels, loadModel, ModelActor, modelsLoading, poseAdventurer, setModelRenderer } from "./engine/models";
import { lowTier, setLowTierModels } from "./engine/lowTier";
import { batchStarterProp } from "./engine/staticProps";
import { meshy19Url } from "./engine/meshy19";
import { toolkitUrl } from "./engine/toolkit";
import { resolveWeapons01Held, weapons01Url } from "./engine/weapons01";
import { meshy18Url, resolveMeshy18Held } from "./engine/meshy18";
import { initKtx2, ktx2Stats, sceneTextureStats } from "./engine/ktx2"; // GX-B02
import { WATER, rockGeo, shared } from "./engine/kit";
import { encodeAir, installShading, setAir, setShadowTaps, setSkyShade } from "./engine/shading";
import { makeMaterials } from "./engine/materials";
import { Particles, buildGlows } from "./engine/particles";
import { ElementsVisuals } from "./engine/elements";
import { FireLayer, type Fire } from "./vendor/patch-fire/index.js";
import { Poser, buildRealisticHuman, poseHuman, type ArmourLook, type HumanAction, type HumanLook, type Rig } from "./engine/rig";
import { advanceHumanGait, newGait, stepGait, strideAmp } from "./engine/procedural-locomotion";
import { buildSky } from "./engine/sky";
import { createFireflies } from "./engine/fireflies.ts";
import { hearthPuff, smokeTone } from "./engine/home-windows.ts";
import { gloomLamps, moonlight, moonPhase, skyPhase, waterLight } from "./engine/sky-phase.ts";
import { MOON_DIR, MOON_GLINT } from "./engine/sky-dusk.ts";
import { alignEnvironment, createSkyEnv, HDR_SUN_AZIMUTH, iblIntensity, iblSpecular, installIbl, skyEnvGain, skyEnvLift, type SkyCapture } from "./engine/ibl";
import { blockTex } from "./engine/textures";
import type { Dungeon } from "./world/dungeon";
import { DUN, GATE, REGION_TITLE, SPAWN, regionAt } from "./world/layout";
import { chartOf, type Chart } from "./data/chart";
import { HOME, mayRecall } from "./data/home";
import { revealSurvey } from "./data/discovery";
import { PORTALS, SHRINES, STATIONS, STATION_NAMES, ZONES, firstPortalToward, toWorld, zoneAt, type PortalDef, type Station, type ZoneId } from "./data/zones";
import { clearView } from "./world/caveView";
import { CAVE_DAYLIGHT_Z, CAVE_BY_ID, CAVE_TIERS, caveWarning, isCave, levelText } from "./data/caves";
import type { Scene as RiverScene } from "./engine/riverlife";
import { told } from "./engine/skim.ts";
import { fordLead } from "./systems/ford-lead.ts";
import type { RiverCue } from "./engine/riversound";
import { signReads } from "./world/hearthfen-market";
import { corrinStock } from "./world/hearthfen-stock";
import { buildOverworld, type NodeDef, type Overworld } from "./world/overworld";
import { createCampMeal, type CampMeal, type MealHud } from "./world/camp-meal";
import { nightfall } from "./systems/first-dawn.ts";
import { mealHeld } from "./systems/meal-loop.ts";
import { SecondBell } from "./world/second-bell";
import { NURSERY_HAND, WIFE, WORDS as BELL_WORDS, answers, storyView, wifeLines, type StoryEntry } from "./data/second-bell";
import { STARTER_EXIT } from "./world/excavationProtection";
import { REACH as BOARD_REACH, canRead } from "./world/noticeboard-sight";
import { toyBy } from "./world/toy-way";
import type { DigHud, Digging } from "./play/digging";
import { buildMeshy20 } from "./world/meshy20";
import { buildBirchGroves } from "./world/birch_groves";
import { buildMeshyNpc02 } from "./world/meshy-npc02";
import { buildMeshyEnv01 } from "./world/meshy-env01";
import { heldModels } from "./play/weapons";
import { joinNodes, type SeamNode } from "./world/nodes";
import { ZONE_BUILDERS, type ZoneBuild, type ZoneEnv } from "./world/zone";
import "./world/zones/index";
import type { Cookie } from "./play/boss";
import { BOSS_FACTORIES, type Boss, type BossEnv, type Hazard } from "./play/bossapi";
import "./play/bosses/index";
import type { Env, FloatKind, HurtOpts, PlayerState } from "./play/env";
import { MOBS, MOB_KINDS, Mob, summoner, type MobKind, type MobSnap } from "./play/mobs";
import { NIGHT_SLOTS, REALM_KNOWS_NIGHT, type NightSlot } from "./data/night";
import { buildHaunts } from "./world/haunts";
import { nightRoll, plan as nightPlan, LOST_AT as NIGHT_LOST_AT } from "./systems/night/director";
import { NPCS, Npc, VOSS_NPCS, npcQuality, type NpcDef } from "./play/npcs";
import { ambientRemark, firstTime, newTalkMemory, nextLine, speakerPick } from "./play/npc-dialogue";
import { TROPHY_REMARKS, latestBossNews } from "./data/npc-reactions";
import { Crowd, CROWD_BUDGET, crowdSpots } from "./play/crowd";
import { HEARTHFEN_LIFE } from "./play/village-life";
import { NpcPlates, type Label } from "./play/npc-plates";
import "./play/npc-plates.css";
import { setNpcRenderer } from "./engine/npcdress";
import { KINGDOM_NPCS } from "./world/zones/kingdom_npcs";
import { MIRE_NPCS } from "./world/zones/mire_npcs";
import { WASTE_NPCS } from "./world/zones/waste_npcs";
import { RemotePlayer, type NetPlayer } from "./play/remote";
import { TerrainPickups } from "./play/terrain-pickups";
import { Woodcutting } from "./woodcutting";
import { weaponModel, shieldCode } from "./play/weapons";
import { TrinketWear } from "./play/worn-trinket";
import { Exchange } from "../net/exchange";
import type { BossJson, CharacterJson, EnterJson, HeartbeatJson, QuestJson, Realm, StackJson } from "../net/realm";
import type { SoloBackend } from "../net/solo";
import { REALM_API } from "../net/api";
import { Room, type Bundle, type Ev } from "../net/room";
import { StageA } from "./systems/net";
import { EngageQueue, mpB } from "./systems/net/engage";
import { BossSizer, ClaimQueue, DownWatch, EncounterJoiner, ParryGate, ReviveChannel, REVIVE, partyDmg, standHp } from "./systems/net/events";
import type { DownAnswer } from "./systems/net/events";
import { HARVEST, isWild } from "./systems/wildlife/species";
import { uniqueKillHeal, uniqueOnHit } from "./systems/combat/uniques";
import { admit } from "./systems/wildlife/habitat";
import { Carcasses, emitHarvest, roll, type Stack as WildStack } from "./systems/wildlife/harvest";
import type { PeerSession } from "./systems/net/events";
import { CRIT_MUL, TALENTS, TREES, cleanTalents, learnTalent, talentFree, talentMods, type TalentBook } from "./data/talents";
import { TECH, TECHNIQUES, cleanFocus, disciplinesView, focusSlots, openTechniques, toggleFocus, type DisciplinesView, type TechniqueId } from "./data/disciplines.ts";
import { createTechniques } from "./systems/techniques.ts";
import { BOUNTIES, FINDS, pickBounties, type Find } from "./data/explore";
import { ENCOUNTERS, type EncounterDef } from "./data/encounters";
import { encounterLabel, encounterVisible, isNightHour, tollOutcome, travellerOutcome, type EncounterCtx } from "./systems/encounters";
import { ORES, SEAM_REACH, VEINS, broken, pickFor, seamDamage, seamInFront, veinRefusal, type SeamState, type Vein } from "./data/mining";
import { footprint, planEarth, type Work, type Fill, type Earth, type Intent } from "./systems/earthworks";
import { BLOCK_WIDTH, type Block, type ProtectedVolumeCheck } from "./world/excavation";
import { GRAVES, NAME_ALL, NAME_CROWNS, QUEST_STONES, canName, graveLabel, laid, namesLeft } from "./data/naming";
import { BEASTS, DEEDS, TIPS, freshCodex, loadCodex, nextTip, saveCodex, type Codex } from "./data/codex";
import { DIALOGUES } from "./data/dialogues";
import { choose as chooseNode, show as showNode, startOf, type DialogueCtx, type Effect as TalkEffect, type Graph } from "./systems/dialogue/dialogue";
import { REMATCH, RUMOURS, rematchCrowns, cardView, charmKey, charms, trophies, trophyLines, nextRumour, placesView, remark, studyNext, studyNotes, studyRank } from "./data/renown.ts";
import type { Card, Charm, PlaceView } from "./data/renown.ts";
import { emberCast, emberDamage } from "./systems/combat/staff.ts";
import { craftLines, starterBeat } from "./systems/starter.ts";
import { Coach, readCoach, type CoachEvent } from "./systems/combat/coach.ts";
import { MARKS, RANK_NAMES, makerHeal, makerReconcile, markBonuses, markBoon, markRank, markVs, marksView, progressPayload, readRealmMarks, realmCodex, zoneToNote, type MarkView, type RealmMarks } from "./data/marks.ts";
import { BUILD, BUILD_LIMIT, PLOT, isWall, emptyHomestead, homesteadBed, pieceKey, pieceKinds, piecePoint, pointInPlot, piecesNear, pieceTier, placementIssue, price, removalIssue, snapPiece, storageOf, terrainIssue, terrainSamples, type BuildAction, type Piece, type PieceKind } from "./systems/homestead";
import { BASE_STATION_REACH, baseStationForPiece } from "./data/base-stations";
import { baseCraftLock, baseStationNeed, storedCount } from "./systems/base-craft";
import { known as inBook, learn, learntLine, pieceKey as bookPiece, type Learnable } from "./systems/recipe-book";
import { facingTurn, footprintPoints } from "./systems/build-site";
import { createHomesteadView } from "./world/homestead-view";
import { settlementLedger, tierRiseLine, type Ledger } from "./systems/settlement";
import { HUNGER_RESPAWN, clampHunger, drainHunger, foodOf, hungerEffects, hungerName, hungerState, isRawFood, planEat, readHunger, starveHp, type HungerState } from "./systems/hunger";
import { GALLOP_STAM, RIDER_HIP, STEED_CALL, STEED_LEVEL, STEED_TURN, mountRefusal, rideSpeed } from "./data/steed.ts";
import { SteedBody } from "./play/steed";
import { DogCompanion, readCompanion } from "./play/companion";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadGobkit } from "./play/gobkit";
import { REAL_SKIN_URL, RealSkin, realSkinOn } from "./engine/realskin";

// ------------------------------------------------------------------ public types

/** Every quest giver's name and home zone, for pointing at one whose zone is not built yet. */
const NPC_HOMES = new Map<string, NpcDef>([...NPCS, ...KINGDOM_NPCS, ...MIRE_NPCS, ...WASTE_NPCS].map((d) => [d.id, d]));

import type { Look } from "./look.ts";
export type { Look };
export { BODY_NAMES, COATS, HAIR_STYLES, HAIRS, SKINS } from "./look.ts";
import { lookToHuman } from "./look.ts";

import { GrassField } from "./look/grass-field.ts";
import { dressStones } from "./look/crag.ts";
import { clearLeaves } from "./look/wood-shader.ts";
import { below, GRASS_METRES, guessQuality, isQuality, ownChanges, Pace, PIXEL_CAP, probeGpu, resolveGfx, storedChanges, storedQuality, storeQuality, tierOf, VIEW_METRES, type Gfx, type Quality, type Tier } from "./engine/gfx.ts";
export type { Gfx, Quality };
export type Mode = "loading" | "title" | "select" | "create" | "play" | "bag" | "talk" | "dead" | "reward" | "end" | "pause" | "shop" | "journal" | "map";

/** Menus that sit over play (a shared world keeps running behind them). */
export const MENU_MODES: Mode[] = ["bag", "talk", "pause", "shop", "journal", "map"];

/** Multiplayer status for the HUD; null in single player. */
export type OnlineHud = {
  /** a single player world on this device */
  solo: boolean;
  code: string;
  world: string;
  day: number;
  status: "connecting" | "connected" | "closed";
  runner: boolean;
  players: { name: string; hp: number; max: number; dead: boolean; me: boolean; away: boolean; zone: string }[];
};

type CraftInput = { id: string; n: number; have: number };

export type Hud = {
  mode: Mode;
  /** which ending the "end" screen shows */
  ending: "finlay" | "graveking";
  loading: number;
  loadingZone: ZoneId | null;
  name: string;
  hp: number;
  maxHp: number;
  stam: number;
  maxStam: number;
  mana: number;
  maxMana: number;
  /** SURVIVAL-01: this character's own hunger meter (0 to 100) and its state */
  hunger: number;
  hungerState: HungerState;
  /** the first hot meal, while there is a step to show (world/camp-meal.ts) */
  meal: MealHud | null;
  /** the opening scene on the Kingsroad is playing: nothing about Hearthfen's errands belongs on screen */
  prologue: boolean;
  ember: boolean;
  /** this character has opened the chest by the home door */
  homeChest: boolean;
  emberReady: boolean;
  /** the view is held on one foe */
  locked: boolean;
  weapon: string;
  weaponId: string;
  shield: boolean;
  prompt: string;
  objective: string;
  objectiveSub: string;
  bearing: number | null;
  dist: number;
  camYaw: number;
  place: string;
  placeSub: string;
  placeAt: number;
  /** the title belongs to a boss's entrance (shown large); otherwise it is a quiet location notice */
  placeBoss: boolean;
  toast: string;
  toastId: number;
  talk: { name: string; role: string; text: string; more: boolean; trades: { id: string; label: string; ok: boolean }[]; shop: string | null; /** NPC-03: the player's replies, on the last line */ choices?: { i: number; text: string }[] } | null;
  /** level, experience inside it (0..1), and the numbers behind it */
  level: number;
  xp: number;
  xpLo: number;
  xpHi: number;
  crowns: number;
  load: number | null;
  homeTravel: boolean;
  waystoneNote: string;
  defence: number;
  /** a full-screen announcement (KINGDOM UNLOCKED, a level, a finished quest) */
  banner: { title: string; sub: string; at: number } | null;
  journal: JournalEntry[];
  /** shrines for fast travel: open while resting at one */
  map: { here: string | null; shrines: { id: string; name: string; zone: string; zoneName: string; known: boolean; here: boolean }[]; chart: Chart } | null;
  shop: { id: string; name: string; buys: boolean; stock: { id: string; name: string; price: number; ok: boolean }[]; sell: { uid: string; id: string; name: string; count: number; price: number }[] } | null;
  boss: { id: string; name: string; hp: number; max: number; phase: number; phaseName: string } | null;
  /** the boss line on screen (Finlay speaks) */
  bossLine: { text: string; at: number } | null;
  items: { uid: string; id: string; name: string; count: number; equipped: boolean; kind: string; slot: string; desc: string; dmg: number; def: number; rarity: string; tier: number; passive: string; set: string; mod: string; modText: string; /** hunger it fills, if food; raw food is eaten as it is */ food: number; raw: boolean; enchants: { id: string; name: string; text: string; cost: string; ok: boolean }[] }[];
  /** recipes not yet in the book: their ingredients have never all been in hand */
  craftsHidden: number;
  crafts: { id: string; name: string; out: string; ok: boolean; inputs: CraftInput[]; limit?: number; station: string; can: boolean; level: number; locked: boolean; stationNeed?: string; stationLock?: string }[];
  stationUpgrades: { key: string; name: string; tier: number; ok: boolean; inputs: CraftInput[] }[];
  station: Station;
  hour: number;
  night: boolean;
  reward: { id: string; name: string; desc: string }[] | null;
  rewardText: { title: string; sub: string; seal: string } | null;
  fade: number;
  stats: { time: number; deaths: number; kills: number };
  hurtAt: number;
  view: View;
  quality: Quality;
  gfx: Gfx;
  muted: boolean;
  /** AUD: music alone off, and the recorded piece playing now */
  musicMuted: boolean;
  nowPlaying: string | null;
  perfHud: boolean;
  motionBlur: boolean;
  vol: { master: number; music: number; ambience: number; sfx: number };
  combat: boolean;
  charge: number;
  inDungeon: boolean;
  zone: ZoneId;
  fps: number;
  online: OnlineHud | null;
  /** minimap: [right, ahead, kind] in metres around the player, turned with the camera */
  radar: { r: number; pts: [number, number, string][] } | null;
  /** bestiary and deeds, filled while the journal is open */
  codex: { beasts: { id: string; name: string; where: string; lore: string; kills: number; seen: boolean; boss: boolean; rank: number; notes: string[]; next: string }[]; deeds: { id: string; name: string; text: string; done: boolean }[]; bounties: { id: string; name: string; text: string; n: number; of: number; paid: boolean; reward: string }[]; story: StoryEntry[]; finds: { caches: number; stones: number }; talents: { free: number; trees: { id: string; name: string; sub: string; list: { id: string; name: string; rank: number; max: number; text: string; next: string }[] }[] } ; disciplines: DisciplinesView; marks: MarkView[]; places: PlaceView[]; card: Card } | null;
  /** unspent talent points */
  talentFree: number;
  /** open Techniques that could be taken into an empty focus slot */
  focusFree: number;
  /** a one-time hint */
  tip: { text: string; at: number } | null;
  /** a controller is what the player is using now */
  pad: boolean;
  /** death and respawn details while mode === "dead" */
  death: {
    killer: string;
    fellIn: string;
    wakePlace: string;
    wakeRegion: string;
    wakeKind: WakeKind;
    falls: number;
    buried: BuriedProgress;
    waking: boolean;
  } | null;
  earth: { cells: { x: number; z: number; depth: number; actor: boolean; index: number }[];
    work: Work; fill: Fill; turn: number; open: boolean; busy: boolean; soil: number; stones: number;
    revision: number; valid: boolean; status: string } | null;
  home: { enabled: boolean; building: boolean; /** seen through the character's eyes */ first: boolean; kind: PieceKind; removing: boolean; status: string; valid: boolean; busy: boolean; count: number; limit: number;
    cost: { name: string; n: number; have: number }[]; chest: { name: string; slots: number; stock: { id: string; name: string; n: number }[]; bag: { id: string; name: string }[] } | null;
    /** piece kinds whose materials have been in hand, so they show in the build picker */
    known: PieceKind[];
    /** SETL-01: camp → village ledger for this homestead */
    settlement: Ledger } | null;
  /** item hotbar: 10 slots assigned over the inventory, with the selected slot */
  hotbar: { slots: { uid: string | null; id: string; name: string; count: number; equipped: boolean; kind: string; selected: boolean }[]; selected: number };
  /** the steed: `has` once it can be called here (level, single player), `riding` in the saddle, `calling` after the whistle */
  steed: { has: boolean; riding: boolean; calling: boolean };
  /** below ground, or about to dig; `hold`: the prompt is worked by holding it */
  dig: DigHud | null; hold: boolean; /** the prompt is only to be read: why this ground cannot be dug, or that there is nothing left to do here */ note: "" | "barred" | "done";
};

export type Press =
  | "attackDown" | "attackUp" | "dodge" | "interact" | "blockDown" | "blockUp" | "ember" | "bag" | "close" | "talk" | "wake" | "pause" | "resume" | "endClose" | "rewardClose" | "title" | "heal" | "lock" | "lockLeft" | "lockRight" | "steed" | "swap" | "workDown" | "workUp" | "putBack" | "putBackUp" | "levelGround" | "nextEarth" | "climbOut";

export type GameApi = {
  dispose: () => void;
  subscribe: (fn: (h: Hud) => void) => () => void;
  create: (look: Look) => void;
  preview: (look: Look) => void;
  /** Character selection: show this character's live model (look + equipped gear) on the title scene. */
  previewCharacter: (look: Look, items: StackJson[]) => void;
  /** Turn the previewed character, in radians (drag on the selection screen). */
  spinPreview: (dx: number) => void;
  toTitle: () => void;
  cancelMouse: (attack: boolean, block: boolean) => void;
  setStick: (x: number, y: number) => void;
  setSprint: (on: boolean) => void;
  /** turns the view by radians (right and down are positive): a controller's stick, already timed and scaled */
  turn: (yaw: number, pitch: number) => void;
  /** radians from the middle of the view to the nearest foe in it (right is positive), or null */
  foeOffset: () => number | null;
  setKeys: (codes: string[]) => void;
  look: (dx: number, dy: number) => void;
  press: (p: Press) => void;
  companion: (action?: "feed" | "follow" | "stay" | "greet" | "playbow" | "sniff" | "dig") => { state: string; mode: string; trust: number };
  equip: (uid: string) => void;
  use: (uid: string) => void;
  /** hotbar: select slot i (0-9), or cycle to the next/previous filled slot */
  hotbarSelect: (i: number) => void;
  hotbarCycle: (dir: 1 | -1) => void;
  /** hotbar: put an eligible item in a slot, or clear a slot. The choice is the player's own and persists per character (see loadHotbar). */
  hotbarAssign: (slot: number, defId: string) => void;
  hotbarClear: (slot: number) => void;
  craft: (id: string, quantity?: number) => Promise<void>;
  /** at the enchanter's lectern: set a modifier on a piece you carry */
  enchant: (uid: string, mod: string) => void;
  trade: (id: string) => void;
  /** NPC-03: pick a reply in a conversation */
  choose: (i: number) => void;
  openShop: (id: string) => void;
  buy: (item: string, n: number) => void;
  sell: (uid: string, n: number) => void;
  journal: () => void;
  /** in the Journal: make the objective line follow this quest (the one it already follows: back to the main road) */
  follow: (id: string) => void;
  /** opens the map from play (travel still needs a shrine) */
  map: () => void;
  learn: (id: string) => void;
  /** put a Technique in focus, or take it out (not during a fight) */
  focus: (id: string) => void;
  claimBounty: (id: string) => void;
  travel: (shrine: string) => void;
  recall: () => void;
  piecesNear: (kind: PieceKind | null, radius: number) => Piece[];
  upgradeStation: (key: string) => void;
  earthCommand: (command: string, x?: number, z?: number) => void;
  build: (command: "toggle" | "rotate" | "place" | "removal" | "next" | "previous" | "select" | "closeChest" | "nearer" | "farther", kind?: PieceKind) => void;
  aimBuild: (x: number, y: number) => void;
  chest: (type: "deposit" | "withdraw", id: string) => void;
  setView: (change: Partial<View>) => void;
  setQuality: (q: Quality) => void;
  /** change single graphics settings; the preset stays, with these on top */
  setGfx: (own: Partial<Gfx>) => void;
  setMotionBlur: (on: boolean) => void;
  setPerfHud: (on: boolean) => void;
  /** records one sample a second, then downloads the JSON */
  perfLog: (seconds: number) => void;
  setMuted: (m: boolean) => void;
  setMusicMuted: (m: boolean) => void;
  setVolume: (kind: "master" | "music" | "ambience" | "sfx", v: number) => void;
  /** Enters a persistent world with a server character (the result of vm_join / vm_enter). */
  startOnline: (realm: Realm, enter: EnterJson, isCurrent: () => boolean) => Promise<void>;
};

// ------------------------------------------------------------------ progress flags

type Flags = {
  talked: boolean;
  ember: boolean;
  chest: boolean;
  hollow: boolean;
  shrine: boolean;
  entered: boolean;
  slab: boolean;
  nursery: boolean;
  cookie: boolean;
  gate: boolean;
  voss: boolean;
  ended: boolean;
  tanicKnife: boolean;
};

const freshFlags = (): Flags => ({
  talked: false, ember: false, chest: false, hollow: false, shrine: false, entered: false, slab: false, nursery: false, cookie: false, gate: false, voss: false, ended: false, tanicKnife: false,
});

// ------------------------------------------------------------------ the game

type Interact = { x: number; z: number; r: number; zone: ZoneId; label: () => string | null; act: () => void; facing?: boolean; height?: number; radius?: number; fallback?: () => boolean; seam?: boolean };

type Projectile = { x: number; y: number; z: number; vx: number; vz: number; life: number; zone: ZoneId; /** MAGE-01: fire damage fixed at the cast (the staff then in hand) */ dmg?: number };

type Floater = { el: HTMLDivElement; x: number; y: number; z: number; life: number; max: number; kind: FloatKind; /** px it stands above its own place, to clear what is under it */ lift: number; w: number; /** whose number it is: a foe shows one at a time */ of?: object };

// Daylight light budget (LIGHTING-01): sun + hemisphere + IBL must stay in one
// coherent budget. The old noon keys (sun 4.2, hemi 1.75) stacked on top of the
// sunset IBL and an exposure above 1.0, so sunlit surfaces clipped to white and
// the grade shader's shadow lift washed the rest grey. Noon is now sun 2.6 /
// hemi 0.85 with exposure 0.97; night keys are untouched, so night stays dark.
const TIME_KEYS: { h: number; el: number; sun: number; si: number; hs: number; hg: number; hi: number; zen: number; hor: number; fog: number; ex: number }[] = [
  { h: 0, el: -20, sun: 0x7890c0, si: 0.06, hs: 0x4a5a88, hg: 0x161b2a, hi: 0.16, zen: 0x070c1d, hor: 0x121d38, fog: 0x141c30, ex: 0.56 },
  { h: 5, el: -6, sun: 0x7890c0, si: 0.12, hs: 0x566898, hg: 0x20243a, hi: 0.24, zen: 0x111b38, hor: 0x30385a, fog: 0x292f4a, ex: 0.68 },
  { h: 6.2, el: 4, sun: 0xffa868, si: 1.5, hs: 0xb0a8b8, hg: 0x4a3c32, hi: 0.6, zen: 0x506c9c, hor: 0xd8a878, fog: 0xb89c86, ex: 0.92 },
  { h: 7.6, el: 16, sun: 0xffd6a4, si: 2.4, hs: 0xd8dce4, hg: 0x625440, hi: 0.85, zen: 0x6d94c4, hor: 0xeed8b8, fog: 0xd2c6ae, ex: 1.0 },
  { h: 12.5, el: 58, sun: 0xfff2e0, si: 2.6, hs: 0xdce4ec, hg: 0x6a5e4a, hi: 0.85, zen: 0x6a98cc, hor: 0xe4e0d2, fog: 0xcfd0c6, ex: 0.97 },
  { h: 17, el: 22, sun: 0xffd496, si: 2.3, hs: 0xd8d0c8, hg: 0x66543e, hi: 0.8, zen: 0x6a8cbc, hor: 0xeed4a8, fog: 0xd2bc9c, ex: 1.0 },
  { h: 19.4, el: 3, sun: 0xff9058, si: 1.6, hs: 0xb4a4b4, hg: 0x4a3c30, hi: 0.65, zen: 0x4a5480, hor: 0xeca070, fog: 0xb89078, ex: 1.0 },
  { h: 20.6, el: -6, sun: 0x7890c0, si: 0.12, hs: 0x566898, hg: 0x20243a, hi: 0.24, zen: 0x111b38, hor: 0x30385a, fog: 0x292f4a, ex: 0.68 },
  { h: 24, el: -20, sun: 0x7890c0, si: 0.06, hs: 0x4a5a88, hg: 0x161b2a, hi: 0.16, zen: 0x070c1d, hor: 0x121d38, fog: 0x141c30, ex: 0.56 },
];

const OBJ_RANGE = 4.2;

/** What the reward screen says when each boss falls. */
const REWARD_TEXT: Record<string, { title: string; sub: string; seal: string }> = {
  cookie: { title: "Cookie is defeated", sub: "The music box winds down. The toys go still.", seal: "Seal broken · The Green Gate answers the Core." },
  boe: { title: "Boe rests", sub: "The collar goes dark. He licks your hand, once, and lies down.", seal: "The red collar · Elspeth will want it back." },
  finlay: { title: "Finlay falls", sub: "The captain of the March kneels in the black rain and does not get up.", seal: "The Black Keep is silent. Beyond the ring, a stair runs down into ash." },
  bram: { title: "Bram falls", sub: "The warden kneels among the old stones. The trees lean back, and let go.", seal: "The thorn maul · The shrine is quiet again." },
  shift_below: { title: "The shift is over", sub: "The drum winds down. The board is full, and one small collar tag is left over.", seal: "Blue ore under the broken floor · The nineteenth tin has a toll number on it. Show Voss." },
  stevie: { title: "Stevie is flipped", sub: "He sits down on the bun, winded. The grill hisses on without him.", seal: "Stevie's Flipper · Burger Land is yours to wander." },
  grave_king: { title: "The Grave King falls", sub: "The court stops kneeling. One by one, the dead lie down.", seal: "The crown is broken · A shard points south-west, toward the salt road." },
};

/** `failed`: something the title screen cannot do without never arrived. */
export function mountGame(canvas: HTMLCanvasElement, overlay: HTMLDivElement, failed: (e: unknown) => void = () => {}): GameApi {
  // ------------------------------------------------------------ renderer and scene
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let view = readView();
  const isTouch = matchMedia("(pointer: coarse)").matches;
  const compactTouch = matchMedia("(pointer: coarse) and (max-height: 480px), (pointer: coarse) and (orientation: landscape) and (max-width: 760px)");
  // A first run starts on Low unless the graphics chip is known to be strong: the title screen renders the full
  // Hearthfen scene, and High by default saturates weak GPUs before the player can reach Settings (playtest
  // blocker #11 / M2). A stored choice always wins.
  // Xbox Safe Startup (engine/safeStart.ts): the first start on a console begins on Low
  if (isXbox()) safeStart(localStorage);
  const soft = isXbox() && softwareGpu(probeGpu());
  let preset: Quality = storedQuality(localStorage) ?? guessQuality({ gpu: isTouch ? "" : probeGpu(), touch: isTouch });
  // ?bench=1 pins the tier (?tier=, else the stored one), stops the automatic step-down and turns the test hooks on;
  // ?freeze=1 holds game time, wall-clock shader time and ambient particles still once in play (Docs/perf/README.md §3)
  const QS = new URLSearchParams(location.search);
  const BENCH = QS.get("bench") === "1";
  const W02 = QS.get("w02") === "1";
  const PINNED = diagPin(location.search); // ?diag=pin: the preset stays as picked while it is being read
  const homeTravelEnabled = localStorage.getItem("veyrmarch.ff.homeTravel") === "1";
  const FREEZE = QS.get("freeze") === "1";
  if (BENCH && isQuality(QS.get("tier"))) preset = QS.get("tier") as Quality;
  /** the three-step tier most of the code branches on; Ultra and Cinematic are High with more in `gfx` */
  let quality: Tier = tierOf(preset);
  let gfx: Gfx = resolveGfx(preset, BENCH ? {} : storedChanges(localStorage));
  const pace = new Pace();
  // ?fixed=1 (tests only: needs ?seed= or ?bench=1): every rendered frame advances the simulation by exactly 1/60 s
  // whatever the wall clock did, and gameplay timers read the simulated clock. With &hold=1 as well the simulation
  // stands still in play until a script asks for frames with __veyr.step(n), so that scripted input lands on the same
  // frame in every run.
  const FIXED = QS.get("fixed") === "1" && (QS.has("seed") || BENCH);
  const HOLD = FIXED && QS.get("hold") === "1";
  // WEATHER-01: the sky changes by itself in play. Scripted runs (bench, seeded, frozen, or any automated
  // browser) keep each zone's fixed air so that their captures and timings stay comparable; ?weather=live
  // or __veyr.setWeather("live") turns it on there, ?weather=zone turns it off anywhere.
  const LIVE_WEATHER = QS.get("weather") === "live" || (QS.get("weather") !== "zone" && !BENCH && !FREEZE && !QS.has("seed") && !navigator.webdriver);
  const CALM_FLASH = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BATCH_STEPS = BENCH && HOLD && QS.get("batchSteps") === "1";
  // PERF-01: zone unloading is on by default in solo play (opt out with veyrmarch.ff.zoneUnload=0).
  // Without it a traversal never releases a zone: textures 116 -> 662 and geometries 80 -> 368 across
  // the bench route, nothing released after 130 s idle (Docs/perf baseline 29 Nov 2026). unloadZone only
  // runs after a 120 s absence and refuses damaged mobs, damaged bosses, rematches and travel, and the
  // dispose queue never frees resources still in use or owned by `shared` (engine/dispose.ts).
  const zoneUnloadEnabled = (() => {
    try {
      return localStorage.getItem("veyrmarch.ff.zoneUnload") !== "0";
    } catch {
      return true;
    }
  })();
  let simMs = 0;
  /** frames a frozen benchmark view still holds back from drawing; endless until the script has placed the camera */
  /** High only; the player's own switch, on top of the system's reduced-motion setting. */
  let motionBlurOn = localStorage.getItem("veyrmarch.motionblur") !== "off";
  let benchGate = BENCH && FREEZE ? Infinity : 0;
  let stepLeft = 0;
  let stepDone: (() => void) | null = null;
  const simNow = () => (FIXED ? simMs : performance.now());
  const wallT = () => (FREEZE ? 0 : simNow() / 1000);
  installShading();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", powerPreference: "high-performance", stencil: false });
  // PERF-FLICKER: three.js asks for every new program's link status and info log as it is made, which makes the browser
  // finish that compile on the spot and gives up its parallel shader compile: a stall wherever a new material is first
  // drawn. three.js recommends turning this off in production; development builds (and ?shaderdebug=1) keep it.
  renderer.debug.checkShaderErrors = !import.meta.env.PROD || QS.get("shaderdebug") === "1";
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = gfx.shadows > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The main scene requests refreshes: always in bench, every other draw on High, and on change on Medium.
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc8bea8, 0.007);
  scene.background = new THREE.Color(0x1c1916);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 1500);
  camera.position.set(0, 6, -30);
  const hemi = new THREE.HemisphereLight(0xc8d0d8, 0x4e4434, 1.0);
  const sun = new THREE.DirectionalLight(0xffd2a0, 2.6);
  own(scene, "shared"); // whatever no zone root owns: the player, the sky, effects
  scene.add(hemi, sun, sun.target);
  const sunShadows = createSunShadows(scene, sun, renderer.shadowMap); // after the sun: some code takes the scene's first directional light
  const reshadow = () => {
    sunShadows.set(gfx.shadows, quality === "high" && gfx.ao > 0);
    setShadowTaps(sunShadows.plan.taps);
  };
  reshadow();
  const post = createPost(renderer, scene, camera);
  post.enabled = quality !== "low";
  const passCounter = createPassCounter(renderer, scene, post.passes);
  // the overlay's second half: what is being drawn and held, and on Xbox which of the console's budgets it is over.
  // Walking the scene costs a few milliseconds, so memory is counted every five seconds.
  let held3d = { at: -Infinity, texMB: 0, geoMB: 0 };
  let gpuName: string | null = null;
  const diagnostics = (s: PerfSample) => {
    if (s.t - held3d.at >= 5000) held3d = { at: s.t, texMB: Math.round(sceneTextureStats(renderer, scene).bytes / 1048576), geoMB: Math.round(sceneGeometryBytes(scene) / 1048576) };
    gpuName ??= probeGpu() || "not said";
    const console3d = isXbox() ? tv().console : null;
    const over = console3d ? overBudget(console3d, { calls: s.calls, tris: s.tris, texMB: held3d.texMB, geoMB: held3d.geoMB, heapMB: s.heapMB }) : [];
    return `\n${canvas.width}×${canvas.height}  res ${Math.round((gfx.adaptive ? pace.share : 1) * gfx.scale * 100)}%  view ${VIEW_METRES[gfx.view]} m  shadows ${gfx.shadows}` +
      `\ntex ~${held3d.texMB} MB  geo ~${held3d.geoMB} MB` +
      `\nzone ${P.zone}  built ${zones.size}  loading ${zoneLoads.size + modelsLoading() + groundLoading()}` +
      `\ngpu ${gpuName.slice(0, 60)}  max tex ${renderer.capabilities.maxTextureSize}` +
      (console3d ? `\n${CONSOLE_LABEL[console3d]}  ${tv().cap || 60} fps aim  ${XBOX_PROFILE[console3d].budget.calls} calls ${XBOX_PROFILE[console3d].budget.tris} tris\n${over.length ? `OVER ${over.join(", ")}` : "within budget"}` : "");
  };
  const perfHud = createPerfHud(renderer, () => quality, passCounter.passes, diagnostics);
  passCounter.set(BENCH || perfHud.on);
  passCounter.arm(BENCH);
  const fireLayer = new FireLayer(renderer, { resolution: quality === "low" ? 0.42 : 0.5, samples: 0, bloom: 0, exposure: 1 });
  const elementsVisuals = new ElementsVisuals();
  scene.add(elementsVisuals.points);
  type FireEntry = { anchor: THREE.Vector3; fire: Fire; zone: ZoneId };
  const fireEntries: FireEntry[] = [];
  const addFireAnchors = (zone: ZoneId, root: THREE.Object3D, anchors: THREE.Vector3[]) => {
    for (const anchor of anchors) {
      const type = anchor.y >= 2.3 ? "torch" : anchor.y <= 0.7 ? "campfire" : "brazier";
      const fire = fireLayer.add({ type, position: [anchor.x, anchor.y - (type === "torch" ? 0.08 : 0.18), anchor.z], shadow: false, lights: true });
      fire.visible = false;
      root.add(fire);
      fireEntries.push({ anchor, fire, zone });
    }
  };
  // PERF-01: the nearest-fire sort runs at most 4x/s (or when the zone changes or the player has moved 4 m);
  // the fire layer itself still updates every frame.
  // PERF-FLICKER (F-03, fire light capped per tier): every drawn fire brought two point lights of unlimited range, so a
  // torch-lit hall put up to 28 extra lights into every lit pixel on High, and the light count changed from zone to
  // zone, which recompiles every material's shader. Only the nearest few fires keep their lights now (a fire 20 m away
  // adds well under 1 % through the inverse-square fall-off), and unused slots are held by dark stand-in lights so the
  // count three.js compiles for stays the same in every zone. The flames themselves keep the per-tier budget.
  const fireLightSlots = (q: Tier) => (q === "low" ? 3 : q === "medium" ? 4 : 6);
  const fireLightPads: THREE.PointLight[] = [];
  let fireCacheT = -1;
  let fireCacheX = 0;
  let fireCacheZ = 0;
  let fireCacheZone: ZoneId | null = null;
  /** the drawn fires, nearest first */
  let fireNear: FireEntry[] = [];
  const updateFireFx = (dt: number) => {
    const budget = quality === "low" ? 5 : quality === "medium" ? 9 : 14;
    const now = performance.now();
    if (fireCacheZone !== P.zone || now - fireCacheT > 250 || Math.hypot(P.x - fireCacheX, P.z - fireCacheZ) > 4) {
      fireCacheT = now;
      fireCacheX = P.x;
      fireCacheZ = P.z;
      fireCacheZone = P.zone;
      const d2 = (e: FireEntry) => (e.anchor.x - P.x) ** 2 + (e.anchor.z - P.z) ** 2;
      fireNear = fireEntries.filter((e) => e.zone === P.zone).sort((a, b) => d2(a) - d2(b)).slice(0, budget);
      const active = new Set(fireNear.map((e) => e.fire));
      for (const e of fireEntries) e.fire.visible = active.has(e.fire);
    }
    fireLayer.update(dt); // turns each visible fire's own two lights on
    const slots = fireLightSlots(quality);
    let lit = 0;
    for (const e of fireNear) {
      const f = e.fire as Fire & { light?: THREE.PointLight | null; fill?: THREE.PointLight | null };
      if (!f.light || !f.fill) continue;
      const keep = lit < slots;
      f.light.visible = keep;
      f.fill.visible = keep;
      if (keep) lit++;
    }
    while (fireLightPads.length < slots * 2) {
      const pad = new THREE.PointLight(0xff8f45, 0, 1, 2);
      scene.add(pad);
      fireLightPads.push(pad);
    }
    for (let i = 0; i < fireLightPads.length; i++) fireLightPads[i].visible = i < (slots - lit) * 2;
    elementsVisuals.update(dt);
  };
  const hasFire = () => fireLayer.fires.some((fire) => {
    for (let obj: THREE.Object3D | null = fire; obj; obj = obj.parent) {
      if (!obj.visible) return false;
      if (obj === scene) return true;
    }
    return false;
  });
  post.setOverlay((color, depth, view, target) => {
    if (!hasFire()) return false;
    fireLayer.drawOver(color, depth, view, target);
    return true;
  });
  const shadowCache = new ShadowCache();
  scene.onBeforeRender = () => {
    if (!renderer.shadowMap.enabled) return;
    renderer.shadowMap.needsUpdate = quality === "medium" && !sunShadows.plan.wide
      ? BENCH || shadowCache.needsUpdate(scene, camera, sun, P.zone)
      : sunShadows.tick(BENCH);
  };
  /** one frame's drawing: every caller (the frame loop, the method-validation scene) goes through the same counters */
  const grassProjection = new THREE.Matrix4();
  const mobView = new THREE.Frustum(), mobViewM = new THREE.Matrix4(), mobBall = new THREE.Sphere(new THREE.Vector3(), 6);
  const grassView = { frustum: new THREE.Frustum(), focalPixels: 0 };
  const field = new GrassField();
  scene.add(field.root);
  const draw = (rdt: number) => {
    if (world) field.update(P.zone, zones.get(P.zone)?.root, world.col, gfx, quality, camera, canvas.height, decals.all);
    if (quality === "medium" && world && !field.active) {
      camera.updateMatrixWorld();
      grassView.frustum.setFromProjectionMatrix(grassProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      grassView.focalPixels = canvas.clientHeight * camera.projectionMatrix.elements[5] * 0.5;
      cullGrass(GRASS_METRES[gfx.grass], grassView);
    }
    passCounter.begin();
    encodeAir(false);
    if (post.enabled) post.render(rdt);
    else if (hasFire()) {
      // the layer tone-maps itself: give it the renderer's exposure so this path and renderer.render look the same
      fireLayer.exposure = renderer.toneMappingExposure;
      fireLayer.render(scene, camera);
    }
    else {
      encodeAir(true);
      renderer.render(scene, camera);
    }
    if (atEye && hands && !building) hands.draw(renderer, scene, camera, sun, hemi, digging?.glow);
    passCounter.end();
  };
  initKtx2(renderer, quality); // GX-B02: does nothing unless veyrmarch.ff.ktx2 is on
  setNpcRenderer(renderer); // the Adventurers 2.0 NPC bodies carry KTX2 textures whatever that flag says
  setModelRenderer(renderer); // MESHY-19 GLBs carry embedded KTX2 textures whatever that flag says (engine/models.ts)
  setLowTierModels(() => quality === "low"); // PERF-02: Low wolves load shared_mob_wolf_a_lod1.glb
  retierSurfaces(); // materials made at import time did not know the tier yet
  post.setLite(quality !== "high");
  post.setParts(gfx);
  const applyMotionBlur = () => post.setMotionBlur(motionBlurOn && !reducedMotion.matches ? 1 : 0);
  applyMotionBlur();
  reducedMotion.addEventListener("change", applyMotionBlur);
  const lightPool: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xff9a50, 0, 16, 1.6);
    scene.add(l);
    lightPool.push(l);
  }
  const lantern = new THREE.PointLight(0xffc890, 0, 13, 1.3);
  scene.add(lantern);
  const stage = new THREE.PointLight(0xffc888, 0, 26, 1.4);
  scene.add(stage);
  const sky = buildSky();
  scene.add(sky.mesh);
  const clouds = createClouds(renderer);
  sky.mesh.add(clouds.mesh);
  // The HDR is local and filtered once into a PMREM; failure is non-fatal so a
  // device with an unusual HDR decoder still gets the physical sky and lights.
  // hdrEnv: the sunset HDR (Low, interiors, and until the first sky render); skyEnv: the live sky (Medium/High outdoors)
  let hdrEnv: THREE.Texture | null = null;
  let skyEnv: ReturnType<typeof createSkyEnv> | null = null;
  let envGain = 1; // test hook (setEnvGain): scales the sky environment for calibration runs
  void installIbl(renderer, scene).then((env) => (hdrEnv = env)).catch((error) => console.warn("IBL unavailable; continuing with sky lighting", error));

  const audio = new Audio();
  audio.setMuted(localStorage.getItem("veyrmarch.muted") === "1");
  audio.setMusicMuted(localStorage.getItem("veyrmarch.muted.music") === "1"); // AUD
  for (const k of ["master", "music", "ambience", "sfx"] as const) {
    const v = Number(localStorage.getItem("veyrmarch.vol." + k) ?? NaN);
    if (Number.isFinite(v)) audio.setVolume(k, v);
  }
  const pxScale = { value: 400 };
  const glowI = { value: 0 };
  const dust = new Particles(900, false, pxScale);
  const sparks = new Particles(700, true, pxScale);
  // the running water of Hearthfen (engine/river.ts, engine/riverlife.ts)
  const riverBodies: { x: number; z: number }[] = [];
  /** the most skips this sitting, and whether a stone is about to leave the hand */
  let skimBest = 0;
  let pendingSkim = false;
  /** the nearest flint in the Giant Forest, while the bag is short of a knife's worth */
  const nextFlint = () => countOf(items, "mat_flint") >= 2 ? null : (world?.nodes ?? []).filter((n) => n.kind === "flint" && nodeLeft(n) > 0).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] ?? null;
  const riverScene: RiverScene = { now: 0, dt: 0, eye: { x: 0, z: 0 }, bodies: riverBodies, dark: 0, foul: 0, quality: "low", lead: () => fordLead(objective(), (id) => isActive(quests, id), nextFlint), tell: (line) => say(line) };
  // the time of day, so that everyone on a bank sees the same leap
  const riverClock = () => (FREEZE || FIXED ? wallT() : Date.now() / 1000);
  const riverSplash = (x: number, y: number, z: number, hard: number, cue: RiverCue) => {
    audio.river(cue, { pos: { x, y, z } });
    if (hard > 0) dust.burst(Math.round(4 + hard * 8), x, y + 0.05, z, 0.5 + hard * 0.7, 0xc4d0cc, 0.45, 0.07, { up: 1 + hard * 1.5, grav: 9, a: 0.75, spread: 0.4 });
  };
  const weather = new WeatherScaffold(quality);
  const fireflies = createFireflies(quality === "low" ? 36 : 90, pxScale);
  scene.add(fireflies.points);
  scene.add(dust.points, sparks.points);
  const woodcutting = new Woodcutting({
    burst: (...a) => dust.burst(...a), landed: (at) => audio.thud(nodeAt(at)),
    dropped: (at) => audio.thud({ ...nodeAt(at), vol: 0.5 }),
    rustle: (at, loud) => audio.gather("mat_fibre", { ...nodeAt(at), vol: loud }),
    ground: (x, z) => groundAt(x, z), solid: (x, z, r) => world?.col.resolve(x, z, r) ?? { x, z },
  });
  scene.add(woodcutting.root);
  scene.add(weather.root);
  const decals = new DecalPool(scene, shared.time);
  const flashes = new Flashes(scene);
  const lootPop = new LootPop(scene);
  const beam = new Beam(scene);
  flashes.eye = camera.quaternion;

  // ------------------------------------------------------------ state
  const subs = new Set<(h: Hud) => void>();
  let mode: Mode = "loading";
  let requestedWeather: WeatherLabel | "zone" | "live" = LIVE_WEATHER ? "live" : "zone";
  /** the weather as drawn and heard: eased toward what systems/weather.ts says the sky is doing */
  const wx: Weather = { ...CLEAR };
  let wxLabel: WeatherLabel = "clear";
  /** below freezing where you stand: what falls is snow, and what lies keeps */
  let wxCold = false;
  let wxLineT = 30;
  let wxWraps = 0, wxHourWas = -1, wxDayWas = -1;
  let boltT = 6, boltGlow = 0, thunderIn = -1;
  const wxGrey = new THREE.Color(), wxTint = new THREE.Color(), wxCool = new THREE.Color(0xdde6f0);
  /** roofed places take the weather of the land they stand in (heard on the roof, not seen) */
  const WX_LAND: Record<string, string> = { castle: "over", mine: "over", burger: "over", kennel: "hunt", citadel: "waste" };
  let ending: "finlay" | "graveking" = "finlay";
  let loading = 0;
  let loadingZone: ZoneId | null = null;
  let world: Overworld | null = null;
  let meal: CampMeal | null = null;
  let dun: Dungeon | null = null;
  let cookie: Cookie | null = null;
  /** every boss built so far (one per zone at most), by id */
  const bosses = new Map<string, Boss>();
  /** bosses whose fall this session already handled (the world flag can arrive first) */
  const bossFinished = new Set<string>();
  /** per boss: this character has never been paid for it, so its fall shows the reward screen */
  const rewardDue: Record<string, boolean> = {};
  let rewardBoss = "cookie";
  let doneBoss = "";
  let bossLine: Hud["bossLine"] = null;
  /** hazards under the local player (Finlay's rite): judged by this client */
  const hazards: { h: Hazard; left: number; decal: ReturnType<DecalPool["get"]>; zone: ZoneId }[] = [];

  /** The boss of the zone you stand in. */
  /** A hazard under the local player: a circle that bites after a countdown unless you leave it. */
  function localHazard(h: Hazard) {
    if (P.dead) return;
    if (h.text) speak(h.text, false);
    hazards.push({ h, left: h.t, decal: decals.get(), zone: P.zone });
    audio.charge();
  }
  function netHazard(q: PlayerState, h: Hazard) {
    if (!online || !q.cid) return;
    online.room.event({ k: "hz", to: q.cid, x: r2(h.x), z: r2(h.z), r: h.r, t: h.t, d: h.dmg, tx: h.text ?? "" }, true);
  }
  function updateHazards(dt: number) {
    for (let i = hazards.length - 1; i >= 0; i--) {
      const hz = hazards[i];
      hz.left -= dt;
      const k = 1 - Math.max(0, hz.left) / hz.h.t;
      hz.decal.show(0, hz.h.x, groundAt(hz.h.x, hz.h.z), hz.h.z, 0, hz.h.r, k, { color: 0x6a8a2a, alpha: 0.5 + k * 0.3 });
      if (hz.left > 0) continue;
      decals.release(hz.decal);
      hazards.splice(i, 1);
      const inside = Math.hypot(P.x - hz.h.x, P.z - hz.h.z) < hz.h.r && !P.dead;
      if (inside) {
        // the rite takes you: no block, no parry, a long stagger
        hurtPlayer(hz.h.dmg, hz.h.x, hz.h.z, { unblockable: true, knock: 2.4, src: "rite" });
        if (!P.dead) startAction("hurt", 1.2, 2);
        sparks.burst(30, P.x, P.y + 1.2, P.z, 3, 0x7a9a3a, 1.0, 0.2, { up: 2 });
        say("The rite takes you.");
      } else floater("Out of the circle", P.x, P.y + 2.2, P.z, "info");
    }
  }

  /** A boss line: a subtitle for everyone, and a voice where the device has one. */
  function speak(text: string, broadcast: boolean) {
    bossLine = { text, at: performance.now() };
    if (broadcast && online) online.room.event({ k: "say", t: text }, true);
    try {
      if (!audio.muted && "speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance(text);
        u.pitch = 0.55;
        u.rate = 0.92;
        u.volume = 0.9;
        window.speechSynthesis.speak(u);
      }
    } catch {
      /* no voice on this device: the subtitle carries it */
    }
    push();
  }

  /** A boss called back for another round: fought on this client only, harder, for crowns and a gilded trophy. */
  let rematch = "";
  /** the `src` a boss stamps on its own blows (the Grave King fights as Finlay); helpers stamp their own key */
  const BOSS_SRC = new Set(["cookie", "boe", "finlay", "rite"]);
  let rematchBase = 0;
  function startRematch(b: Boss) {
    rematch = b.def.id;
    rematchBase = b.max;
    b.setPuppet(false);
    b.reset();
    b.setMax(Math.round(rematchBase * REMATCH.hp));
    say(`${b.def.name} gets up. It remembers you.`);
  }
  function endRematch(won: boolean) {
    const b = bosses.get(rematch);
    const def = BOSSES[rematch];
    rematch = "";
    if (!b || !def) return;
    if (!won) b.setDead();
    b.setMax(rematchBase);
    if (!won) return;
    noteKill("boss_" + def.id);
    syncRack();
    grant([["coin_crown", rematchCrowns(def.crowns)]]);
    audio.reward();
    say(`${def.name} falls again. Its trophy on your rack is gilded.`);
  }

  function zoneBoss(): Boss | null {
    for (const b of bosses.values()) if (b.def.zone === P.zone) return b;
    return null;
  }
  function arenaOf(d: BossDef) {
    return { x: ZONES[d.zone].ox + d.x, z: d.z, r: d.r };
  }
  function allAdds(): Mob[] {
    const out: Mob[] = [];
    for (const b of bosses.values()) for (const m of b.adds) out.push(m);
    return out;
  }
  const mobs: Mob[] = [];
  // wildlife (WILDLIFE-01): carcasses waiting to be dressed
  let carcasses = new Carcasses();
  /** spawn keys whose animal lies dead here; a carcass entry is forgotten once its animal lives again */
  const lying = new Set<string>();
  let pendingDress: Mob | null = null;
  const npcs: Npc[] = [];
  /** background villagers per village zone (play/crowd.ts): scenery, outside the NPC list */
  const crowds = new Map<ZoneId, Crowd>();
  const addCrowd = (z: ZoneId, defs: NpcDef[], parent: THREE.Object3D) => {
    if (crowds.has(z)) return;
    const spots = crowdSpots(defs.flatMap((d) => d.stops), CROWD_BUDGET[quality].people);
    crowds.set(z, new Crowd(parent, z, spots, quality, "crowd-" + z, groundAt, z === "over" ? HEARTHFEN_LIFE : []));
  };
  const fakePeers: RemotePlayer[] = [];

  // ------------------------------------------------------------ zones
  const zones = new Map<ZoneId, ZoneBuild>();
  const zoneLoads = new Map<ZoneId, Promise<boolean>>();
  /** S6: the step each pending zone build is waiting on, so a load that never settles can be named (test hook zoneLoads). */
  const zoneLoadStage = new Map<ZoneId, string>();
  let mats: ReturnType<typeof makeMaterials> | null = null;
  /** every world flag the server has told us about (doors, gates, bosses); `flags` keeps the slice's named ones */
  const worldFlags: Record<string, boolean> = {};
  function zoneRoot(z: ZoneId): THREE.Object3D {
    return (zones.get(z) ?? zones.get("over")!).root;
  }
  function groundAt(x: number, z: number) {
    const b = zones.get(zoneAt(x));
    return b ? b.groundAt(x, z) : 0;
  }
  let digging: Digging | null = null;
  /** Far enough down that nothing on the surface can be reached, or matters. */
  const deepDown = () => P.zone === "over" && !!digging?.deep(P);
  function excavatedFloor(x: number, z: number, feet: number) {
    const cut = world?.terrain.excavation?.field;
    if (cut?.near(x, z)) return cut.floor(x, feet, z);
    const field = digging?.active && zoneAt(x) === "over" ? digging.field : undefined;
    return field && (field.near(x, z, 0) || field.below(x, feet, z)) ? field.floor(x, feet, z) : groundAt(x, z);
  }
  /** The surface under a point, by the same rule as the local player's own footsteps (AUDIO-02). */
  function surfaceAt(zone: ZoneId, x: number, z: number): "grass" | "dirt" | "stone" | "wood" {
    if (zone === "castle") return z > DUN.doorZ && z < DUN.galleryZ1 ? "wood" : "stone";
    if (zone !== "over") return zones.get(zone)?.surfaceAt?.(x, z) ?? "stone";
    if (!world) return "grass";
    if (zone === P.zone && digging?.near(P) && digging.under(P) && Math.hypot(x - P.x, z - P.z) < 1) return P.y < world.terrain.heightAt(x, z) - 4 ? "stone" : "dirt";
    if (world.decks.some((d) => x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ)) return "wood";
    if (world.ford.on(x, z)) return "stone";
    return world.terrain.pathAt(x, z) > 0.3 ? "dirt" : "grass";
  }
  function blockedAt(x: number, z: number) {
    const b = zones.get(zoneAt(x));
    return b?.blocked ? b.blocked(x, z) : false;
  }
  // AUD: the recorded piece sounding now, by title (null when the synthesised theme has the scene)
  let music: ReturnType<typeof musicNow>;
  let playingWas: string | null = null;
  const nowPlaying = () => {
    const id = audio.soundtrackState?.track;
    return id ? TRACKS[id as TrackId].title : null;
  };
  /** AUD: a boss still making his entrance; the recorded soundtrack may begin with him (the synthesised themes wait) */
  function musicIntroBoss(): string | null {
    const b = zoneBoss();
    return b && b.fighting && b.st === "intro" && Math.hypot(P.x - b.x, P.z - b.z) < b.def.r + 20 ? b.def.id : null;
  }
  /** Which theme the moment wants, and how hard the fighting is. */
  const CALM_KINDS = new Set<string>(["deer", "horse", "mouse", "rabbit"]);
  function musicNow(): { theme: ThemeId; intensity: number; boss?: string } {
    if (mode === "loading") return { theme: "none", intensity: 0 };
    if (mode === "title" || mode === "select" || mode === "create") return { theme: "title", intensity: 0 };
    if (mode === "end") return { theme: "ending", intensity: 0 };
    const b = zoneBoss();
    if (b && b.fighting && b.st !== "intro" && Math.hypot(P.x - b.x, P.z - b.z) < b.def.r + 20) {
      const id = b.def.id;
      if (id === "finlay" && hazards.length > 0) return { theme: "rite", intensity: 1, boss: id };
      return { boss: id, theme: id === "cookie" || id === "boe" || id === "finlay" || id === "grave_king" ? id : "keep", intensity: Math.min(1, b.phaseN / 3 + 0.2) };
    }
    let near = 0;
    for (const m of mobs) {
      if (m.zone !== P.zone || !m.alive || CALM_KINDS.has(m.kind)) continue;
      if (m.state !== "idle" && m.state !== "return" && m.state !== "flee" && Math.hypot(m.x - P.x, m.z - P.z) < 24) near++;
    }
    const intensity = Math.min(1, near / 2);
    const r = region ?? "";
    switch (P.zone) {
      case "over":
        return { theme: r === "hearthfen" ? "hearthfen" : r === "castle" || r === "nursery" ? "castle" : r === "kingdom" ? "kingdom" : "forest", intensity };
      case "burger":
        return { theme: "hearthfen", intensity };
      case "mine":
      case "castle":
        return { theme: "castle", intensity };
      case "kingdom":
        return { theme: r === "harrenvale" || r === "market" ? "town" : "kingdom", intensity };
      default:
        // a cave plays the theme of the land it looks like (ZONES[cave].music)
        return { theme: (isCave(P.zone) ? ZONES[P.zone].music : P.zone) as ThemeId, intensity };
    }
  }

  function regionTitle(reg: string): [string, string] {
    const t = (REGION_TITLE as Record<string, [string, string]>)[reg] ?? zones.get(P.zone)?.regions?.[reg];
    if (t) return t;
    const zn = ZONES[reg as ZoneId];
    return zn ? [zn.name, zn.sub] : [reg, ""];
  }
  let name = "Walker";
  let look: Look = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 };
  /** CHARSELECT-01: extra turn applied to the rig only, in select mode — the camera stays put, so dragging turns the character. */
  let previewSpin = 0;
  let items: Stack[] = [];
  let seals: string[] = [];
  let flags = freshFlags();
  const uid = uidMinter(() => items);
  let hour = 6.6;
  let playTime = 0;
  let deaths = 0;
  let lastKiller = "";
  let waking = false;
  let kills = 0;
  // progression (the server owns it; these mirror its last answer)
  let xp = 0;
  let level = 1;
  let xpLo = 0;
  let xpHi = LEVEL_XP[1];
  let quests: QuestBook = {};
  /** caches this character already opened in this world */
  const cacheFlags = new Set<string>();
  const killCounts: Record<string, number> = {};
  /** quest calls in flight, or resting after a "not yet": id -> when it may be asked again */
  const questWait = new Map<string, number>();
  let questT = 0;
  let banner: Hud["banner"] = null;
  let codex: Codex = freshCodex();
  let codexId = "local";
  /**
   * GP-maker: the craft count a shared realm keeps for this character (vm_char_json's `crafts`). Null in
   * single player, offline, and on a realm that keeps no count: there the device's codex counts, as before.
   * Device crafts are never sent to a shared realm; the realm's own count is the one it heals by.
   */
  let realmCrafts: number | null = null;
  /** The craft count Maker's Hands is judged on here. */
  const makerCrafts = () => realmCrafts ?? codex.crafts;
  /** The codex as the marks read it: in a shared realm that keeps a count, its count stands for Maker's Hands. */
  const markCodex = (): Codex => {
    const c = realmMarks ? realmCodex(codex, { ...realmMarks, crafts: codex.crafts }) : codex;
    return realmCrafts === null ? c : { ...c, crafts: realmCrafts };
  };
  /**
   * PROG-01: what the realm keeps of this character's deeds (kills by kind, parries, dodges, falls, zones walked).
   * Where it keeps them the Marks are judged on its counts; null on a realm with older SQL, where the device's
   * codex counts as before. Between answers from the realm, what happens here is added on so a rank is not late.
   */
  let realmMarks: RealmMarks | null = null;
  /** zones the realm itself has recorded as walked (realmMarks.z may run a zone ahead of it) */
  const realmZones = new Set<string>();
  /** the realm owns the talent book: ranks are spent through vm_talent */
  let realmTalents = false;
  /**
   * MARKS-02: burns and arrows waiting to be told to the realm, which counts each kind at most once every 0.3 s.
   * Ember can burn several foes at once, so notes go one at a time; a long burst is capped rather than queued
   * for minutes.
   */
  const noteQueue: ("burn" | "arrow")[] = [];
  let noteTimer: ReturnType<typeof setTimeout> | null = null;
  function queueNote(what: "burn" | "arrow", n = 1) {
    const f = what === "burn" ? "burns" : "arrows";
    // a realm with older SQL does not count these: the device's own count stands there
    if (!online || !realmMarks || realmMarks[f] === undefined) return;
    for (let i = 0; i < n && noteQueue.length < 16; i++) {
      noteQueue.push(what);
      realmMarks[f] = (realmMarks[f] ?? 0) + 1;
    }
    pumpNotes();
  }
  function pumpNotes() {
    if (noteTimer || !noteQueue.length) return;
    if (disposed || !online || !realmMarks) { noteQueue.length = 0; return; }
    markNote(noteQueue.shift()!);
    noteTimer = setTimeout(() => { noteTimer = null; pumpNotes(); }, 340);
  }
  function noteRealmMarks(v: unknown) {
    const m = readRealmMarks(v);
    if (!m) return;
    realmMarks = m;
    realmZones.clear();
    for (const z of m.z) realmZones.add(z);
  }
  /** Tells the realm of something only this client saw; its answer is the count that stands. */
  function markNote(what: "parry" | "dodge" | "zone" | "burn" | "arrow" | "gather") {
    const o = online;
    if (!o || !realmMarks) return;
    rpc<{ ok: boolean; marks?: unknown }>("vm_mark_note", { p_what: what })
      .then((r) => {
        if (online !== o) return;
        noteRealmMarks(r?.marks);
        // notes still waiting their turn stay counted here, so a rank does not slip back meanwhile
        if (realmMarks) for (const w of noteQueue) {
          const f = w === "burn" ? "burns" : "arrows";
          if (realmMarks[f] !== undefined) realmMarks[f]++;
        }
        checkMarks(deaths);
      })
      .catch(() => { /* the count is caught up by the next answer that carries the character */ });
  }
  /** Takes the talent book a realm answered with; false if it sent none. */
  function noteRealmTalents(v: unknown): boolean {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    realmTalents = true;
    talents = cleanTalents(v as TalentBook, level);
    codex.tal = talents;
    applyTalents();
    return true;
  }
  /** A count the shared realm reported (in a character, or after a craft); ignored where it keeps none. */
  function noteRealmCrafts(n: unknown) {
    if (realmCrafts !== null && typeof n === "number" && Number.isFinite(n)) realmCrafts = Math.max(0, Math.floor(n));
  }
  /** SURVIVAL-01: hunger belongs to this character alone (kept in its codex as `hu`, never sent to other players) */
  let hunger = readHunger(undefined);
  let hungerSaveT = 0;
  let hungerSeen: HungerState = hungerState(hunger);
  let rawEating = false;
  let marks = markBonuses({ c: codex, deaths: 0 });
  let dodgedAt = 0;
  let tip: Hud["tip"] = null;
  let pausedTip: Hud["tip"] = null;
  const pendingTips = new Set<string>();
  let tipT = 0;
  /** L3: run until the stick is let go */
  let sprintHeld = false;
  let shopId: string | null = null;
  /** consecutive connecting hits (Smacko's fourth hit lands twice) and a riposte after a parry (Finlay's Longsword) */
  let hitChain = 0;
  let riposte = 0;
  /** CB-04 (veyrmarch.ff.riposte): the game-clock second a parry's riposte window closes */
  let ripUntil = 0;
  let talents: TalentBook = {};
  let tm = talentMods(talents);
  /** DISC-01: the Techniques held in focus, and what they have primed in this fight */
  const tech = createTechniques();
  let focus: TechniqueId[] = [];
  const focusFree = () => Math.max(0, Math.min(focusSlots(level), openTechniques(level, { c: markCodex(), deaths }).length) - focus.length);
  let baseMaxHp = 0;
  let baseMaxStam = 0;
  let baseMana = 0;
  let toast = "";
  let toastId = 0;
  let placeName = "";
  let placeSub = "";
  let placeAt = 0;
  let placeBoss = false;
  /** when each region's notice was last shown: stepping back and forth over a boundary does not repeat it */
  const placeShown = new Map<string, number>();
  const PLACE_AGAIN_MS = 90000;
  let region: string | null = null;
  let talk: Hud["talk"] = null;
  let talkQueue: string[] = [];
  let talkTrades = false;
  let talkNpc: Npc | null = null;
  let onTalkEnd: (() => void) | null = null;
  let reward: Hud["reward"] = null;
  let fade = 0;
  let fadeTarget = 0;
  let fadeCb: (() => void) | null = null;
  // a clock moved on purpose (a night slept, a world entered) while the screen is black: the light is there at once,
  // and the black holds until it is. fadeHold is the longest it may still hold, in seconds.
  let lightCut = false;
  let clockAsked = false; // the realm has been asked for the hour and has not answered yet
  let clockSeq = 0; // counts questions to the realm about the hour, and the answers to a rest
  let sleptSeq = 0; // the last rest answered: news of the clock asked for before that is old
  let restAsk = 0; // the latest rest asked for: a slow answer to an earlier one must not open the eyes on a later one
  let fadeHold = 0;
  let hurtAt = 0;
  let combatT = 0;
  // the steed (data/steed.ts): whistled for, then ridden across the open lands; built once, kept while the game lives
  let steed: SteedBody | null = null;
  let riding = false;
  let steedCallT = 0;
  let saveT = 0;
  let hudT = 0;
  let fps = 60;
  let gateT = 0;
  let gateOpening = false;
  let weightX = 0;
  /** CB-12: speed scale of the roll in progress, so a longer roll covers the same ground */
  let rollMul = 1;
  /** CB-13: the special the swing in progress is (a running or a charged blow), or null */
  let swingSpecial: SpecialKind | null = null;
  /** CB-14: the blow being struck takes poise as a heavy one does (a crit, or a backstab on an unaware foe) */
  let blowHard = false;
  /** CB-16: the alternate weapon's uid (alt_uid), and when the swap in progress began (-1 for none) */
  let altUid: string | null = null;
  let swapAt = -1;
  const altKey = () => "veyrmarch.alt." + (online?.charId ?? "local");
  const getAlt = () => {
    if (!altUid) { try { altUid = localStorage.getItem(altKey()); } catch { /* storage may be off */ } }
    return altUid;
  };
  let respawnShrine = false;
  /** shrines this character has rested at in this world (fast travel targets), and where it wakes */
  const discovered = new Set<string>(["hearthfen"]);
  let lastShrine: string | null = null;
  let mapHere: string | null = null;
  let waystoneNote = "";
  let introSeen = false;
  /** the camera leaves the shoulder to show a boss as it wakes */
  const INTRO_CAM = 3.2;
  let introCam = 0;
  let introBoss: { x: number; y: number; z: number; def: BossDef } | null = null;
  let stationNear: Station = "hand";
  let prompt = "";
  let promptAct: (() => void) | null = null;
  let deadMobs = new Set<string>();
  let ringT = 0;
  /** the cut rope has been looked at this visit; after that the bell can still be rung with a pebble */
  let ropeSeen = false;
  let bossDoneT = -1;
  let revealT = 0;
  let revealed = false;
  const good = { x: SPAWN.x, z: SPAWN.z, yaw: 0, cam: 0 };
  let nanWarned = false;

  // ------------------------------------------------------------ online state (null in single player)
  type Online = {
    realm: Realm;
    exchange: Exchange;
    room: Room;
    worldId: string;
    code: string;
    worldName: string;
    charId: string;
    day: number;
    remotes: Map<string, RemotePlayer>;
    tickT: number;
    beatT: number;
    playAcc: number;
    boss: Record<string, BossJson>;
    arenaEmptyT: number;
    wxSent: number;
    runner: boolean;
    lastBeat: number;
    names: Set<string>;
    hostedQuestIds?: ReadonlySet<string>;
    mining: boolean | null;
    /** Stage A receiver rules and the runner lease (MP-01..03); null unless `veyrmarch.ff.mpA` is on */
    sa: StageA | null;
    /** MP-11: the foes this player has hit, told to the realm once each; null unless `veyrmarch.ff.mpB` is on in a shared world */
    eng: EngageQueue | null;
    /** MP-12: kill reports and reward claims; null unless `veyrmarch.ff.mpB` and Stage A are on in a shared world (then vm_loot is not used) */
    claims: ClaimQueue | null;
    /** foes seen dead here (cleared, with their claims, when the foe stands again) */
    reported: Set<string>;
    act1Missions: boolean;
    /** MP-10: the chapters this realm carries (vm_content); 1 until it answers, or on a realm without it */
    content: number;
  };
  let online: Online | null = null;
  let homestead = emptyHomestead();
  let homeView: ReturnType<typeof createHomesteadView> | null = null;
  let homeReady = false;
  let homeBusy = false;
  let building = false;
  let removing = false;
  let buildKind: PieceKind = "floor";
  let buildTurn = 0;
  /** the last protected-site answer: the ghost asks every frame, the ground only changes with the spot */
  const buildSeen = new THREE.Vector3();
  let buildSite = { spot: "", issue: "" };
  /** The real rule comes with the world; nothing may stand anywhere until it has. */
  let siteIssue: typeof import("./systems/site-issue").siteIssue = () => "This place is protected.";
  let buildPiece: Piece | null = null;
  let buildIssue = "";
  let hotbar: string[] = Array(HOTBAR_SIZE).fill("");
  let hotbarSelected = 0;
  /**
   * The player's own slot choices, per character, in localStorage
   * (`veyrmarch.hotbar.<charId>`). Null until a character is in and no save
   * was found — then the deterministic derivation fills the bar instead, so a
   * character with no saved assignment is exactly as before. This is a
   * client-side preference, not shared state, so it is not sent to the realm.
   * `hotbar` (the live view in the HUD) is reconciled from this every
   * snapshot: saved choices stand, dropped items vacate their slot and refill
   * deterministically, and a slot the player cleared stays clear.
   */
  /**
   * The quest the player chose to follow in the Journal, per character, in localStorage
   * (`veyrmarch.follow.<charId>`): a client-side preference like the hotbar, not sent to the realm.
   * Null follows the main road as before.
   */
  let followQuest: string | null = null;
  const followKey = (id: string) => "veyrmarch.follow." + id;
  let hotbarSaved: string[] | null = null;
  let hotbarCharId = "";
  const hotbarKey = (id: string) => "veyrmarch.hotbar." + id;
  function loadHotbar(id: string) {
    hotbarCharId = id;
    try {
      followQuest = localStorage.getItem(followKey(id));
    } catch { followQuest = null; }
    let saved: string[] | null = null;
    try {
      saved = decodeHotbarAssignment(localStorage.getItem(hotbarKey(id)));
    } catch { /* storage is optional */ }
    hotbarSaved = saved;
    hotbar = saved ? [...saved] : Array(HOTBAR_SIZE).fill("");
  }
  function saveHotbar() {
    if (!hotbarCharId || hotbarSaved === null) return;
    try {
      localStorage.setItem(hotbarKey(hotbarCharId), encodeHotbarAssignment(hotbarSaved));
    } catch { /* storage is optional */ }
  }
  let chestKey: string | null = null;
  let warmedAt = -Infinity;
  let buildAim: THREE.Vector2 | null = null;
  /** metres ahead a controller has set the piece at; 0 follows the view */
  let buildReach = 0;
  const homeNdc = new THREE.Vector2();
  const soloSession = () => !online || online.realm.solo;
  /** changes with every new action, so other screens restart a repeated swing */
  let actionCount = 0;
  /** keyed dead foes: seconds until they stand again (Infinity: for good) */
  const deadLeft = new Map<string, number>();
  const unloadedMobKeys = new Set<string>();
  const reloadedTimers = new Set<string>();
  let pendingRevive: string | null = null;
  // MP-14 (veyrmarch.ff.mpB): the realm decides who is downed and who may stand them up
  const downWatch = new DownWatch();
  const revChan = new ReviveChannel();
  let downed = false;
  const encJoin = new EncounterJoiner();
  const bossSizer = new BossSizer();
  let wasInArena = false;
  const parryGate = new ParryGate();
  let reviveBusy = false;
  let lastBossSt = "";
  /** A reward that arrived while the player was down or in a menu waits for them. */
  let rewardWaiting = false;
  /** the chapter ended while a menu was open: show the ending when play resumes */
  let endingDue = false;
  const r2 = (v: number) => Math.round(v * 100) / 100;

  // player
  const playerGait = newGait();
  const P: PlayerState & {
    stam: number; maxStam: number; mana: number; maxMana: number; vx: number; vz: number; kx: number; kz: number; speed: number;
    action: HumanAction; at: number; dur: number; hitAt: number; hitDone: boolean; combo: number; comboT: number; queued: boolean;
    holding: boolean; holdT: number; dodgeX: number; dodgeZ: number; stamT: number; hurtT: number; deadT: number; phase: number;
    lastStep: number; regenT: number; emberCd: number; sprint: boolean;
  } = {
    x: SPAWN.x, y: 0, z: SPAWN.z, yaw: SPAWN.yaw, hp: 100, maxHp: 100, iframe: 0, blocking: false, blockT: 0, shield: false, dead: false, zone: "over" as ZoneId,
    stam: 100, maxStam: 100, mana: 0, maxMana: 0, vx: 0, vz: 0, kx: 0, kz: 0, speed: 0,
    action: "none", at: 0, dur: 1, hitAt: 0.4, hitDone: true, combo: 0, comboT: 0, queued: false,
    holding: false, holdT: 0, dodgeX: 0, dodgeZ: 0, stamT: 0, hurtT: 0, deadT: 0, phase: 0, lastStep: 0, regenT: 0, emberCd: 0, sprint: false,
  };
  let playerRig: Rig | null = null;
  let playerPoser: Poser | null = null;
  let playerActor: ModelActor | null = null;
  let heldMain: THREE.Object3D | null = null;
  // blade base and tip in the grip socket's space, for the swing trail
  const bladeBase = new THREE.Vector3(), bladeTip = new THREE.Vector3();
  const swingTrail = new Trail(scene);
  function measureBlade(w: THREE.Object3D) {
    w.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(w);
    const size = bb.getSize(new THREE.Vector3());
    const ax = size.x > size.y && size.x > size.z ? "x" : size.y > size.z ? "y" : "z";
    const far = Math.abs(bb.max[ax]) > Math.abs(bb.min[ax]) ? bb.max[ax] : bb.min[ax];
    bb.getCenter(bladeTip);
    bladeBase.copy(bladeTip);
    bladeTip[ax] = far;
    bladeBase[ax] = far * 0.3;
  }
  const _tb = new THREE.Vector3(), _tt = new THREE.Vector3();
  function updateTrail(dt: number) {
    const cutting = !!heldMain && isSwing(P.action) && trailOn(P.action, P.at / P.dur, mainWeapon().id !== "wpn_fists");
    const grip = playerActor?.handR ?? playerRig?.sockets.gripR;
    if (atEye || !cutting || !grip) return swingTrail.update(dt);
    grip.updateWorldMatrix(true, false);
    const heavy = P.action === "heavy";
    swingTrail.update(dt, grip.localToWorld(_tb.copy(bladeBase)), grip.localToWorld(_tt.copy(bladeTip)), heavy ? 0xffc890 : 0xfff0dc, heavy ? 0.7 : 0.45);
  }
  let heldOff: THREE.Object3D | null = null;
  let heldVisualSerial = 0;
  let stowedSerial = 0;
  let stowedMain: THREE.Object3D | null = null;
  let stowedId: string | null = null;
  let stowSocketBone: THREE.Object3D | null = null;
  let stowSocketGroup: THREE.Group | null = null;
  const trinketWear = new TrinketWear();

  // camera
  let hands: FirstPerson | null = null;
  let atEye = false;
  let stride = 0;
  let thirdPitch = 0.3, eyePitch = 0.08;
  let eyeStature = 1.8;
  function setView(change: Partial<View>) {
    const next = sanitize({ ...view, ...change });
    if (next.first !== view.first) {
      if (digging?.snug) {
        // down here both views are the miner's own eyes: the look stays, and the shoulder camera will find it when it returns
        eyePitch = camPitch;
        thirdPitch = pitchLimit(shoulderTilt(camPitch), false);
      } else if (next.first) {
        thirdPitch = camPitch;
        camPitch = eyePitch;
      } else {
        eyePitch = camPitch;
        camPitch = thirdPitch;
      }
      lookT = 0;
      buildAim = null;
    }
    view = next;
    saveView(view);
    if (mode === "play") nearestInteract();
    push();
  }
  let camYaw = 0;
  let camPitch = 0.3;
  let camDist = 5.6;
  let camHold: number | null = null; // GX-A01 close camera (dev hook)
  let camSnap = false; // GX-A01 close camera (dev hook)
  let lookT = 10;
  let shake = 0;
  /** 0 by day, 1 in the dead of night, as the sky is lit just now. */
  let night = 0;
  let hitStop = 0;
  /** the world slows for a moment after a roll passes through a blow */
  let slowT = 0;
  /** what each villager last remarked on, so they do not repeat themselves */
  const remarked: Record<string, string> = {};
  /** villagers who have already passed on a rumour this session */
  const gossiped = new Set<string>();
  /** NPC-02: where each villager is in their lines, and what they last said about the moment */
  const talkMem = newTalkMemory();
  /** the cold open: a brand-new solo character meets a dead knight on the Kingsroad, loses, and wakes in Hearthfen */
  let cold: { mob: Mob; t: number; x: number; z: number } | null = null;
  let coldDue = false;
  const placeFound = (id: string) => codex.f.includes(id) || cacheFlags.has(id) || !!(flags as Record<string, boolean>)[id];
  const camPos = new THREE.Vector3(0, 8, -40);
  const camTgt = new THREE.Vector3();
  /** reused for the audio listener's forward vector each frame (AUDIO-02) */
  const camFwd = new THREE.Vector3();
  /** AUDIO-02: where the player hears from (their head), so the trailing camera does not push every sound away */
  const earPos = new THREE.Vector3();
  /** AUDIO-02: a resource node as a place a sound comes from */
  const nodeAt = (n: { x: number; y: number; z: number }, eventId?: string) => ({ pos: { x: n.x, y: n.y + 0.8, z: n.z }, eventId });

  // input
  let stickX = 0;
  let stickY = 0;
  const keys = new Set<string>();
  const heldBinding = (action: Binding) => codes(action).some(code => keys.has(code));
  const releases = new Map<string, Press>();

  // projectiles
  const bolts: Projectile[] = [];
  const boltGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xffa040 });
  const boltMeshes: THREE.Mesh[] = [];

  // floaters
  const floaters: Floater[] = [];
  const bars = new Map<number, HTMLDivElement>();

  // MP-31 (veyrmarch.ff.mpB): the boss's party size and damage multiplier are the realm's (n_locked, dmg in the boss
  // JSON); the runner applies the multiplier to what it sends. Solo, flag off and n = 1 are exactly 1.
  const bossLog: { boss: string; base: number; sent: number; to: string; n: number }[] = [];
  const partyOf = (id: string | undefined): { n: number; dmg: number } => {
    const st = id && online && mpB() && !online.realm.solo ? online.boss[id] : undefined;
    return st && st.n_locked && st.n_locked > 1 ? { n: st.n_locked, dmg: st.dmg ?? 1 } : { n: 1, dmg: 1 };
  };
  const scaled = (src: string | undefined, base: number, to: string) => {
    const m = partyOf(src);
    if (m.n < 2) return base;
    const sent = partyDmg(base, m.dmg);
    bossLog.push({ boss: src ?? "", base, sent, to, n: m.n });
    if (bossLog.length > 200) bossLog.shift();
    return sent;
  };
  const env: BossEnv = {
    party: (id) => partyOf(id).n,
    hazard: (q, h) => {
      const sent = scaled(h.kind === "rite" ? zoneBoss()?.def.id : undefined, h.dmg, q.cid ?? "self");
      const hz = sent === h.dmg ? h : { ...h, dmg: sent };
      return q === P ? localHazard(hz) : netHazard(q, hz);
    },
    speak: (text) => speak(text, true),
    time: 0,
    player: P,
    hurtPlayer: (d, sx, sz, o) => hurtPlayer(d, sx, sz, o),
    players: () => (online ? [P as PlayerState, ...livePeers()] : [P]),
    hurt: (q, d, sx, sz, o) => {
      const sent = scaled(o?.src, d, q.cid ?? "self");
      return q === P ? env.hurtPlayer(sent, sx, sz, o) : netHurt(q, sent, sx, sz, o);
    },
    dust, sparks, decals, flashes, beam, audio,
    col: null as unknown as Env["col"],
    groundAt: (x, z) => digging?.top(x, z) ?? groundAt(x, z),
    blocked: (x, z, y) => blockedAt(x, z) || y !== undefined && !!digging?.wall(x, z, y),
    // Hearthfen's houses and the castle's halls stand inside the outdoor map: nothing wild lives there
    sheltered: (x, z, zn) => zn === "over" && ["hearthfen", "dungeon", "nursery"].includes(regionAt(x, z)),
    shake: (a) => (shake = Math.max(shake, a)),
    heard: (x, z, zn, r = 45) => zn === P.zone && Math.hypot(x - P.x, z - P.z) < r,
    floater: (t, x, y, z, k) => floater(t, x, y, z, k),
    combat: () => (combatT = 3),
    parent: (zn) => zoneRoot(zn),
    flag: (f) => !!worldFlags[f],
    say: (text) => say(text),
  };
  const companion = new DogCompanion(readCompanion(null));
  let companionAttached = false;
  const saveCompanion = () => {
    try { localStorage.setItem("veyrmarch.companion." + codexId, JSON.stringify(companion.snapshot())); } catch { /* storage is optional */ }
  };

  // ------------------------------------------------------------ helpers
  // First-fight coach: one line the first time each combat idea happens to a new character (systems/combat/coach.ts)
  const coachKey = () => "veyrmarch.coach." + (online?.charId ?? "local");
  let coach = new Coach();
  let coachFor = "";
  function loadCoach() {
    if (coachFor === coachKey()) return;
    coachFor = coachKey();
    let raw: string | null = null;
    try { raw = localStorage.getItem(coachFor); } catch { /* storage may be off */ }
    coach = new Coach(readCoach(raw));
  }
  function coachNote(ev: CoachEvent) {
    loadCoach();
    if (coach.done || mode !== "play") return;
    const line = coach.note(ev, playTime, level);
    if (!line) return;
    try { localStorage.setItem(coachKey(), JSON.stringify(coach.list())); } catch { /* storage may be off */ }
    say(line);
  }

  function say(text: string) {
    toast = text;
    toastId++;
    push();
  }

  function floater(text: string, x: number, y: number, z: number, kind: FloatKind = "dmg", of?: object) {
    // the newest number is the one to read: the last one on the same foe goes at once
    if (of) for (const f of floaters) if (f.of === of) f.life = Math.min(f.life, 0.1);
    if (floaters.length > 26) {
      const f = floaters.shift()!;
      f.el.remove();
    }
    const el = document.createElement("div");
    el.className = "vm-float vm-float-" + kind;
    el.textContent = text;
    overlay.appendChild(el);
    const life = kind === "loot" ? 2 : kind === "info" || kind === "heal" ? 1.6 : kind === "crit" ? 1.3 : 0.9;
    const jit = of ? 0 : 0.4;
    const f: Floater = { el, x: x + (Math.random() - 0.5) * jit, y, z: z + (Math.random() - 0.5) * jit, life, max: life, kind, lift: -1, w: text.length * (kind === "crit" ? 13 : kind === "info" || kind === "heal" ? 8 : 11) + 6, of };
    // words make way for numbers: updateOverlay places the last in the list first
    const at = of ? -1 : floaters.findIndex((q) => q.of);
    if (at < 0) floaters.push(f);
    else floaters.splice(at, 0, f);
    return el;
  }

  /** px taken on screen: foe bars as last drawn, then this frame's words, so that numbers stand clear of both */
  const lanes = new Lanes();
  /** Where a word really stands: clear of the bars and of every newer word, and a blow taken beside you, not on you. */
  function stand(f: Floater, p: { x: number; y: number } | null, dt: number) {
    if (f.kind === "hurt") {
      if (atEye || !p) p = { x: canvas.clientWidth * 0.5, y: canvas.clientHeight * 0.6 };
      p.x -= 52;
    }
    if (f.kind === "loot") {
      // what the ground gave is read in the clear middle of the screen, however steeply one digs: never behind the quest or the panel
      const w = canvas.clientWidth, h = canvas.clientHeight, side = f.w / 2 + 14;
      p = { x: Math.max(side, Math.min(w - side, p?.x ?? w / 2)), y: Math.max(h * (h > w ? 0.5 : 0.36), Math.min(h * 0.62, p?.y ?? 0)) };
    }
    if (!p) return null;
    const lift = p.y - lanes.place(p.x, p.y, f.w, f.kind === "crit" ? 26 : 21);
    f.lift = f.lift < 0 ? lift : f.lift + (lift - f.lift) * Math.min(1, dt * 16);
    p.y -= f.lift;
    return p;
  }

  const v3 = new THREE.Vector3();
  function project(x: number, y: number, z: number) {
    v3.set(x, y, z).project(camera);
    if (v3.z > 1) return null;
    return { x: (v3.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v3.y * 0.5 + 0.5) * canvas.clientHeight };
  }

  const npcPlates = new NpcPlates(overlay);
  const npcLabels: Label[] = [];
  /** names over the people near you, and whatever they are calling out (play/npc-plates.ts) */
  function updateNpcPlates(dt: number) {
    npcLabels.length = 0;
    if (mode === "play" && world && !deepDown()) {
      for (const n of npcs) if (n.zone === P.zone && n.rig.group.visible) npcLabels.push({ id: n.def.id, x: n.x, y: n.y + (n.def.look.height ?? 1.75), z: n.z, name: n.def.name, role: n.def.role, say: n.hail });
      crowds.get(P.zone)?.eachSpeech((id, x, y, z, say) => npcLabels.push({ id: "crowd:" + id, x, y, z, name: "", role: "", say }));
    }
    npcPlates.update(dt, npcLabels, P, camera.position, project, (x, z) => world!.col.hit(x, z, 0));
  }

  function updateOverlay(dt: number) {
    updateNpcPlates(dt);
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      f.y += dt * (f.of ? 0.5 : f.kind === "loot" ? 0.4 : 0.9);
      const p = stand(f, project(f.x, f.y, f.z), dt);
      if (f.life <= 0 || !p) {
        f.el.remove();
        floaters.splice(i, 1);
        continue;
      }
      const k = f.life / f.max;
      f.el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%) scale(${0.85 + Math.min(1, (1 - k) * 6) * 0.25})`;
      f.el.style.opacity = String(Math.min(1, k * 3));
    }
    const seen = new Set<number>();
    const list: { id: number; x: number; y: number; z: number; hp: number; max: number; reel: boolean }[] = [];
    // a foe that has just fallen keeps its bar for a moment, so the killing blow is seen to empty it
    const barred = (m: Mob) => m.hp < m.max && m.zone === P.zone && (m.alive || (m.deadT < 0.45 && bars.has(m.id)));
    if (mode === "play" && !deepDown()) {
      for (const m of mobs) if (barred(m) && m.distTo(P.x, P.z) < 26) list.push({ id: m.id, x: m.x, y: m.y + m.cfg.height + 0.5, z: m.z, hp: m.hp, max: m.max, reel: m.state === "stagger" });
      for (const m of allAdds()) if (barred(m)) list.push({ id: m.id, x: m.x, y: m.y + m.cfg.height + 0.5, z: m.z, hp: m.hp, max: m.max, reel: m.state === "stagger" });
    }
    lanes.begin(); // the words are placed; the bars start the next frame's
    for (const b of list) {
      const p = project(b.x, b.y, b.z);
      if (!p) continue;
      seen.add(b.id);
      let el = bars.get(b.id);
      if (!el) {
        el = document.createElement("div");
        el.className = "vm-bar";
        el.innerHTML = "<i></i><b></b>";
        (el.lastChild as HTMLElement).style.width = "100%";
        overlay.appendChild(el);
        bars.set(b.id, el);
      } else (el.lastChild as HTMLElement).style.width = `${Math.max(0, (b.hp / b.max) * 100)}%`; // what the blow took drains after it
      el.classList.toggle("reel", b.reel);
      lanes.place(p.x, p.y, 50, 10);
      el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`;
      (el.firstChild as HTMLElement).style.width = `${Math.max(0, (b.hp / b.max) * 100)}%`;
    }
    for (const [id, el] of bars)
      if (!seen.has(id)) {
        el.remove();
        bars.delete(id);
      }
    if (online) {
      const now = performance.now();
      const inWorld = mode !== "title" && mode !== "select" && mode !== "create" && mode !== "loading";
      for (const r of online.remotes.values()) {
        const st = r.state;
        const dist = Math.hypot(st.x - P.x, st.z - P.z);
        const p = inWorld && r.rig.group.visible && dist < 55 ? project(st.x, st.y + 2.2, st.z) : null;
        if (!p || !r.live(now)) {
          r.plate.style.display = "none";
          continue;
        }
        r.plate.style.display = "";
        r.place(p.x, p.y);
        r.plate.style.opacity = String(Math.max(0.35, Math.min(1, 1.4 - dist / 40)));
        r.plate.classList.toggle("down", st.dead);
        r.plate.classList.toggle("hurt", st.hp < st.maxHp);
        ((r.plate.lastChild as HTMLElement).firstChild as HTMLElement).style.width = `${Math.max(0, Math.min(100, (st.hp / st.maxHp) * 100))}%`;
      }
    }
  }

  /** the modifier on the weapon in hand ("" for none) */
  function mainMod() {
    return items.find((s) => s.equipped && ITEMS[s.def]?.slot === "main")?.mod ?? "";
  }
  function mainWeapon() {
    const eq = equipped(items, "main");
    return item(eq?.def ?? "wpn_fists");
  }

  function equippedDefs(): ItemDef[] {
    const out: ItemDef[] = [];
    for (const s of items) if (s.equipped && ITEMS[s.def]) out.push(ITEMS[s.def]);
    return out;
  }
  /** Body armour (not the shield, which works by blocking). */
  function gearDefence() {
    let d = 0;
    for (const it of equippedDefs()) if (it.kind === "armour" && it.slot !== "off") d += it.defence;
    for (const s of items) if (s.equipped && s.mod) d += MODIFIERS[s.mod]?.def ?? 0;
    return d;
  }
  function setWorn(set: string) {
    return equippedDefs().filter((it) => it.set === set).length >= (SET_BONUS[set]?.pieces ?? 5);
  }
  /** Weapon speed by family: daggers are quick, greatswords take their time. */
  function swingScale(w: ItemDef) {
    return ({ dagger: 0.82, fists: 0.85, sword: 1, spear: 1.05, mace: 1.1, axe: 1.12, greatsword: 1.28, pick: 1 } as Record<string, number>)[w.family] ?? 1;
  }

  let wornCode = "";
  let playerSkin: RealSkin | null = null;
  type V3 = [number, number, number];
  const STOW = { at: [-0.18, 1.62, -0.22] as V3, rot: [0, 0, -2.6] as V3 };

  function dressWeapon(placeholder: THREE.Object3D, w: ItemDef, isCurrent: () => boolean, onSwap: (model: THREE.Object3D) => void) {
    const held01 = resolveWeapons01Held(w);
    if (!held01) return;
    void loadModel(weapons01Url(held01.file)).then((tpl) => {
      if (!isCurrent()) return;
      const parent = placeholder.parent;
      if (!parent) return;
      const model = new THREE.Group();
      const body = tpl.scene.clone(true);
      body.rotation.set(...held01.fit.rot);
      body.scale.setScalar(held01.fit.scale);
      body.position.set(...held01.fit.at);
      body.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      model.add(body);
      model.name = placeholder.name.startsWith("stowed:") ? "stowed:" + held01.key : "held:" + held01.key;
      parent.remove(placeholder);
      onSwap(model);
      parent.add(model);
    }, () => {});
  }

  function stowSocket(): THREE.Object3D | null {
    if (!playerRig) return null;
    const bone = playerActor ? playerActor.root.getObjectByName("mixamorig:Spine2") : playerRig.bones.chest;
    const frame = playerActor ? playerActor.root.parent : playerRig.group;
    if (!bone || !frame) return null;
    if (stowSocketBone === bone && stowSocketGroup) return stowSocketGroup;
    bone.updateWorldMatrix(true, false);
    frame.updateWorldMatrix(true, false);
    const W = new THREE.Matrix4().compose(
      new THREE.Vector3(...STOW.at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...STOW.rot)),
      new THREE.Vector3(1, 1, 1),
    );
    W.premultiply(frame.matrixWorld);
    const local = bone.matrixWorld.clone().invert().multiply(W);
    const socket = new THREE.Group();
    socket.name = "stow:back";
    local.decompose(socket.position, socket.quaternion, socket.scale);
    bone.add(socket);
    stowSocketBone = bone;
    stowSocketGroup = socket;
    return socket;
  }

  function syncStowed() {
    if (!playerRig) return;
    const id = stowedWeaponId(hotbar, mainWeapon().id);
    const socket = id ? stowSocket() : null;
    if (id === stowedId && (!id || stowedMain?.parent === socket)) return;
    stowedId = id;
    const serial = ++stowedSerial;
    stowedMain?.parent?.remove(stowedMain);
    stowedMain = null;
    if (!id || !socket) return;
    const w = ITEMS[id];
    if (!w) return;
    const placeholder = weaponModel(id);
    placeholder.name = "stowed:" + id;
    stowedMain = placeholder;
    socket.add(placeholder);
    dressWeapon(placeholder, w, () => serial === stowedSerial && stowedMain === placeholder, (model) => {
      stowedMain = model;
    });
  }

  function syncGear() {
    P.calm = items.some((s) => s.equipped && s.def === "trk_hound_bell");
    P.main = mainWeapon().id;
    P.kit = kitOf(equippedDefs());
    if (!playerRig) return;
    // armour is part of the body mesh: a change of armour rebuilds the body (this runs again from there)
    const code = armourCode(armourLook(equippedDefs()));
    if (code !== wornCode) {
      wornCode = code;
      buildPlayer();
      return;
    }
    const w = mainWeapon();
    if (hands && w.family === "bow") prepareArrow(hands);
    const serial = ++heldVisualSerial;
    if (heldMain) heldMain.parent?.remove(heldMain);
    heldMain = null;
    if (w.id !== "wpn_fists") {
      heldMain = weaponModel(w.id);
      measureBlade(heldMain);
      // BOW-STAFF-01: a bow is held in the left hand (the right draws the string); everything else in the right
      const side = resolveWeapons01Held(w)?.hand === "L" ? "L" : "R";
      const actorHand = side === "L" ? playerActor?.handL : playerActor?.handR;
      if (actorHand) {
        const k = 1 / playerActor!.root.scale.x;
        heldMain.scale.multiplyScalar(k);
        bladeBase.multiplyScalar(k);
        bladeTip.multiplyScalar(k);
        actorHand.add(heldMain);
      } else playerRig.sockets["grip" + side].add(heldMain);
      const held = heldMain;
      dressWeapon(held, w, () => {
        if (serial !== heldVisualSerial || heldMain !== held) return false;
        return true;
      }, (model) => {
        measureBlade(model);
        const k = 1 / (playerActor?.root.scale.x ?? 1);
        model.scale.setScalar(k);
        bladeBase.multiplyScalar(k);
        bladeTip.multiplyScalar(k);
        heldMain = model;
      });
    }
    const shield = items.find((s) => s.equipped && ITEMS[s.def]?.moveset === "shield");
    const sh = !!shield;
    P.shield = sh;
    if (heldOff) heldOff.parent?.remove(heldOff);
    heldOff = null;
    if (sh) {
      heldOff = weaponModel(shield.def === "arm_stump_shield" ? "shield" : shield.def);
      heldOff.rotation.set(0, Math.PI / 2, 0);
      heldOff.position.set(0.06, 0.05, -0.1);
      if (playerActor?.handL) {
        heldOff.scale.multiplyScalar(1 / playerActor.root.scale.x);
        heldOff.position.set(0, 0, 0);
        playerActor.handL.add(heldOff);
      } else (playerSkin?.holder("foreL") ?? playerRig.bones.foreL).add(heldOff);
      const held = heldOff;
      // MESHY-18: the wooden shields wear the modelled round shield.
      const shield18 = resolveMeshy18Held({ id: shield.def, family: ITEMS[shield.def]?.family ?? "", moveset: ITEMS[shield.def]?.moveset ?? "" });
      if (shield18) void loadModel(meshy18Url(`${shield18.key}.glb`)).then((tpl) => {
        if (serial !== heldVisualSerial || heldOff !== held) return;
        // the model is 0.8 m across with its origin at the bottom rim: a 0.56 m shield whose holder is its centre,
        // so whoever places the holder (the arm here, the first-person hand) places the shield's middle
        const face = tpl.scene.clone(true);
        face.scale.setScalar(0.7);
        face.position.y = -0.4 * 0.7;
        const model = new THREE.Group().add(face);
        model.scale.setScalar(1 / (playerActor?.root.scale.x ?? 1));
        model.rotation.set(0, Math.PI / 2, 0);
        model.position.copy(held.position);
        model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        held.parent?.remove(held);
        heldOff = model;
        // PR #48: the shield hangs off the skin holder when a realistic skin is active, else the rig bone.
        (playerActor?.handL ?? playerSkin?.holder("foreL") ?? playerRig?.bones.foreL)?.add(model);
      }, () => {});
    }
    syncStowed();
  }

  function buildPlayer() {
    if (!world) return;
    const pose = playerRig ? { p: playerRig.group.position.clone(), r: playerRig.group.rotation.y, v: playerRig.group.visible } : null;
    if (playerRig) playerRig.group.parent?.remove(playerRig.group);
    wornCode = armourCode(armourLook(equippedDefs()));
    hands?.dispose();
    hands = null;
    eyeStature = lookToHuman(look).height ?? 1.8;
    playerRig = buildRealisticHuman({ ...lookToHuman(look, armourLook(equippedDefs())), keepArmour: true });
    if (pose) {
      playerRig.group.position.copy(pose.p);
      playerRig.group.rotation.y = pose.r;
      playerRig.group.visible = pose.v;
    }
    playerPoser = new Poser(playerRig);
    zoneRoot(P.zone).add(playerRig.group);
    ++heldVisualSerial;
    ++stowedSerial;
    stowedMain?.parent?.remove(stowedMain);
    stowSocketGroup?.parent?.remove(stowSocketGroup);
    heldMain = heldOff = null;
    stowedMain = null;
    stowedId = null;
    stowSocketBone = null;
    stowSocketGroup = null;
    playerActor = null;
    // dispose the old skin first: syncGear hangs the shield off the skin's foreL anchor when
    // one exists, and disposing after would orphan it on the detached old rig (MAINT-34)
    playerSkin?.dispose();
    playerSkin = null;
    syncGear();
    // realistic skin: the Meshy humanoid worn over the procedural rig (falls back to the procedural body)
    if (realSkinOn()) {
      const rig = playerRig;
      void loadGobkit(REAL_SKIN_URL).then((t) => {
        if (rig !== playerRig) return;
        const model = cloneSkinnedModel(t.scene);
        model.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry.userData.owner = "shared";
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
        });
        playerSkin = new RealSkin(rig, model);
      }, () => {});
    }
  }

  const RACK = { x: -4.6, z: -15.2, yaw: -0.5 };
  let rack: THREE.Group | null = null;
  let rackKey = "?";
  let rackCol = false;
  /** The trophy rack by your door: four pegs, filled as the great ones fall. */
  function syncRack() {
    if (!world) return;
    const ts = trophies(codex.k);
    const key = ts.map((t) => (t.gilded ? 2 : t.won ? 1 : 0)).join("");
    if (rack && key === rackKey) return;
    rackKey = key;
    rack?.parent?.remove(rack);
    rack = tag(new THREE.Group(), "prop");
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      rack!.add(o);
      return o;
    };
    for (const x of [-1.5, 1.5]) add(new THREE.BoxGeometry(0.16, 2.0, 0.16), wood, x, 1.0);
    add(new THREE.BoxGeometry(3.3, 0.14, 0.14), wood, 0, 1.85);
    add(new THREE.BoxGeometry(3.3, 0.1, 0.1), wood, 0, 0.9);
    ts.forEach((t, i) => {
      const x = -1.05 + i * 0.7;
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6).rotateX(Math.PI / 2), wood, x, 1.72, 0.1);
      if (!t.won) return;
      const mat = t.gilded
        ? new THREE.MeshStandardMaterial({ color: 0xe0b040, roughness: 0.3, metalness: 0.9, emissive: 0x6a4a10, emissiveIntensity: 0.5 })
        : new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.55, metalness: t.id === "finlay" ? 0.6 : 0.1 });
      if (t.id === "cookie") {
        add(new THREE.BoxGeometry(0.34, 0.26, 0.26), mat, x, 1.42, 0.14);
        add(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6).rotateZ(Math.PI / 2), wood, x + 0.24, 1.44, 0.14);
      } else if (t.id === "boe") {
        add(new THREE.TorusGeometry(0.2, 0.05, 8, 18), mat, x, 1.48, 0.14);
        add(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff5a3a, emissive: 0xff3a1a, emissiveIntensity: 0.8 }), x, 1.28, 0.16);
      } else if (t.id === "finlay") {
        add(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), mat, x, 1.44, 0.14);
        add(new THREE.BoxGeometry(0.05, 0.2, 0.06), mat, x, 1.36, 0.33);
      } else {
        add(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 12, 1, true, 0, Math.PI * 1.1), new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.6, side: THREE.DoubleSide }), x, 1.42, 0.14);
        for (const a of [0.3, 1.2, 2.1, 3.0]) add(new THREE.ConeGeometry(0.035, 0.14, 5), mat, x + Math.sin(a) * 0.19, 1.54, 0.14 + Math.cos(a) * 0.19);
      }
    });
    rack.position.set(RACK.x, world.groundAt(RACK.x, RACK.z), RACK.z);
    rack.rotation.y = RACK.yaw;
    zoneRoot("over").add(rack);
  }

  let belt: THREE.Group | null = null;
  let beltKey = "";
  function charmMesh(c: Charm): THREE.Mesh {
    const g =
      c.shape === "fang" || c.shape === "horn" ? new THREE.ConeGeometry(0.022, 0.09, 6)
      : c.shape === "bone" || c.shape === "awl" ? new THREE.CylinderGeometry(0.01, 0.014, 0.1, 6)
      : c.shape === "coin" ? new THREE.CylinderGeometry(0.032, 0.032, 0.008, 12).rotateX(Math.PI / 2)
      : c.shape === "cog" ? new THREE.TorusGeometry(0.026, 0.01, 4, 8)
      : c.shape === "ring" ? new THREE.TorusGeometry(0.026, 0.006, 6, 14)
      : c.shape === "feather" ? new THREE.ConeGeometry(0.016, 0.12, 4).scale(1, 1, 0.3)
      : c.shape === "stone" ? new THREE.DodecahedronGeometry(0.028)
      : new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.8, 0.5);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.6, metalness: c.shape === "coin" || c.shape === "ring" || c.shape === "cog" ? 0.7 : 0, emissive: c.glow ? 0xf0cf7a : 0, emissiveIntensity: c.glow ? 0.55 : 0 }));
    if (c.shape === "fang" || c.shape === "horn" || c.shape === "feather") m.rotation.x = Math.PI;
    m.scale.multiplyScalar(c.size);
    return m;
  }
  /** Strings one charm per earned mark round the player's shoulders. */
  function syncBelt() {
    const hips = playerActor?.node("chest");
    if (!hips || !playerActor) return;
    const cs = charms(marksView({ c: markCodex(), deaths }));
    const key = charmKey(cs);
    if (key === beltKey && belt?.parent === hips) return;
    beltKey = key;
    belt?.parent?.remove(belt);
    belt = new THREE.Group();
    belt.name = "mark_belt";
    belt.scale.setScalar(1 / playerActor.root.scale.x);
    cs.forEach((c, i) => {
      // strung round the shoulders, outside the cloak, so they show from behind as well
      const a = (i / Math.max(cs.length, 6)) * Math.PI * 2 + Math.PI;
      const mesh = charmMesh(c);
      mesh.scale.multiplyScalar(2.3);
      mesh.position.set(Math.sin(a) * 0.39, 0.08, Math.cos(a) * 0.35);
      mesh.rotation.y = a;
      belt!.add(mesh);
    });
    if (cs.length) {
      const cord = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.008, 5, 28).rotateX(Math.PI / 2).scale(1.06, 1, 0.95), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 }));
      cord.position.y = 0.16;
      belt.add(cord);
    }
    hips.add(belt);
  }

  function hasEdge() {
    return holdsEdge(items);
  }

  function toolTier() {
    let t = 0;
    for (const s of items) {
      const d = ITEMS[s.def];
      if (d && d.moveset.includes("pick")) t = Math.max(t, d.tier);
    }
    return t;
  }

  function axeTier() {
    let t = 0;
    for (const s of items) {
      const d = ITEMS[s.def];
      if (d && d.family === "axe") t = Math.max(t, d.tier);
    }
    return t;
  }

  function nodeLeft(n: NodeDef) {
    if (n.seam) {
      const st = seamState.get(n.id);
      if (st && st.resetAt > Date.now()) return st.left;
      if (st) seamState.delete(n.id);
      return n.max;
    }
    return nodeState.get(n.id)?.left ?? n.max;
  }
  const nodeState = new Map<string, { left: number; regrow: number }>();
  const seamState = new Map<string, SeamState>();
  const strikeIds = new Map<string, string>();
  let miningBusy = false;
  let miningSwing = false;

  type MiningNodeJson = { id: string; left: number; regrow_at: string | null };
  const miningMissing = (e: Error & { code?: string }) =>
    e.code === "PGRST202" || e.code === "42883" || /(?:function .*vm_mine.*does not exist|could not find.*vm_mine)/i.test(e.message);

  function loadMining() {
    const o = online;
    if (!o || o.mining !== null || miningBusy) return;
    miningBusy = true;
    rpc<{ mining: number; nodes: MiningNodeJson[]; now: string }>("vm_mine", { p_node: null, p_strike: null })
      .then((r) => {
        if (online !== o || r.mining !== 1) return;
        o.mining = true;
        seamState.clear();
        for (const st of r.nodes) rememberSeam(st, r.now);
      })
      .catch((e: Error) => {
        if (online === o && miningMissing(e)) o.mining = false;
      })
      .finally(() => { if (online === o) miningBusy = false; });
  }

  function rememberSeam(st: MiningNodeJson, now: string) {
    const leftMs = st.regrow_at === null ? Infinity : Date.parse(st.regrow_at) - Date.parse(now);
    if (leftMs > 0) seamState.set(st.id, { left: st.left, resetAt: Date.now() + leftMs });
    else seamState.delete(st.id);
  }

  // ------------------------------------------------------------ objective
  /** A point wayTo() gave is a door, not the place itself: this is the land it leads toward, for the map to name. */
  const wayLand = new WeakMap<THREE.Vector3, ZoneId>();
  /** The first portal on the way from this zone toward another (doors form a small graph). */
  function wayTo(target: ZoneId): THREE.Vector3 | null {
    const step = firstPortalToward(P.zone, target);
    if (!step) return null;
    const w = toWorld(step.from, step.x, step.z);
    const at = new THREE.Vector3(w.x, 0, w.z);
    wayLand.set(at, target);
    return at;
  }

  /** Where a quest step points: its NPC, place, foe, boss arena or the door toward its zone. */
  function stepTarget(step: QuestStep): THREE.Vector3 | null {
    // the castle's own puzzle points at its pieces; the Green Gate is in the overworld
    if (step.k === "flag" && step.flag === "slab" && P.zone === "castle" && dun) return dun.weight.position.clone();
    if (step.k === "flag" && step.flag === "nursery" && P.zone === "castle" && dun) {
      const horse = mobs.find((m) => m.kind === "horse" && m.alive);
      return horse ? new THREE.Vector3(horse.x, 0, horse.z) : dun.anchors.nurseryDoor;
    }
    if (step.k === "flag" && step.flag === "gate" && world) return P.zone === "over" ? world.anchors.gate : wayTo("over");
    // a flag that falls with a named foe points at that foe, or at where it stands when its land is not built yet
    if (step.k === "flag") {
      const rule = WORLD_FLAGS.find((r) => r.flag === step.flag && r.needsMob);
      const sp = rule && MOB_SPAWNS.find((x) => x[0] === rule.needsMob);
      if (sp) {
        if (sp[4] !== P.zone) return wayTo(sp[4]);
        const m = mobs.find((x) => x.alive && x.zone === P.zone && x.kind === sp[1]);
        return m ? new THREE.Vector3(m.x, 0, m.z) : new THREE.Vector3(ZONES[sp[4]].ox + sp[2], 0, sp[3]);
      }
    }
    // a hunt points at the nearest of its quarry still standing in this land (none here: no marker, the words say where)
    if (step.k === "kill" && step.kind) {
      let best: Mob | null = null;
      let bd = 1e9;
      for (const m of mobs) {
        if (!m.alive || m.zone !== P.zone || m.kind !== step.kind) continue;
        const d = Math.hypot(m.x - P.x, m.z - P.z);
        if (d < bd) {
          bd = d;
          best = m;
        }
      }
      return best ? new THREE.Vector3(best.x, 0, best.z) : null;
    }
    // a hand-in still short points at the nearest place in this land to get more (a node, or a foe that drops it);
    // with none here, or once the bag has enough, it points at the one who wants it
    if (step.k === "give" && step.item) {
      const want = step.item.split("|");
      const have = want.reduce((n, x) => Math.max(n, countOf(items, x)), 0);
      if (have < (step.n ?? 1)) {
        const kinds = lootKinds(step.item);
        let best: { x: number; z: number } | null = null;
        let bd = 1e9;
        const near = (x: number, z: number) => {
          const d = Math.hypot(x - P.x, z - P.z);
          if (d < bd) {
            bd = d;
            best = { x, z };
          }
        };
        for (const nd of zones.get(P.zone)?.nodes ?? []) if (!nd.seam && want.includes(nd.item) && nodeLeft(nd) > 0) near(nd.x, nd.z);
        for (const m of mobs) if (m.alive && m.zone === P.zone && kinds.includes(m.kind)) near(m.x, m.z);
        const got = best as { x: number; z: number } | null;
        if (got) return new THREE.Vector3(got.x, 0, got.z);
      }
    }
    if (step.npc) {
      const n = npcs.find((x) => x.def.id === step.npc);
      if (n) return n.zone === P.zone ? new THREE.Vector3(n.x, 0, n.z) : wayTo(n.zone);
      // their zone is not built yet: the door toward it
      const home = NPC_HOMES.get(step.npc);
      if (home) return wayTo(home.zone ?? "over");
    }
    if (step.zone) {
      if (step.zone !== P.zone) return wayTo(step.zone);
      if (step.x !== undefined && step.z !== undefined) return new THREE.Vector3(ZONES[step.zone].ox + step.x, 0, step.z);
      return null;
    }
    if (step.boss) {
      const b = BOSSES[step.boss];
      if (b) return b.zone === P.zone ? new THREE.Vector3(ZONES[b.zone].ox + b.x, 0, b.z) : wayTo(b.zone);
    }
    if (step.kind) {
      let best: Mob | null = null;
      for (const m of mobs) if (m.alive && m.kind === step.kind && m.zone === P.zone && (!best || m.distTo(P.x, P.z) < best.distTo(P.x, P.z))) best = m;
      if (best) return new THREE.Vector3(best.x, 0, best.z);
      const sp = MOB_SPAWNS.find((x) => x[1] === step.kind);
      if (sp && sp[4] !== P.zone) return wayTo(sp[4]);
    }
    if (step.item) {
      const want = step.item.split("|");
      let best: NodeDef | null = null;
      let bd = 1e9;
      for (const n of zones.get(P.zone)?.nodes ?? [])
        if (!n.seam && want.includes(n.item) && nodeLeft(n) > 0) {
          const d = Math.hypot(n.x - P.x, n.z - P.z);
          if (d < bd) {
            bd = d;
            best = n;
          }
        }
      if (best) return new THREE.Vector3(best.x, 0, best.z);
    }
    return null;
  }

  function objective(): { text: string; sub: string; at: THREE.Vector3 | null } {
    if (!world) return { text: "", sub: "", at: null };
    const nearestNode = (match: (n: NodeDef) => boolean) => {
      let best: NodeDef | null = null;
      let bd = 1e9;
      for (const n of world!.nodes)
        if (!n.seam && match(n) && nodeLeft(n) > 0) {
          const d = Math.hypot(n.x - P.x, n.z - P.z);
          if (d < bd) {
            bd = d;
            best = n;
          }
        }
      return best ? new THREE.Vector3(best.x, 0, best.z) : null;
    };
    // the first twenty minutes: Hearthfen's own work, in order, before the castle (systems/starter.ts)
    // a quest the player chose to follow speaks before the starter path does
    const own = online ? followed(quests, questContent(), followQuest) : null;
    const beat = online && !own ? starterBeat(quests, questCtx()) : null;
    if (beat?.kind === "talk") {
      const g = giverAt(beat.npc);
      const why = beat.id === "sera" ? "By the north stakes. Wolves, and a first real fight." : "At her forge. She wants copper, and she pays in iron sense.";
      return { text: `Speak to ${g?.name ?? "them"}`, sub: why, at: g?.at ?? null };
    }
    if (beat?.kind === "craft") {
      const st = STATIONS.find((x) => x.kind === beat.station && x.zone === "over");
      const missing = beat.need.find((n) => n.have < n.n);
      const sw = st ? toWorld("over", st.x, st.z) : null;
      const at = missing ? nearestNode((n) => n.item === missing.id) : sw ? new THREE.Vector3(sw.x, 0, sw.z) : null;
      return { ...craftLines(beat, st?.name ?? "the bench"), at };
    }
    const q = online ? (beat ? beat.quest : tracked(quests, questContent(), followQuest)) : null;
    if (q) {
      const st = quests[q.id];
      const step = q.steps[st.s];
      if (step) {
        const prog = step.k === "kill" ? ` · ${Math.min(step.n ?? 1, Math.max(0, (killCounts[step.kind!] ?? 0) - st.b))}/${step.n ?? 1}` : (step.k === "have" || step.k === "give") && (step.n ?? 1) > 1 ? ` · ${Math.min(step.n ?? 1, step.item!.split("|").reduce((n, id) => Math.max(n, countOf(items, id)), 0))}/${step.n}` : "";
        // WILDLIFE-01: a felled animal counts once its carcass is dressed, so say so while one is waiting
        if (step.k === "kill") {
          let best: Mob | null = null;
          let bd = 1e9;
          for (const m of mobs) {
            if (!m.carcass || m.zone !== P.zone || m.kind !== step.kind || carcasses.state(mobKey.get(m) ?? m.key) !== "fresh") continue;
            const d = Math.hypot(m.x - P.x, m.z - P.z);
            if (d < bd) {
              bd = d;
              best = m;
            }
          }
          if (best) return { text: `Dress the ${step.kind}`, sub: `Kneel by the carcass. The kill counts once it is dressed${prog}`, at: new THREE.Vector3(best.x, 0, best.z) };
        }
        return { text: step.text, sub: step.sub + prog, at: stepTarget(step) };
      }
    }
    // between quests (the last one just ended, or the next is still on its way from the server)
    if (online) return betweenQuests();
    const a = world.anchors;
    const tanic = npcs.find((n) => n.def.id === "tanic");
    const tanicAt = tanic ? new THREE.Vector3(tanic.x, 0, tanic.z) : a.tanicDoor;
    if (!flags.talked) return { text: "Speak to Tanic", sub: "Workshop lane, west of the bell", at: tanicAt };
    if (!hasEdge()) {
      if (countOf(items, "mat_flint") < 2) return { text: "Gather flint", sub: `Creek banks, north of the palisade · ${countOf(items, "mat_flint")}/2`, at: nearestNode((n) => n.kind === "flint") };
      if (countOf(items, "mat_wood") < 1) return { text: "Gather wood", sub: "A fallen limb by the forest path", at: nearestNode((n) => n.kind === "wood") };
      return { text: "Craft a Stone Knife", sub: "Open the bag → Craft. No bench needed.", at: null };
    }
    if (!flags.ember) return { text: "Show Tanic your knife", sub: "Workshop lane", at: tanicAt };
    if (!flags.cookie) {
      if (P.zone !== "castle") return { text: "Find Cookie's Castle", sub: "North through the Giant Forest, up the hill", at: a.castleDoor };
      if (!dun) return { text: "", sub: "", at: null };
      if (!flags.slab) return { text: "Move the brass weight", sub: "Push it onto the plate, or heave it", at: dun.weight.position.clone() };
      if (!flags.nursery) {
        const horse = mobs.find((m) => m.kind === "horse" && m.alive);
        return { text: "Silence the rocking horse", sub: "The toy gallery", at: horse ? new THREE.Vector3(horse.x, 0, horse.z) : dun.anchors.nurseryDoor };
      }
      return { text: "Defeat Cookie", sub: "The nursery courtyard. Dodge the bow.", at: dun.anchors.arena };
    }
    if (P.zone === "castle" && dun) return { text: "Leave the castle", sub: "The courtyard gate is open", at: dun.anchors.exitGate };
    if (!flags.gate) return { text: "Take the Core to the Green Gate", sub: "East of Hearthfen, over the Broken Kingsbridge", at: a.gate };
    return { text: "", sub: "", at: null };
  }

  /**
   * The main road is walked and nobody has work: say so rather than go blank. A boss no quest names (Bram, Stevie) that
   * still stands in this world is the one thing left to point at; with none, the chapter is done.
   */
  function afterRoad(): { text: string; sub: string; at: THREE.Vector3 | null } {
    if (!roadDone(quests, questContent())) return { text: "", sub: "", at: null };
    const id = OPTIONAL_BOSSES.find((b) => !worldFlags[BOSSES[b].flag] && !(BOSSES[b].zone === "burger" && sharedNow()));
    if (id) {
      const b = BOSSES[id];
      const at = b.zone === P.zone ? new THREE.Vector3(ZONES[b.zone].ox + b.x, 0, b.z) : wayTo(b.zone);
      return { text: `Face ${b.name.split(",")[0]}`, sub: `${ZONES[b.zone].name} · ${b.title} Not needed for the road.`, at };
    }
    const king = isDone(quests, "q_wasteland");
    return { text: king ? "The Grave King is dust" : "The main road is walked", sub: "The road goes on in a later chapter. Until then the realm is yours to roam.", at: null };
  }

  /** Where a quest giver lives and stands now (loaded zones), or just their home zone. */
  function giverAt(id: string): { name: string; zone: ZoneId; at: THREE.Vector3 | null } | null {
    const n = npcs.find((x) => x.def.id === id);
    if (n) return { name: n.def.name, zone: n.zone, at: n.zone === P.zone ? new THREE.Vector3(n.x, 0, n.z) : wayTo(n.zone) };
    const d = NPC_HOMES.get(id);
    return d ? { name: d.name, zone: d.zone ?? "over", at: wayTo(d.zone ?? "over") } : null;
  }

  /**
   * No quest is live: point at the next work the quests offer. The road's next quest starts by
   * itself (show its first open step), a giver has work (go and speak to them), or the next
   * work needs a higher level (say which, and who gives it).
   */
  function betweenQuests(): { text: string; sub: string; at: THREE.Vector3 | null } {
    const w = nextWork(quests, questCtx(), (id) => giverAt(id)?.zone ?? null);
    if (!w) return afterRoad();
    if (w.kind === "auto") return { text: w.step.text, sub: w.step.sub, at: stepTarget(w.step) };
    const g = giverAt(w.quest.giver);
    const who = g?.name ?? "the quest giver";
    const where = g ? ZONES[g.zone].name : "";
    if (w.kind === "talk") return { text: `Speak to ${who}`, sub: `${where ? where + " · " : ""}they have work for you`, at: g?.at ?? null };
    return { text: `${who} has side work at level ${w.quest.level}`, sub: `${where ? where + " · " : ""}not needed for the main road`, at: null };
  }

  // PERF-01: the known-recipe list is rebuilt from RECIPES on every snapshot (10x/s) although it only
  // changes when the inventory, the known recipes, the level or the nearby station changes. Cache it on
  // those inputs; the homestead half stays live because its lock follows the player's position.
  let craftsKnownKey = "";
  let craftsKnownCache: Hud["crafts"] = [];
  function healingCraftLimit(out: string, made: number, inputs: CraftInput[]): number | undefined {
    if (!isHeal(out)) return;
    const spent = inputs.reduce((n, i) => n + (isHeal(i.id) ? i.n : 0), 0);
    const used = healCount(items);
    if (Math.max(0, used - spent) + made > HEAL_CAP) return 0;
    return made > spent ? Math.floor((HEAL_CAP - used) / (made - spent)) : undefined;
  }

  function craftsKnown(): Hud["crafts"] {
    const key = items.map((s) => `${s.def}:${s.count}:${s.equipped ? 1 : 0}:${s.mod ?? ""}`).join("|") + "#" + level + "#" + (stationNear ?? "") + "#" + !!online + "#" + craftBook().join(",");
    if (key === craftsKnownKey) return craftsKnownCache;
    craftsKnownKey = key;
    const book = new Set(craftBook());
    craftsKnownCache = RECIPES.filter((r) => book.has(r.id)).map((r) => {
      const inputs = r.inputs.map((i) => ({ ...i, have: countOf(items, i.id) }));
      const limit = healingCraftLimit(r.out, online ? r.n ?? 1 : 1, inputs);
      const can = r.station === "hand" || r.station === stationNear;
      const required = recipeLevel(r);
      const locked = required > level;
      return { id: r.id, name: r.name, out: r.out, ok: !locked && limit !== 0 && inputs.every((i) => i.have >= i.n) && can, inputs, limit, station: r.station, can, level: required, locked };
    });
    return craftsKnownCache;
  }

  // ------------------------------------------------------------ hud
  function snapshot(): Hud {
    learnRecipes();
    // The hotbar is a view over the inventory. With no saved assignment the
    // deterministic derivation fills it; with one, the saved choices stand —
    // dropped items vacate their slot (and refill deterministically) and a
    // slot the player cleared stays clear (see reconcileHotbar).
    hotbar = hotbarSaved === null ? deriveHotbar(items) : reconcileHotbar(hotbarSaved, items);
    if (hotbar.length && !hotbar[hotbarSelected]) {
      const first = hotbar.findIndex(Boolean);
      if (first >= 0) hotbarSelected = first;
    }
    const w = mainWeapon();
    const obj = objective();
    let bearing: number | null = null;
    let dist = 0;
    if (obj.at && zoneAt(obj.at.x) === P.zone) {
      const ang = Math.atan2(obj.at.x - P.x, obj.at.z - P.z);
      bearing = Math.atan2(Math.sin(ang - camYaw), Math.cos(ang - camYaw));
      dist = Math.hypot(obj.at.x - P.x, obj.at.z - P.z);
    }
    const zb = zoneBoss();
    const bossOn = zb && zb.fighting;
    return {
      mode, ending, loading, loadingZone, name,
      hp: Math.ceil(P.hp), maxHp: P.maxHp, stam: P.stam, maxStam: P.maxStam, mana: P.mana, maxMana: P.maxMana,
      hunger: Math.round(hunger), hungerState: hungerState(hunger),
      meal: meal?.hud() ?? null,
      prologue: !!cold,
      ember: flags.ember, homeChest: flags.chest, emberReady: P.mana >= 8 && P.emberCd <= 0, locked: !!lockOn,
      weapon: w.name, weaponId: w.id, shield: P.shield,
      prompt, hold: digPrompt, note: digNote, dig: P.zone === "over" && mode === "play" && !building ? digging?.hud(P, mainWeapon().moveset.includes("pick")) ?? null : null, objective: obj.text, objectiveSub: obj.sub, bearing, dist, camYaw,
      place: placeName, placeSub, placeAt, placeBoss, toast, toastId, talk,
      boss: bossOn ? { id: zb.def.id, name: zb.def.name, hp: zb.hp, max: zb.max, phase: zb.phaseN, phaseName: zb.phaseNames[zb.phaseN] ?? "" } : null,
      bossLine, rewardText: reward ? REWARD_TEXT[rewardBoss] ?? null : null,
      items: items.filter((s) => ITEMS[s.def] && ITEMS[s.def].kind !== "coin").map((s) => {
        const d = item(s.def);
        return {
          uid: s.uid, id: s.def, name: moddedName(d.name, s.mod), count: s.count, equipped: s.equipped, kind: d.kind, slot: d.slot, desc: DESCRIPTIONS[s.def] ?? "",
          dmg: d.damage, def: d.defence, rarity: d.rarity, tier: d.tier, passive: d.passive ?? "", set: d.set ?? "",
          mod: s.mod ?? "", modText: s.mod && MODIFIERS[s.mod] ? MODIFIERS[s.mod].text : "",
          food: foodOf(s.def)?.nourish ?? 0, raw: isRawFood(s.def),
          // at the enchanter's lectern: the modifiers this piece can take, and their price
          enchants: stationNear === "enchanter" && !d.soulbound && d.stack === 1 && d.moveset.indexOf("pick") < 0 && (d.kind === "weapon" || d.kind === "armour")
            ? Object.values(MODIFIERS).filter((m) => m.on === d.kind && m.id !== s.mod).map((m) => ({
                id: m.id, name: m.name, text: m.text, cost: m.cost.map(([id, n]) => n + " " + item(id).name).join(", "),
                ok: m.cost.every(([id, n]) => countOf(items, id) >= n),
              }))
            : [],
        };
      }),
      level, xp, xpLo, xpHi, crowns: countOf(items, "coin_crown"), load: soloSession() ? packLoad(items) : null, homeTravel: homeTravelEnabled, waystoneNote, defence: gearDefence(), banner,
      journal: online && (mode === "journal" || mode === "pause") ? journal(quests, questCtx(), followQuest) : [],
      shop: mode === "shop" && shopId ? shopView(shopId) : null,
      map: mode === "map" ? mapView() : null,
      craftsHidden: RECIPES.length + homesteadCraftList().length - craftBook().length,
      crafts: [...craftsKnown(), ...homesteadCraftList().filter((r) => craftBook().includes(r.id)).map((r) => {
        const lock = baseCraftLock(r, homestead, { x: P.x, z: P.z, zone: P.zone, level }, !!online?.realm.solo);
        const counts = r.inputs.map(({ id, n }) => ({ id, n, have: countOf(items, id) + (lock ? 0 : storedCount(homestead, id)) }));
        const limit = healingCraftLimit(r.out, r.n ?? 1, counts);
        return {
          id: r.id, name: r.name, out: r.out, station: r.station, can: !lock, stationNeed: baseStationNeed(r), stationLock: lock ?? undefined,
          level: recipeLevel(r), locked: !!online?.realm.solo && recipeLevel(r) > level,
          ok: !lock && limit !== 0 && counts.every(({ have, n }) => have >= n),
          inputs: counts, limit,
        };
      })],
      stationUpgrades: mode === "bag" && homeReady && P.zone === "over" ? piecesNear(homestead, null, P, BASE_STATION_REACH).flatMap((piece) => {
        const station = baseStationForPiece(piece.kind);
        if (!station || pieceTier(piece) >= 2) return [];
        return [{
          key: pieceKey(piece), name: station.name, tier: pieceTier(piece),
          inputs: station.upgrade.map(([id, n]) => ({ id, n, have: countOf(items, id) })),
          ok: !homeBusy && station.upgrade.every(([id, n]) => countOf(items, id) >= n),
        }];
      }) : [],
      station: stationNear,
      hour, night: hour >= 20.5 || hour < 5.5,
      reward, fade, stats: { time: playTime, deaths, kills }, hurtAt, view, quality: preset, gfx, muted: audio.muted, musicMuted: audio.musicMuted, nowPlaying: nowPlaying(), perfHud: perfHud.on, motionBlur: motionBlurOn, vol: audio.volume,
      combat: combatT > 0, charge: P.holding ? Math.min(1, P.holdT / 0.35) : 0,
      inDungeon: ZONES[P.zone].indoor, zone: P.zone, fps: Math.round(fps), talentFree: talentFree(level, talents), focusFree: focusFree(),
      online: online ? onlineHud() : null,
      radar: mode === "play" ? radar() : null,
      codex: mode === "journal" ? codexView() : null,
      tip, pad: inputMethod() === "pad",
      death: mode === "dead" ? (() => {
        const wt = resolveWakeTarget({
          diedZone: P.zone,
          flagsEntered: flags.entered,
          flagsCookie: flags.cookie,
          flagsShrine: flags.shrine,
          respawnShrine,
          lastShrine,
          hasZone: (z) => zones.has(z),
          zoneUnloadSolo: zoneUnloadEnabled && soloSession(),
        });
        // a built bed at the homestead comes before every other waking place (see wake())
        const atHome = homeReady && !!homesteadBed(homestead);
        return {
          killer: lastKiller,
          fellIn: ZONES[P.zone].name,
          wakePlace: atHome ? "Your homestead" : wt.place,
          wakeRegion: atHome ? ZONES.over.name : wt.region,
          wakeKind: atHome ? "bed" : wt.kind,
          falls: Math.max(deaths, codex.falls),
          buried: buriedProgress({ c: codex, deaths }),
          waking,
        };
      })() : null,
      earth: earthHud(),
      home: P.zone === "over" && mode === "play" ? {
        enabled: homeReady, building, first: view.first, kind: buildKind, removing, status: buildIssue, valid: !!buildPiece && !buildIssue,
        busy: homeBusy, count: homestead.pieces.length, limit: BUILD_LIMIT,
        cost: building ? price(removing && buildPiece ? buildPiece.kind : buildKind, removing).map(({ id, n }) => ({ name: item(id).name, n, have: countOf(items, id) })) : [],
        known: knownPieces(),
        settlement: settlementLedger(homestead),
        chest: chestKey ? {
          name: (() => { const p = homestead.pieces.find((q) => pieceKey(q) === chestKey); return p && p.kind !== "chest" ? BUILD[p.kind].name : "Storage chest"; })(),
          slots: (() => { const p = homestead.pieces.find((q) => pieceKey(q) === chestKey); return p ? storageOf(p.kind) : 16; })(),
          stock: (homestead.chests[chestKey] ?? []).map(({ id, n }) => ({ id, name: item(id).name, n })),
          bag: [...new Set(items.filter((s) => !s.equipped && !s.mod && !item(s.def).soulbound && item(s.def).kind !== "key").map((s) => s.def))].map((id) => ({ id, name: item(id).name })),
        } : null,
      } : null,
      hotbar: {
        selected: hotbarSelected,
        slots: hotbar.map((id, i) => {
          if (!id) return { uid: null, id: "", name: "", count: 0, equipped: false, kind: "", selected: i === hotbarSelected };
          const d = item(id);
          return { uid: resolveHotbarSlot(items, id), id, name: d.name, count: countOf(items, id), equipped: items.some((s) => s.def === id && s.equipped), kind: d.kind, selected: i === hotbarSelected };
        }),
      },
      steed: { has: level >= STEED_LEVEL && soloSession(), riding, calling: steedCallT > 0 },
    };
  }
  const combatLog: { dmg: number; dealt: number; crit: boolean; open: boolean }[] = [];
  function push() {
    if (!subs.size) return;
    const s = snapshot();
    if (stowedWeaponId(hotbar, mainWeapon().id) !== stowedId) syncStowed();
    for (const f of subs) f(s);
  }

  // ------------------------------------------------------------ world build (async so the loader can paint)
  const tick = () => new Promise<void>((res) => requestAnimationFrame(() => res()));
  const blockMats = ["A", "B", "C"].map((L, i) => own(surface({ roughness: 0.62, map: blockTex(L, ["#8e2f2f", "#b5893a", "#cdbba6"][i]) }), "shared"));

  function loadWorldProp(url: string, parent: THREE.Object3D, position: THREE.Vector3, scale = 1, yaw = 0) {
    void loadModel(url).then((tpl) => {
      const model = tpl.scene.clone(true);
      model.position.copy(position);
      model.rotation.y = yaw;
      model.scale.setScalar(scale);
      model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      parent.add(model);
    }, () => {});
  }

  async function init() {
    loading = 0.05;
    push();
    await tick();
    const M = makeMaterials();
    mats = M;
    for (const material of Object.values(M)) own(material, "shared");
    dressScans(renderer, quality, gfx.surfaces);
    loading = 0.15;
    push();
    await tick();
    world = buildOverworld(M, {
      gate: () => flags.gate || (gateOpening && gateT > 0.8),
      starterExcavation: W02,
      diggable: !W02,
      dugNear: (x, z) => !!digging?.field.near(x, z, 24),
    });
    world.yard.knocked = (at, vol) => audio.thud({ ...nodeAt(at), vol: 0.15 + vol * 0.45 });
    env.col = world.col;
    // mining and the tables of protected places are chunks of their own: fetched with the world, not with the title screen
    const [mining, volumes] = await Promise.all([import("./play/digging"), import("./world/protectedVolumes"), import("./systems/site-issue").then((m) => (siteIssue = m.siteIssue))]);
    if (disposed) return;
    protectedCut = volumes.makeProtectedVolumeCheck("over", 0, (x, z) => groundAt(x, z));
    if (!W02) void loadModel("/models/over_rock_spoil_a.glb").then((t) => { if (!disposed) terrainPickups.setHeap(mining.plainGeometry(t.scene, false)); }, () => {});
    let birches: ReturnType<typeof buildBirchGroves> = [];
    if (world.terrain.dig) digging = new mining.Digging({
      root: world.root, ground: world.terrain.dig, heightAt: world.terrain.heightAt, lawnMaterial: world.terrain.mesh.material as THREE.Material, get low() { return quality === "low"; }, // it may step down in play
      groundAt, dust, sparks,
      gate: () => !!flags.gate,
      nodes: world.nodes,
      trees: () => birches,
      standing: (x, z) => !!world?.col.hit(x, z, 0.45) || piecesNear(homestead, null, { x, z }, 1.5).length > 0,
      turf: (at) => at ? field.changed(at[0], at[2], at[0] + 1, at[2] + 1) : field.changed(),
      clear: (x, z) => {
        const at = world!.col.resolve(x, z, 0.42);
        return blockedAt(at.x, at.z) ? null : at;
      },
      count: (id) => countOf(items, id),
      tool: () => equipped(items, "main")?.uid,
      night: () => night,
      others: () => mobs.filter((m) => m.zone === P.zone && m.state !== "dead"),
      tall: () => eyeStature + 0.12,
      audio,
      floater: (text, x, y, z, color) => floater(text, x, y, z, "loot").style.setProperty("--lump", `#${color.toString(16).padStart(6, "0")}`),
      say, tip: showTip,
      struck: (x, z) => secondBell?.struck(x, z),
      result: (got) => { setItems(got.items); if (got.dropped) terrainPickups.refresh(); },
      failed: netError,
      shake: (v) => { shakeBy(v); rumble(v * 2, v * 5, 45); }, // the harder the ground, the more of it comes back through the handle
      lens: (eyes) => { if (!view.first) camPitch = pitchLimit(eyes ? shoulderLook(camPitch) : shoulderTilt(camPitch), eyes); },
    });
    tagRest(world.root, "prop");
    scene.add(own(world.root, "over"));
    const camp = world.anchors.gladeCamp;
    meal = createCampMeal(world.root, camp, groundAt(camp.x, camp.z), meshy19Url("over_prop_roast_a.glb"), meshy19Url("shared_mob_wolf_a.glb"), (x, z) => groundAt(x, z));
    // MESHY-19 world props reuse existing node positions and anchors; they have no interaction of their own.
    const woods = world.nodes.filter((n) => n.kind === "wood").slice(0, 3);
    for (const n of woods) loadWorldProp(meshy19Url("over_tree_birch_a.glb"), world.root, new THREE.Vector3(n.x, n.y, n.z), 1, n.x * 0.37);
    const stone = world.nodes.find((n) => n.item === "mat_stone");
    if (stone) loadWorldProp(meshy19Url("over_rock_boulder_weathered.glb"), world.root, new THREE.Vector3(stone.x, stone.y, stone.z), 1, stone.x);
    // TOOLKIT-01 world props reuse existing node positions and anchors; they have no interaction of their own.
    // Namaqualand boulders at the 2nd/3rd mat_stone nodes, deadwood trunk at the 4th wood node.
    const stones = world.nodes.filter((n) => n.item === "mat_stone");
    if (stones[1]) loadWorldProp(toolkitUrl("over_rock_boulder_namaqualand.glb"), world.root, new THREE.Vector3(stones[1].x, stones[1].y, stones[1].z), 1, stones[1].x);
    if (stones[2]) loadWorldProp(toolkitUrl("over_rock_boulder_namaqualand3.glb"), world.root, new THREE.Vector3(stones[2].x, stones[2].y, stones[2].z), 1, stones[2].x);
    const wood3 = world.nodes.filter((n) => n.kind === "wood")[3];
    if (wood3) loadWorldProp(toolkitUrl("over_tree_deadwood_a.glb"), world.root, new THREE.Vector3(wood3.x, wood3.y, wood3.z), 1, wood3.x * 0.37);
    // Hammer and crossbow have no item ids in items.ts, so they ship as homestead props (fallback).
    loadWorldProp(meshy19Url("shared_tool_hammer_builder.glb"), world.root, new THREE.Vector3(11.2, world.groundAt(11.2, 7.2), 7.2), 1, 0.5);
    loadWorldProp(meshy19Url("shared_weapon_crossbow_a.glb"), world.root, new THREE.Vector3(7.8, world.groundAt(7.8, 15.2), 15.2), 1, -0.4);
    loadWorldProp(meshy19Url("shared_prop_drum_a.glb"), world.root, new THREE.Vector3(16, world.groundAt(16, -43), -43), 1, 0.3);
    loadWorldProp(meshy19Url("shared_npc_guardian_mossmound.glb"), world.root, new THREE.Vector3(10, world.groundAt(10, -34), -34), 1, 0);
    // MESHY-18 world props reuse existing node positions and anchors; they have no interaction of their own.
    // Wood nodes 0-2 carry the MESHY-19 birch and node 3 the TOOLKIT-01 deadwood; stone node 0 has the weathered
    // boulder and nodes 1-2 the Namaqualand boulders. The pine takes wood nodes 4-6 (the overworld has 8), and with
    // every stone node dressed the rock cluster stands 3 m beside stone node 0 — two props never share a spot.
    const pineWoods = world.nodes.filter((n) => n.kind === "wood").slice(4, 7);
    for (const n of pineWoods) loadWorldProp(meshy18Url("over_tree_pine_solitary.glb"), world.root, new THREE.Vector3(n.x, n.y, n.z), 1, n.x * 0.37);
    if (stone) {
      const rx = stone.x + 3, rz = stone.z + 1;
      loadWorldProp(meshy18Url("over_rock_cluster_a.glb"), world.root, new THREE.Vector3(rx, world.groundAt(rx, rz), rz), 1.5, stone.x);
    }
    const amethyst = world.nodes.find((n) => n.item === "gem_amethyst");
    loadWorldProp(meshy18Url("over_crystal_amethyst_a.glb"), world.root, amethyst ? new THREE.Vector3(amethyst.x, amethyst.y, amethyst.z) : new THREE.Vector3(4.5, world.groundAt(4.5, -3), -3), 0.8, 0.7);
    loadWorldProp(meshy18Url("shared_prop_lantern_rustic.glb"), world.root, new THREE.Vector3(-7.4, world.groundAt(-7.4, -12.2), -12.2), 0.9, 0.2);
    loadWorldProp(meshy18Url("shared_prop_chest_woodland.glb"), world.root, new THREE.Vector3(world.anchors.chest.x, world.groundAt(world.anchors.chest.x, world.anchors.chest.z), world.anchors.chest.z), 1.1, Math.PI / 2);
    addFireAnchors("over", world.root, world.fires);
    homeView = createHomesteadView(world.col, (x, z) => excavatedFloor(x, z, Infinity));
    homeView.refresh(homestead, homeReady);
    world.root.add(homeView.root);
    heldModels.hammer = quality !== "low";
    buildMeshy20(world.root, world.groundAt, world.col, quality);
    birches = buildBirchGroves(
      world.root,
      world.groundAt,
      world.col,
      (x, z) =>
        world!.terrain.pathAt(x, z) <= 0.02 &&
        world!.terrain.waterAt(x, z) <= 0.1 &&
        !pointInPlot(x, z, 2) &&
        ![[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => world!.col.hit(x + dx, z + dz, 1.0)) &&
        !world!.nodes.some((n) => Math.hypot(n.x - x, n.z - z) < 3),
      quality,
    );
    buildMeshyNpc02(world.root, world.groundAt, world.col, quality, "over");
    buildMeshyEnv01(world.root, world.groundAt, world.col, quality);
    // NIGHT-01: where the night's creatures come from, readable by day
    buildHaunts("over", M, world.col, world.groundAt, world.root);
    world.root.add((await import("./world/caveMouths")).buildCaveMouths("over", world.groundAt, mats, world.col, world.glows));
    const { terrain, covers } = world;
    field.know("over", { path: terrain.pathAt, water: terrain.waterAt, bare: (x, z) => covers(x, z) || !!digging?.bare(x, z), dug: (i, j) => !!terrain.excavation?.field.topRemoved(i, j), pieces: () => homestead.pieces, keepLow: world.nodes });
    zones.set("over", { root: world.root, groundAt: world.groundAt, blocked: world.inRiver, fires: world.fires, lamps: world.lamps, glows: [], nodes: world.nodes, anchors: world.anchors, interacts: signReads(say, () => !!flags.gate) });
    joinNodes(world.root, world.nodes);
    addFarSmall(world.root);
    await spawnZoneBosses("over", world.root);
    loading = 0.6;
    push();
    await tick();
    const glows = buildGlows(world.glows, pxScale, glowI);
    scene.add(glows.points);
    glowTime = glows.time;
    loading = 0.75;
    push();
    await tick();
    npcQuality.detail = quality === "low" ? 0 : 1;
    for (const d of NPCS) npcs.push(new Npc(d, world.root));
    for (const d of VOSS_NPCS) npcs.push(new Npc(d, world.root));
    addCrowd("over", NPCS, world.root);
    secondBell = buildSecondBell(world, M.flat);
    spawnMobs();
    buildPlayer();
    loading = 0.9;
    push();
    await tick();
    watchMaterialUniforms(scene);
    // warm the GPU: compile everything once from the title view
    renderer.compile(scene, camera);
    loading = 1;
    mode = "title";
    void setGroundSurfaces(gfx.surfaces, { renderer, scene, camera });
    titleCam();
    push();
    // P0-13: once the title screen is interactive, ask the service worker to cache all built chunks
    // in the background so one visit suffices for offline play.
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      setTimeout(() => {
        navigator.serviceWorker.ready
          .then((reg) => reg.active?.postMessage({ type: "PRECACHE" }))
          .catch(() => {});
      }, 1500);
    }
  }
  let glowTime: { value: number } = { value: 0 };
  const zoneGlowTimes = new Map<ZoneId, { value: number }>();
  const lastZonePresent = new Map<ZoneId, number>();
  const disposeQueue: DisposeResource[] = [];
  const disposeQueued = new Set<DisposeResource>();
  const compiledUniforms = new WeakMap<THREE.Material, Record<string, unknown>>();
  const watchedMaterials = new WeakSet<THREE.Material>();

  /** What a zone builder may touch. */
  function zoneEnv(z?: ZoneId): ZoneEnv {
    return {
      M: mats!, col: z === undefined ? world!.col : world!.col.scoped(z), audio,
      flag: (f) => !!worldFlags[f] || !!(flags as Record<string, boolean>)[f],
      setFlag: (f) => {
        if (worldFlags[f]) return;
        worldFlags[f] = true;
        worldFlag(f).catch(() => (worldFlags[f] = false));
      },
      say,
      found,
      players: () => env.players(),
      hurt: (d, sx, sz) => void hurtPlayer(d, sx, sz, { knock: 1.2 }),
      shake: (a) => (shake = Math.max(shake, a)),
    };
  }

  /** P0-13: preload adjacent zone/boss JS chunks before the player reaches a portal (without building 3D geometry yet). */
  const preloadedZones = new Set<ZoneId>();
  function preloadZone(z: ZoneId) {
    if (zones.has(z) || preloadedZones.has(z)) return;
    preloadedZones.add(z);
    if (z === "castle") {
      void import("./world/dungeon").catch(() => preloadedZones.delete(z));
      void import("./play/boss").catch(() => preloadedZones.delete(z));
      return;
    }
    const load = ZONE_BUILDERS[z];
    if (load) void load().catch(() => preloadedZones.delete(z));
    for (const d of Object.values(BOSSES)) {
      if (d.zone === z && BOSS_FACTORIES[d.id]) void BOSS_FACTORIES[d.id]().catch(() => {});
    }
  }
  function preloadAdjacent(z: ZoneId) {
    for (const p of PORTALS) if (p.from === z) preloadZone(p.to);
  }

  async function spawnZoneBosses(z: ZoneId, root: THREE.Object3D) {
    for (const d of Object.values(BOSSES)) {
      const make = d.zone === z && !bosses.has(d.id) ? BOSS_FACTORIES[d.id] : undefined;
      if (!make) continue;
      if (z !== "over") zoneLoadStage.set(z, "boss " + d.id);
      const boss = (await make())(env, root);
      if (worldFlags[d.flag]) boss.setDead();
      else boss.reset();
      boss.setPuppet(!!online && !(P.zone === z && online.room.isRunner));
      const st = online?.boss[d.id];
      if (st && st.max > 0 && !st.dead) boss.setMax(st.max);
      bosses.set(d.id, boss);
    }
  }

  /** Builds a zone the first time anyone here needs it (its code is a separate download). */
  function ensureZone(z: ZoneId): Promise<boolean> {
    if (zones.has(z)) return Promise.resolve(true);
    if (z === "castle") {
      if (!world || !mats) return Promise.resolve(false);
      let p = zoneLoads.get("castle");
      if (!p) {
        p = (async () => {
          zoneLoadStage.set("castle", "chunk");
          const [{ buildDungeon }, { Cookie }] = await Promise.all([import("./world/dungeon"), import("./play/boss")]);
          zoneLoadStage.set("castle", "build");
          const d = buildDungeon(mats!, world!.col, { slab: () => flags.slab, nursery: () => flags.nursery, exit: () => flags.cookie });
          dun = d;
          d.root.visible = P.zone === "castle";
          tagRest(d.root, "prop");
          scene.add(own(d.root, "castle"));
          addFireAnchors("castle", d.root, d.fires);
          if (d.glows.length) {
            const gl = buildGlows(d.glows, pxScale, glowI);
            d.root.add(gl.points);
            zoneGlowTimes.set("castle", gl.time);
          }
          zones.set("castle", { root: d.root, groundAt: () => 0, fires: d.fires, lamps: [], glows: [], nodes: [], anchors: d.anchors });
          lastZonePresent.set("castle", simNow());
          cookie = new Cookie(env, d.root, blockMats, d.musicLid);
          if (worldFlags.cookie) cookie.setDead();
          else cookie.reset();
          cookie.setPuppet(!!online && !(P.zone === "castle" && online.room.isRunner));
          const st = online?.boss["cookie"];
          if (st && st.max > 0 && !st.dead) cookie.setMax(st.max);
          bosses.set("cookie", cookie);
          spawnZoneMobs("castle");
          watchMaterialUniforms(d.root);
          buildInteracts();
          return true;
        })().catch((e) => {
          console.warn("veyrmarch: zone castle failed to build", e);
          zoneLoads.delete("castle");
          return false;
        });
        zoneLoads.set("castle", p);
        void p.then(() => {
          if (zoneLoads.get("castle") === p) zoneLoads.delete("castle");
          zoneLoadStage.delete("castle");
        });
      }
      return p;
    }
    const load = ZONE_BUILDERS[z];
    if (!load || !world || !mats) return Promise.resolve(false);
    let p = zoneLoads.get(z);
    if (!p) {
      p = (async () => {
        zoneLoadStage.set(z, "chunk");
        const [builder, { buildCaveMouths }] = await Promise.all([load(), import("./world/caveMouths")]);
        npcQuality.detail = quality === "low" ? 0 : 1; // zone builders read it too (mire_battlement.ts)
        zoneLoadStage.set(z, "build");
        const b = await builder(zoneEnv(z));
        field.know(z, { keepLow: b.nodes });
        zoneLoadStage.set(z, "dress");
        b.root.visible = P.zone === z;
        tagRest(b.root, "prop");
        scene.add(own(b.root, z));
        addFarSmall(b.root);
        addFireAnchors(z, b.root, b.fires);
        if (!isCave(z)) b.root.add(buildCaveMouths(z, b.groundAt, mats, zoneEnv(z).col, b.glows));
        if (b.glows.length) {
          const gl = buildGlows(b.glows, pxScale, glowI);
          b.root.add(gl.points);
          zoneGlowTimes.set(z, gl.time);
        }
        // NIGHT-01: where the night's creatures come from, readable by day
        buildHaunts(z, mats!, world!.col.scoped(z), b.groundAt, b.root);
        zones.set(z, b);
        lastZonePresent.set(z, simNow());
        npcQuality.detail = quality === "low" ? 0 : 1;
        for (const d of b.npcs ?? []) npcs.push(new Npc({ ...d, zone: z }, b.root));
        if (z === "kingdom") addCrowd(z, b.npcs ?? [], b.root);
        if (z === "kingdom" || z === "mire") buildMeshyNpc02(b.root, b.groundAt, zoneEnv(z).col, quality, z);
        await spawnZoneBosses(z, b.root);
        zoneLoadStage.set(z, "mobs");
        spawnZoneMobs(z);
        watchMaterialUniforms(b.root);
        buildInteracts();
        return true;
      })().catch((e) => {
        console.warn("veyrmarch: zone " + z + " failed to build", e);
        zoneLoads.delete(z);
        return false;
      });
      zoneLoads.set(z, p);
      void p.then(() => {
        if (zoneLoads.get(z) === p) zoneLoads.delete(z);
        zoneLoadStage.delete(z);
      });
    }
    return p;
  }

  function loadTravelZone(z: ZoneId): Promise<boolean> {
    const load = ensureZone(z);
    if (zoneLoads.get(z) !== load || loadingZone === z) return load;
    loadingZone = z;
    push();
    void load.then(() => {
      if (loadingZone !== z) return;
      loadingZone = null;
      push();
    });
    return load;
  }

  const mobKey = new Map<Mob, string>();
  const mobByKey = new Map<string, Mob>();

  function spawnMobs() {
    for (const m of mobs) m.dispose(deferDispose);
    mobs.length = 0;
    carcasses = new Carcasses();
    lying.clear();
    mobKey.clear();
    mobByKey.clear();
    for (const z of zones.keys()) spawnZoneMobs(z);
  }

  /** Wild animals: how many each land holds (WILDLIFE-01 population caps; every other foe is admitted). */
  const admitted = admit(MOB_SPAWNS);

  /** Places one zone's foes (spawn positions are local to their zone; see data/world.ts). */
  function spawnZoneMobs(only: ZoneId) {
    for (const [key, k, x0, z0, zone] of MOB_SPAWNS) {
      // foes of zones not built yet, or of kinds this build cannot draw, wait for their zone
      if (zone !== only || mobByKey.has(key) || !zones.has(zone) || !(k in MOBS) || !admitted.has(key)) continue;
      const kind = k as MobKind;
      const w = toWorld(zone, x0, z0);
      const m = new Mob(kind, w.x, w.z, zone, env, !ZONES[zone].indoor && kind !== "soldier" && k !== "kennelmaster");
      m.key = key;
      mobs.push(m);
      mobKey.set(m, key);
      mobByKey.set(key, m);
      unloadedMobKeys.delete(key);
      const left = deadLeft.get(key);
      if (deadMobs.has(key) || left !== undefined || (online && flags.cookie && kind === "soldier" && zone === "over")) {
        m.alive = false;
        m.state = "dead";
        m.deadT = 10;
        m.respawnT = left ?? Infinity;
        m.rig.group.visible = false;
      }
      if (zoneUnloadEnabled && soloSession() && left !== undefined && left !== Infinity) {
        deadLeft.delete(key);
        reloadedTimers.add(key);
      }
      if (online && !online.room.isRunner) m.puppet = true;
    }
  }

  // ------------------------------------------------------------ NIGHT-01: the night director's foes
  // The runner (or a solo player) asks the director once a second which night slots stand; other players see
  // them as puppets made from the runner's snapshots. Brood and split spawns ("sum-" keys) are made the same way.
  const nightMobs = new Map<string, Mob>();
  const nightDied = new Map<string, number>();
  const nightSeen = new Map<string, number>();
  const NIGHT_BY_KEY = new Map(NIGHT_SLOTS.map((s) => [s.key, s]));
  let nightT = 0;
  let dusks = 0;
  let wasNight = isNightHour(hour);
  let summons = 0;

  function addFoe(key: string, kind: MobKind, x: number, z: number, zone: ZoneId, puppet: boolean) {
    const m = new Mob(kind, x, z, zone, env, true);
    m.key = key;
    // the director brings a night foe back, not the foe's own timer
    m.respawns = false;
    m.puppet = puppet;
    own(tag(m.rig.group, "actor"), zone);
    mobs.push(m);
    mobKey.set(m, key);
    mobByKey.set(key, m);
    nightMobs.set(key, m);
    return m;
  }
  function wakeNight(s: NightSlot, puppet: boolean) {
    if (!zones.has(s.zone) || mobByKey.has(s.key)) return;
    const w = toWorld(s.zone, s.x, s.z);
    addFoe(s.key, s.kind, w.x, w.z, s.zone, puppet);
  }
  function restNight(key: string) {
    const m = nightMobs.get(key);
    nightMobs.delete(key);
    nightSeen.delete(key);
    if (!m) return;
    if (mobByKey.get(key) === m) mobByKey.delete(key);
    mobKey.delete(m);
    const i = mobs.indexOf(m);
    if (i >= 0) mobs.splice(i, 1);
    m.dispose(deferDispose);
  }
  summoner.spawn = (kind, x, z, zone, by) => {
    if (by.puppet || !zones.has(zone) || env.blocked(x, z)) return null;
    const m = addFoe(`sum-${by.key}-${summons++}`, kind, x, z, zone, false);
    m.state = "chase";
    m.aggro = true;
    return m;
  };
  /** A puppet for a night foe or a summoned one this client has not made yet (other players' runners send them). */
  function nightPuppet(sn: MobSnap): Mob | undefined {
    const key = sn[0];
    const s = NIGHT_BY_KEY.get(key);
    if (s) wakeNight(s, true);
    else if (key.startsWith("sum-")) {
      const kind = MOB_KINDS[sn[8]];
      if (kind) addFoe(key, kind, sn[1], sn[2], P.zone, true);
    }
    const m = mobByKey.get(key);
    if (m) nightSeen.set(key, performance.now());
    return m;
  }
  /** Night foes stand only where a kill counts: always in single player, in a shared realm once it has their spawns. */
  const nightHere = () => REALM_KNOWS_NIGHT || !sharedNow();
  function tendNight(dt: number) {
    const night = isNightHour(hour);
    if (night && !wasNight) dusks++;
    wasNight = night;
    nightT -= dt;
    if (nightT > 0) return;
    nightT = 1;
    if (!nightHere()) {
      for (const key of [...nightMobs.keys()]) restNight(key);
      return;
    }
    const now = performance.now() / 1000;
    // the fallen leave after their death has played out; a slot remembers when, and rests before it wakes again
    for (const [key, m] of [...nightMobs]) {
      if (!mobs.includes(m)) {
        nightMobs.delete(key);
        continue;
      }
      if (!m.alive && m.deadT > 8) {
        if (NIGHT_BY_KEY.has(key)) nightDied.set(key, now);
        restNight(key);
      }
    }
    const runs = !online || online.room.isRunner;
    if (!runs) {
      // a puppet the runner has stopped sending has been put to rest there
      for (const [key, t] of nightSeen) if (performance.now() - t > 4000) restNight(key);
      return;
    }
    if (mode !== "play" && mode !== "dead") return;
    const active = new Map<string, boolean>();
    // fighting means near the player and on them: a foe the player has left behind (fled, travelled) is not
    for (const [key, m] of nightMobs) {
      if (!NIGHT_BY_KEY.has(key) || !m.alive) continue;
      const engaged = m.state !== "idle" && m.state !== "return";
      active.set(key, engaged && m.zone === P.zone && Math.hypot(m.x - P.x, m.z - P.z) < NIGHT_LOST_AT);
    }
    const night_ = Math.floor(Date.now() / 864e5) * 64 + dusks;
    const p = nightPlan(NIGHT_SLOTS, {
      hour, zone: P.zone, x: P.x - ZONES[P.zone].ox, z: P.z, now, active, died: nightDied,
      roll: (g) => nightRoll(night_, g),
      open: (zone, x, z) => {
        const w = toWorld(zone, x, z);
        return !env.blocked(w.x, w.z);
      },
    });
    for (const key of p.rest) restNight(key);
    for (const s of p.wake) wakeNight(s, false);
  }

  function findMob(key: unknown): Mob | undefined {
    if (typeof key !== "string") return undefined;
    return mobByKey.get(key) ?? allAdds().find((t) => t.key === key);
  }

  // ------------------------------------------------------------ interactions
  const interacts: Interact[] = [];
  const terrainPickups = new TerrainPickups();

  async function claimTerrain(id: string) {
    if (P.action !== "none") return;
    const o = online;
    try {
      const result = await terrainPickups.claim(id, heartbeat);
      if (!result || online !== o) return;
      if (result.ok) {
        setItems(result.items);
        audio.pickup();
        say(`Picked up ${result.got.count} × ${item(result.got.def).name}`);
      } else if (result.why === "full") say("Make room before picking this up.");
    } catch (e) {
      if (online === o) netError(e);
    }
  }
  // ---------------------------------------------------------- hidden caches and rune stones
  /** A real shared world (not the private one single player runs on this device). */
  const sharedNow = () => !!online && !online.realm.solo;
  /** Hand the player items found in the world: straight into the device's own world database in single player. */
  function grant(list: [string, number][]) {
    const o = online;
    const be = o?.realm.backend as { exec?: (sql: string, params?: unknown[]) => Promise<unknown[]> } | undefined;
    if (!o || !be?.exec) return loot(list);
    lootDrops(list.map(([item, n]) => ({ item, n })));
    // The solo realm answers in order, one query at a time, and a save snapshot can hold that queue for a while:
    // queue the writes and the bag read together, so the reward shows after one wait, not one per item.
    const adds = list.map(([def, n]) => be.exec!("select vm_add_item($1::uuid, $2, $3)", [o.charId, def, n]));
    const bag = be.exec!("select vm_char_json($1::uuid) as r", [o.charId]) as Promise<{ r: { items: StackJson[] } }[]>;
    (async () => {
      await Promise.all(adds);
      const rows = await bag;
      if (rows[0]?.r?.items && online === o) setItems(rows[0].r.items);
    })().catch(netError);
    void bag.catch(() => {}); // an add that fails is reported once, by the block above
  }
  const findMeshes = new Map<string, { root: THREE.Group; glow: THREE.Mesh; lid?: THREE.Object3D; x: number; z: number }>();
  const findColliders = new Set<string>();
  const findMat = {
    wood: own(new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.85 }), "shared"),
    brass: own(new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.85 }), "shared"),
    stone: own(new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.95, flatShading: true }), "shared"),
  };
  const found = (id: string) => !!codex.fd?.includes(id);
  /** Living-world encounters already met (codex.en, like the finds in codex.fd). */
  const encounterDone = (id: string) => !!(codex.en ?? []).includes(id);
  const markEncounter = (id: string) => {
    if (encounterDone(id)) return;
    (codex.en ??= []).push(id);
    saveCodex(codexId, codex);
  };
  // ------------------------------------------------------------ The Second Bell (world/second-bell.ts)
  let secondBell: SecondBell | null = null;
  const beatLived = (id: string) => !!codex.sb?.includes(id);
  const liveBeat = (id: string) => {
    if (beatLived(id)) return;
    (codex.sb ??= []).push(id);
    saveCodex(codexId, codex);
  };
  /** Cookie is down in this world: the chalk hand is the world's, so a party sees the same door. */
  const cookieDown = () => flags.cookie || !!worldFlags.cookie;
  function buildSecondBell(w: Overworld, material: THREE.Material) {
    const wife = npcs.find((n) => n.def.id === WIFE.id);
    return new SecondBell({
      root: w.root, bell: w.bell, at: w.secondBell, material, ground: groundAt,
      solid: (x, z, r, on) => w.col.circle(x, z, r, on),
      toll: (loud) => {
        ringT = 3;
        if (loud <= 0) return;
        audio.bell(0.3 * loud, 330);
        audio.tone(82, 2.6, "sine", 0.14 * loud, { to: 70, attack: 0.05 });
      },
      knock: (pos, id, soft) => audio.thud({ pos: new THREE.Vector3(pos.x, pos.y, pos.z), eventId: "second-bell:" + id, vol: soft ? 0.35 : 1 }),
      dust: (n, x, y, z, speed, size) => dust.burst(n, x, y, z, speed, 0xb8a78a, 1.3, size, { up: 0.7, grav: 1.6, drag: 1.4, a: 0.5, grow: 0.5 }),
      ripple: (x, y, z, r) => flashes.ring(x, y, z, r, 0xd8c8a4, 0.9),
      shake: shakeBy,
      say, lived: beatLived, live: liveBeat,
      lift: (on) => { if (wife) wife.gesture = on ? "talk" : null; },
    });
  }
  /** A tremor of the view, as strong as the player's own setting allows; none for those who ask for less motion. */
  function shakeBy(k: number) {
    const pct = Number(localStorage.getItem("veyrmarch.shake") ?? 100);
    if (!reducedMotion.matches) shake = Math.max(shake, k * (Number.isFinite(pct) ? pct / 100 : 1));
  }
  function secondBellPrompts() {
    const sb = secondBell, w = world;
    if (!sb || !w) return;
    const read = (name: string, role: string, lines: readonly string[], done?: () => void) => {
      talkShop = null;
      openTalkLines(name, role, [...lines], done);
    };
    interacts.push(
      { x: sb.stone[0], z: sb.stone[1], r: 2.4, zone: "over", height: 0.4, radius: 0.8, label: () => (beatLived("knocks") ? "Look at the laid stone" : null),
        act: () => read("The old digging", "By the creek", BELL_WORDS.lunch, () => { if (!beatLived("lunch")) { liveBeat("lunch"); say("Remembered · Journal"); } }) },
      { x: w.anchors.minerDoor.x, z: w.anchors.minerDoor.z, r: 1.9, zone: "over", height: 2.6, radius: 0.9, label: () => (cookieDown() ? "Look at the chalk hand" : null),
        act: () => read("The miner's house", "On the door", [BELL_WORDS.hand], () => { if (!beatLived("hand")) { liveBeat("hand"); say("Remembered · Journal"); } }) },
      { x: DUN.arena.x + Math.cos(NURSERY_HAND.a) * (DUN.arena.r - 1.6), z: DUN.arena.z + Math.sin(NURSERY_HAND.a) * (DUN.arena.r - 1.6), r: 2.2, zone: "castle", height: 1.3,
        label: () => (flags.cookie ? "Look at the chalk hand" : null), act: () => say(BELL_WORDS.nursery) },
    );
  }
  /** What the game can see when judging an encounter: the hour, today's date, the bag. */
  const encounterCtx = (): EncounterCtx => ({
    hour,
    day: new Date().toISOString().slice(0, 10),
    crowns: countOf(items, "coin_crown"),
    count: (itemId: string) => countOf(items, itemId),
    done: encounterDone,
  });
  /** Where a find really stands: its listed spot, nudged off walls, trees and water. */
  function findSpot(f: Find) {
    const w = toWorld(f.zone, f.x, f.z);
    const zb = zones.get(f.zone);
    const bad = (x: number, z: number) => env.col.hit(x, z, 1.1) || !!zb?.blocked?.(x, z);
    for (let r = 0; r <= 14; r += 1.5)
      for (let a = 0; a < 8; a++) {
        const x = w.x + Math.cos(a * 0.785 + r) * r;
        const z = w.z + Math.sin(a * 0.785 + r) * r;
        if (!bad(x, z)) return { x, z };
        if (r === 0) break;
      }
    return w;
  }
  function buildFind(f: Find) {
    const zb = zones.get(f.zone);
    if (!zb || findMeshes.has(f.id)) return findMeshes.get(f.id);
    const { x, z } = findSpot(f);
    const root = tag(new THREE.Group(), "prop");
    root.name = `find:${f.id}`;
    root.position.set(x, zb.groundAt(x, z), z);
    root.rotation.y = (x * 7.3 + z * 3.1) % 6.28;
    let lid: THREE.Object3D | undefined;
    let glow: THREE.Mesh;
    if (f.kind === "cache") {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.58), findMat.wood);
      box.position.y = 0.25;
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.5, -0.29);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.9, 10, 1, false, 0, Math.PI), findMat.wood);
      top.rotation.z = Math.PI / 2;
      top.rotation.y = Math.PI / 2;
      top.position.set(0, 0, 0.29);
      pivot.add(top);
      const fittings: THREE.Mesh[] = [];
      for (const bx of [-0.3, 0.3]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.6), findMat.brass);
        band.position.set(bx, 0.25, 0);
        root.add(band);
        fittings.push(band);
      }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), findMat.brass);
      lock.position.set(0, 0.4, 0.3);
      root.add(box, pivot, lock);
      batchStarterProp(root, [...fittings, lock], quality, true);
      lid = pivot;
      glow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.9, depthWrite: false }));
      glow.position.y = 1.0;
    } else if (f.kind === "vein") {
      // a rockfall shot through with ore; the boulders go when it is broken
      const ore = new THREE.MeshStandardMaterial({ color: 0xc8843a, roughness: 0.4, metalness: 0.7, emissive: 0x5a2c08, emissiveIntensity: 0.5 });
      const wall = new THREE.Group();
      wall.name = "wall";
      const rocks: THREE.Mesh[] = [];
      const orePieces: THREE.Mesh[] = [];
      for (let i = 0; i < 9; i++) {
        const a = (i * 2.4) % 6.28;
        const rr = i < 3 ? 0.35 : 1.0;
        const s2 = 0.75 - (i % 3) * 0.12;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s2, 0), findMat.stone);
        rock.position.set(Math.cos(a) * rr, i < 3 ? 1.1 + i * 0.25 : 0.45, Math.sin(a) * rr);
        rock.rotation.set(i, i * 2, i * 3);
        wall.add(rock);
        rocks.push(rock);
        const nug = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), ore);
        nug.position.copy(rock.position).multiplyScalar(1.25);
        nug.position.y = rock.position.y + 0.15;
        wall.add(nug);
        orePieces.push(nug);
      }
      if (quality === "low") {
        batchStarterProp(wall, rocks, quality, true);
        batchStarterProp(wall, orePieces, quality, true);
      } else {
        for (const o of orePieces) wall.remove(o);
        dressStones(wall, rocks, { tone: 0x857c70, ore: 0xb8742f, rich: 1.06 });
      }
      const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), findMat.stone);
      rubble.scale.set(2.4, 0.3, 2.4);
      rubble.position.y = 0.08;
      root.add(wall, rubble);
      if (quality !== "low") dressStones(root, [rubble], { tone: 0x857c70 });
      glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.9, depthWrite: false }));
      glow.position.y = 2.1;
    } else {
      const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), findMat.stone);
      slab.scale.set(0.75, 1.9, 0.42);
      slab.position.y = 1.05;
      const foot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 0), findMat.stone);
      foot.scale.set(1.2, 0.4, 0.9);
      foot.position.y = 0.12;
      root.add(slab, foot);
      if (quality === "low") batchStarterProp(root, [slab, foot], quality, true);
      else dressStones(root, [slab, foot], { tone: 0x8a847a, detail: 0 });
      glow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), new THREE.MeshBasicMaterial({ color: f.kind === "grave" ? 0xd8ffb0 : 0x8fd8ff, transparent: true, opacity: 0.9, depthWrite: false }));
      glow.position.set(0, 1.35, 0.3);
    }
    root.add(glow);
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== glow) o.castShadow = true;
    });
    zb.root.add(root);
    const rec = { root, glow, lid, x, z };
    findMeshes.set(f.id, rec);
    if (!zoneUnloadEnabled || !soloSession() || !findColliders.has(f.id)) {
      if (f.kind === "vein") env.col.circle?.(x, z, 1.3, () => !sharedNow() && findMeshes.has(f.id) && !broken(codex.mg, f.id));
      else if (f.kind !== "cache") env.col.circle?.(x, z, 0.5, () => !sharedNow() && findMeshes.has(f.id));
      if (zoneUnloadEnabled && soloSession()) findColliders.add(f.id);
    }
    return rec;
  }
  function takeFind(f: Find) {
    if (found(f.id)) return;
    // found once, so it waits until all of its healing items fit
    if (f.kind === "cache" && cacheFull(f.loot)) return;
    (codex.fd ??= []).push(f.id);
    if (f.kind === "cache") {
      if (f.loot) grant(f.loot);
      audio.reward();
      const m = findMeshes.get(f.id);
      if (m) sparks.burst(26, m.x, P.y + 0.8, m.z, 3, 0xffd98a, 0.9, 0.2, { up: 3, grav: 1 });
      showBanner("CACHE FOUND", `${FINDS.filter((x) => x.kind === "cache" && found(x.id)).length} of ${FINDS.filter((x) => x.kind === "cache").length}`);
    } else {
      audio.quest();
      showBanner("RUNE STONE READ", `${FINDS.filter((x) => x.kind === "stone" && found(x.id)).length} of ${FINDS.filter((x) => x.kind === "stone").length}`);
    }
    say(f.text);
    checkDeeds();
    push();
  }

  // ---------------------------------------------------------- living-world encounters
  const encounterMeshes = new Map<string, { root: THREE.Group; glow: THREE.Mesh; x: number; z: number }>();
  /** A small prop marks the meeting: an overturned cart, or a waystone post with a brass lamp. */
  function buildEncounter(e: EncounterDef) {
    const zb = zones.get(e.zone);
    if (!zb || encounterMeshes.has(e.id)) return encounterMeshes.get(e.id);
    const { x, z } = findSpot({ id: e.id, zone: e.zone, x: e.x, z: e.z, kind: "cache", text: "" });
    const root = tag(new THREE.Group(), "prop");
    root.name = `encounter:${e.id}`;
    root.position.set(x, zb.groundAt(x, z), z);
    root.rotation.y = (x * 7.3 + z * 3.1) % 6.28;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.9, depthWrite: false }));
    if (e.kind === "cart") {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 1.2), findMat.wood);
      bed.position.y = 0.7;
      bed.rotation.z = 0.5;
      bed.rotation.y = 0.4;
      root.add(bed);
      const cart: THREE.Mesh[] = [bed];
      for (const s of [-0.7, 0.7]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.15, 10), findMat.wood);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(s, 0.55, 0.7);
        root.add(wheel);
        cart.push(wheel);
      }
      batchStarterProp(root, cart, quality, true);
      glow.position.y = 1.6;
    } else {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 0.35), findMat.stone);
      post.position.y = 0.8;
      root.add(post);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), findMat.brass);
      lamp.position.y = 1.8;
      root.add(lamp);
      glow.position.y = 2.1;
    }
    root.add(glow);
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== glow) o.castShadow = true;
    });
    zb.root.add(root);
    const rec = { root, glow, x, z };
    encounterMeshes.set(e.id, rec);
    return rec;
  }

  /** Meet whoever — or whatever — is at the encounter's spot. */
  function takeEncounter(e: EncounterDef) {
    if (!encounterVisible(e, encounterCtx())) return;
    if (e.kind === "traveller" && travellerOutcome(countOf(items, e.need!) > 0) === "ask") {
      openTalkLines(e.name, e.role, e.needLines ?? e.lines);
      return;
    }
    if (e.kind === "toll" && tollOutcome(countOf(items, "coin_crown"), e.toll!) === "fight") {
      openTalkLines(e.name, e.role, ["\"No coin? Then the road takes its price in steel.\"", "\"Boys. Earn your supper.\""], () => {
        markEncounter(e.id);
        const mesh = encounterMeshes.get(e.id);
        if (mesh) mesh.root.visible = false;
        for (let i = 0; i < 2; i++) {
          const a = (i / 2) * Math.PI * 2;
          const m = new Mob("bandit", P.x + Math.sin(a) * 7, P.z + Math.cos(a) * 7, P.zone, env, !ZONES[P.zone].indoor);
          m.key = `enc_${e.id}-bandit-${i}`;
          m.respawns = false;
          m.state = "chase";
          own(tag(m.rig.group, "actor"), P.zone);
          mobs.push(m);
        }
        push();
      });
      return;
    }
    openTalkLines(e.name, e.role, e.lines, () => {
      if (e.kind === "traveller" && e.need) {
        const next = consume(items, e.need, 1);
        if (next) items = next;
      }
      if (e.kind === "toll" && e.toll) {
        const next = consume(items, "coin_crown", e.toll);
        if (next) items = next;
      }
      if (e.reward?.length) grant(e.reward);
      markEncounter(e.id);
      const mesh = encounterMeshes.get(e.id);
      if (mesh) mesh.root.visible = false;
      audio.reward();
      checkDeeds();
      push();
    });
  }
  /** Breaks an ore wall open if a pick in the bag is good enough. */
  function breakVein(v: Vein) {
    if (broken(codex.mg, v.id) || sharedNow()) return;
    const why = veinRefusal(v, toolTier());
    if (why) {
      audio.deny();
      say(why);
      return;
    }
    (codex.mg ??= []).push(v.id);
    saveCodex(codexId, codex);
    const m = findMeshes.get(v.id);
    if (m) sparks.burst(40, m.x, P.y + 1, m.z, 5, 0xffb060, 1.0, 0.25, { up: 4, grav: 6 });
    audio.thud();
    audio.reward();
    shake = Math.max(shake, 0.35);
    showBanner("WALL BROKEN", `${VEINS.filter((x) => broken(codex.mg, x.id)).length} of ${VEINS.length}`);
    say(v.text);
    grant(v.loot);
    push();
  }
  /** the grave whose name you are carrying, until you say it to one of the dead */
  let carried = "";
  function takeName(id: string) {
    const g = GRAVES.find((x) => x.id === id);
    if (!g || laid(codex.nd, id)) return;
    carried = id;
    audio.quest();
    say(g.text);
    say(`You carry the name ${g.name}. Strike one of the walking dead and it will hear it.`);
  }
  /** Says the carried name to a foe about to be struck. True if it was one of the dead and it has lain down. */
  function sayName(m: Mob) {
    const g = GRAVES.find((x) => x.id === carried);
    if (!g || sharedNow() || !m.alive || !canName(m.kind)) return false;
    carried = "";
    (codex.nd ??= []).push(g.id);
    saveCodex(codexId, codex);
    sparks.burst(30, m.x, m.y + 1, m.z, 2.5, 0xd8ffb0, 1.2, 0.2, { up: 3, grav: -0.5 });
    audio.reward();
    const left = namesLeft(codex.nd);
    showBanner("NAMED", `${g.name} · ${GRAVES.length - left} of ${GRAVES.length}`);
    say(`"${g.name}." ${g.said}`);
    grant(left ? [["coin_crown", NAME_CROWNS]] : NAME_ALL);
    if (!left) say("Every name on the stones has been given back. The Wasteland is six quieter.");
    return true;
  }
  let findT = 0;
  function updateFinds(dt: number) {
    findT += dt;
    for (const f of [...FINDS, ...GRAVES, ...VEINS]) {
      const m = findMeshes.get(f.id);
      if (!m || f.zone !== P.zone) continue;
      const got = f.kind === "vein" ? broken(codex.mg, f.id) : f.kind === "grave" ? laid(codex.nd, f.id) || carried === f.id : found(f.id);
      const wall = f.kind === "vein" ? m.root.getObjectByName("wall") : null;
      if (wall) wall.visible = !got;
      // in a shared world a quest's stone stands, without the glint that marks a name to take
      const stoneOnly = sharedNow() && f.kind === "grave" && QUEST_STONES.has(f.id);
      // Low: a hidden cache is six small draws, so it is drawn only from where it can be made out
      m.root.visible = (!sharedNow() || stoneOnly) && !(quality === "low" && f.kind === "cache" && Math.hypot(m.x - camera.position.x, m.z - camera.position.z) > 45);
      m.glow.visible = !got && !stoneOnly;
      if (!got && !stoneOnly) {
        m.glow.position.y = (f.kind === "cache" ? 1.0 : f.kind === "vein" ? 2.1 : 1.35) + Math.sin(findT * 2 + m.x) * 0.06;
        (m.glow.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(findT * 3 + m.z) * 0.35;
        if (f.kind !== "cache") m.glow.rotation.z = findT * 0.6;
        // a glint to catch the eye from a little way off
        if (Math.random() < dt * 2.5 && Math.hypot(m.x - P.x, m.z - P.z) < 30)
          sparks.emit({ x: m.x + (Math.random() - 0.5) * 0.6, y: m.root.position.y + 0.6 + Math.random() * 0.8, z: m.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 0.6, vz: 0, life: 0.9, size: 0.14, color: f.kind === "cache" ? 0xffe2a0 : 0x9fdcff, grav: -0.3 });
      }
      if (m.lid) m.lid.rotation.x += ((got ? -1.9 : 0) - m.lid.rotation.x) * Math.min(1, dt * 6);
    }
  }

  function collectResourceValue(value: unknown, out: Set<Disposable>, seen = new Set<object>()) {
    if (!value || typeof value !== "object") return;
    const object = value as Record<string, unknown>;
    if (object.isTexture) {
      out.add(value as THREE.Texture);
      return;
    }
    if (object.isBufferGeometry) {
      out.add(value as THREE.BufferGeometry);
      return;
    }
    if (object.isMaterial) out.add(value as THREE.Material);
    if (seen.has(object)) return;
    seen.add(object);
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return;
    if (Array.isArray(value)) {
      for (const item of value) collectResourceValue(item, out, seen);
    } else if (value instanceof Map) {
      for (const item of value.values()) collectResourceValue(item, out, seen);
    } else {
      for (const [key, item] of Object.entries(object)) {
        if (key === "parent" || key === "children" || key === "image" || key === "source") continue;
        collectResourceValue(item, out, seen);
      }
    }
  }

  function watchMaterialUniforms(root: THREE.Object3D) {
    if (!zoneUnloadEnabled || !soloSession()) return;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const materials = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      for (const material of materials) {
        if (watchedMaterials.has(material)) continue;
        const key = material.customProgramCacheKey();
        const compile = material.onBeforeCompile;
        material.onBeforeCompile = (shader, renderer) => {
          compile.call(material, shader, renderer);
          compiledUniforms.set(material, shader.uniforms);
        };
        material.customProgramCacheKey = () => key;
        watchedMaterials.add(material);
      }
    });
  }

  function collectResources(root: THREE.Object3D, out: Set<Disposable>, seen = new Set<object>()) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry?.isBufferGeometry) out.add(mesh.geometry);
      const materials = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      for (const material of materials) {
        collectResourceValue(material, out, seen);
        const uniforms = compiledUniforms.get(material);
        if (uniforms) collectResourceValue(uniforms, out, seen);
      }
    });
  }

  function disposeUnused(resources: Set<Disposable>) {
    for (const resource of selectDisposable(resources, sceneResources())) deferDispose(resource);
  }

  const deferDispose: DisposeLater = (resource) => {
    if (disposeQueued.has(resource)) return;
    disposeQueued.add(resource);
    disposeQueue.push(resource);
  }

  function sceneResources() {
    const inUse = new Set<Disposable>();
    collectResources(scene, inUse);
    const seen = new Set<object>();
    collectResourceValue(scene.background, inUse, seen);
    collectResourceValue(scene.environment, inUse, seen);
    return inUse;
  }

  function drainDisposeQueue() {
    if (!disposeQueue.length) return;
    const inUse = sceneResources();
    let disposed = 0;
    while (disposed < 100 && disposeQueue.length) {
      const resource = disposeQueue.pop()!;
      disposeQueued.delete(resource);
      const candidate = resource as DisposeResource & { isTexture?: boolean; isBufferGeometry?: boolean; isMaterial?: boolean };
      if ((candidate.isTexture || candidate.isBufferGeometry || candidate.isMaterial) &&
        (inUse.has(resource as Disposable) || tagOf(resource as Disposable).owner === "shared")) continue;
      resource.dispose();
      disposed++;
    }
  }

  /** Low leaves out what the haze has all but taken; without its file, everything is drawn as before */
  const addFarSmall = (land: THREE.Object3D) => void import("./engine/far-small").then(({ FarSmall }) => land.add(new FarSmall(land, () => canvas.height)), () => {});
  function deferInstancedMeshes(root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if ((mesh.isInstancedMesh || (o as THREE.BatchedMesh).isBatchedMesh) && tagOf(mesh).owner !== "shared") deferDispose(mesh);
    });
  }

  function unloadZone(z: ZoneId) {
    const build = zones.get(z);
    if (!build) return;
    const resources = new Set<Disposable>();
    for (const m of mobs) {
      if (m.zone !== z) continue;
      const key = mobKey.get(m);
      if (key && !m.alive && !deadMobs.has(key) && !nightMobs.has(key)) {
        deadLeft.set(key, m.respawnT);
        if (Number.isFinite(m.respawnT)) unloadedMobKeys.add(key);
      }
      if (key) {
        mobKey.delete(m);
        mobByKey.delete(key);
        reloadedTimers.delete(key);
      }
      m.dispose(deferDispose);
    }
    for (let i = mobs.length - 1; i >= 0; i--) if (mobs[i].zone === z) mobs.splice(i, 1);
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (npcs[i].zone !== z) continue;
      npcs[i].dispose(deferDispose);
      audio.forgetSteps("npc:" + npcs[i].def.id);
      npcs.splice(i, 1);
    }
    crowds.get(z)?.dispose(deferDispose);
    crowds.delete(z);
    for (const [id, boss] of bosses) {
      if (boss.def.zone !== z) continue;
      boss.dispose(deferDispose);
      bosses.delete(id);
    }
    for (let i = hazards.length - 1; i >= 0; i--) {
      if (hazards[i].zone !== z) continue;
      decals.release(hazards[i].decal);
      hazards.splice(i, 1);
    }
    for (const f of [...FINDS, ...GRAVES, ...VEINS]) {
      if (f.zone !== z) continue;
      const find = findMeshes.get(f.id);
      if (find) {
        deferInstancedMeshes(find.root);
        collectResources(find.root, resources);
      }
      find?.root.parent?.remove(find.root);
      findMeshes.delete(f.id);
    }
    // a zone's fires live in fireLayer's own scenes, so removing build.root never frees them: release
    // them here, or every unload/reload leaks their ember and flame resources and stale fires keep the
    // visible-fire slots.
    for (let i = fireEntries.length - 1; i >= 0; i--) {
      if (fireEntries[i].zone !== z) continue;
      fireEntries[i].fire.dispose();
      fireEntries.splice(i, 1);
    }
    fireCacheZone = null;
    deferInstancedMeshes(build.root);
    collectResources(build.root, resources);
    world!.col.drop(z);
    scene.remove(build.root);
    zones.delete(z);
    zoneLoads.delete(z);
    zoneGlowTimes.delete(z);
    lastZonePresent.delete(z);
    disposeUnused(resources);
    buildInteracts();
    evictUnusedModels(deferDispose);
  }

  function unloadBlocker(z: ZoneId, now = simNow()) {
    if (!zoneUnloadEnabled) return "flag off";
    if (!soloSession()) return "not solo";
    if (mode !== "play") return "not playing";
    if (z === "over" || z === "castle") return "protected zone";
    if (z === P.zone) return "current zone";
    if (travelling || fadeCb) return "travel pending";
    if (zoneLoads.has(z)) return "zone load pending";
    if (now - (lastZonePresent.get(z) ?? now) < 120_000) return "visited within 120s";
    if ([...(online?.remotes.values() ?? [])].some((r) => r.state.zone === z && r.live(performance.now()))) return "remote peer";
    if (fakePeers.some((r) => r.state.zone === z)) return "fake peer";
    for (const m of mobs) {
      if (m.zone !== z) continue;
      const key = mobKey.get(m);
      if (!key) return "unkeyed mob";
      if (m.alive && m.hp < m.max) return "damaged mob";
      if (!m.alive && !deadMobs.has(key) && Number.isNaN(m.respawnT)) return "respawn timer unavailable";
    }
    if (allAdds().some((m) => m.zone === z)) return "add";
    if ([...bosses.values()].some((b) => b.def.zone === z && b.st !== "dead" &&
      (b.st === "dying" || b.hp < b.max || b.phaseN > 1))) return "damaged boss";
    // An undamaged boss left mid-intro or mid-fight resets on reload, as an abandoned arena does online.
    if (rematch && BOSSES[rematch].zone === z) return "rematch";
    return "eligible";
  }

  function unloadIdleZones() {
    if (zoneUnloadEnabled && soloSession() && mode === "play") {
      const now = simNow();
      lastZonePresent.set(P.zone, now);
      for (const z of zones.keys()) {
        // Aggro and action state stop updating outside the current zone, so they are stale after the 120s leave gate.
        if (unloadBlocker(z, now) !== "eligible") continue;
        unloadZone(z);
        break;
      }
    }
    drainDisposeQueue();
  }

  // ------------------------------------------------------------------------------ bounties
  function bountyBook() {
    // a standing board: it waits as long as you like, and a new one goes up when all three are paid
    if (!codex.b || codex.b.paid.every(Boolean)) {
      const day = "board-" + ((codex.bn ?? 0) + 1);
      codex.bn = (codex.bn ?? 0) + 1;
      const ids = pickBounties(day, level);
      codex.b = { day, ids, n: ids.map(() => 0), paid: ids.map(() => false) };
      saveCodex(codexId, codex);
    }
    return codex.b;
  }
  function noteBounty(kind: string) {
    if (sharedNow()) return;
    const b = bountyBook();
    b.ids.forEach((id, i) => {
      const d = BOUNTIES.find((x) => x.id === id);
      if (!d || b.paid[i] || b.n[i] >= d.n || !d.kinds.includes(kind)) return;
      b.n[i]++;
      if (b.n[i] >= d.n) {
        showBanner("BOUNTY READY", d.name + " · claim it in the journal");
        audio.quest();
      } else floater(`${d.name} ${b.n[i]}/${d.n}`, P.x, P.y + 2.6, P.z, "info");
    });
  }
  function claimBounty(id: string) {
    if (sharedNow()) return;
    const b = bountyBook();
    const i = b.ids.indexOf(id);
    const d = BOUNTIES.find((x) => x.id === id);
    if (i < 0 || !d || b.paid[i] || b.n[i] < d.n) return;
    b.paid[i] = true;
    grant([["coin_crown", d.crowns], ...(d.item ? [d.item] : [])]);
    audio.reward();
    saveCodex(codexId, codex);
    push();
  }

  let homeMarker: THREE.Mesh | null = null;
  function buildInteracts() {
    interacts.length = 0;
    if (!world) return;
    if (!sharedNow())
      for (const f of FINDS) {
        const m = buildFind(f);
        if (!m) continue;
        interacts.push({ x: m.x, z: m.z, r: 2.2, zone: f.zone, label: () => (found(f.id) ? null : f.kind === "cache" ? "Open the cache" : "Read the rune stone"), act: () => takeFind(f) });
      }
    if (!sharedNow())
      for (const e of ENCOUNTERS) {
        if (!encounterVisible(e, encounterCtx())) continue;
        const m = buildEncounter(e);
        if (!m) continue;
        interacts.push({ x: m.x, z: m.z, r: 2.2, zone: e.zone, label: () => encounterLabel(e, encounterCtx()), act: () => takeEncounter(e) });
      }
    if (!sharedNow())
      for (const v of VEINS) {
        const m = buildFind(v);
        if (!m) continue;
        interacts.push({ x: m.x, z: m.z, r: 3.2, zone: v.zone, label: () => (broken(codex.mg, v.id) ? null : "Break the ore wall"), act: () => breakVein(v) });
      }
    if (sharedNow()) for (const g of GRAVES) { if (QUEST_STONES.has(g.id)) buildFind(g); }
    else
      for (const g of GRAVES) {
        const m = buildFind(g);
        if (!m) continue;
        interacts.push({ x: m.x, z: m.z, r: 2.4, zone: g.zone, label: () => graveLabel(g, codex.nd, carried), act: () => takeName(g.id) });
      }
    const a = world.anchors;
    for (const [zid, zb] of zones)
      for (const n of zb.nodes) {
        interacts.push({
          height: n.growTree || n.seam ? 2.5 : 0.65, radius: n.seam ? 1.4 : n.growTree ? 0.75 : 0.48,
          x: n.x, z: n.z, r: n.seam ? SEAM_REACH : 2.2, zone: zid, seam: !!n.seam,
          label: () => {
            if (n.seam) return seamLabel(n);
            const left = nodeLeft(n);
            if (left <= 0) return null;
            if (!n.growTree) return "Gather " + item(n.item).name;
            if (n.tier < 2) return `Chop tree · ${left}/${n.max}`;
            return axeTier() < n.tier
              ? `${item(n.item).name} · needs a tier ${n.tier} axe`
              : `Chop ${item(n.item).name} · ${left}/${n.max}`;
          },
          act: () => gather(n),
          fallback: n.seam ? () => online?.mining !== true : undefined,
        });
      }
    for (const npc of npcs) {
      interacts.push({
        x: 0, z: 0, r: 2.4, zone: npc.zone,
        label: () => (npc.rig.group.visible ? "Talk · " + npc.def.name : null),
        act: () => talkTo(npc),
      });
      (interacts[interacts.length - 1] as Interact & { npc?: Npc }).npc = npc;
    }
    for (const st of STATIONS) {
      if (!zones.has(st.zone)) continue;
      const w = toWorld(st.zone, st.x, st.z);
      const fire = st.id === "glade_camp";
      interacts.push({ x: w.x, z: w.z, r: Math.min(2.8, st.r), zone: st.zone, label: () => (fire && meal?.prompt()) || st.name, act: () => { if (fire && meal?.use()) { audio.craft(); push(); } else openBag(); } });
    }
    for (const [zid, zb] of zones) for (const it of zb.interacts ?? []) interacts.push({ ...it, zone: zid });
    secondBellPrompts();
    // caches beyond Hearthfen: once per character per world (the server checks you stand by it)
    for (const c of CACHE_DEFS) {
      if (c.zone === "over" || !zones.has(c.zone)) continue;
      const w = toWorld(c.zone, c.x, c.z);
      interacts.push({
        x: w.x, z: w.z, r: 2.0, zone: c.zone, label: () => (cacheFlags.has(c.id) ? null : "Search"),
        act: () => {
          if (cacheFull(c.items)) return;
          cacheFlags.add(c.id);
          foundPlace(c.id);
          audio.pickup();
          void heartbeat().then(() => memberFlag(c.id));
        },
      });
    }
    for (const p of PORTALS) {
      if (p.edge || !zones.has(p.from)) continue;
      const w = toWorld(p.from, p.x, p.z);
      const cave = isCave(p.to) ? CAVE_BY_ID[p.to] : null;
      // a cave mouth says how dangerous it is, and warns a player who is not ready
      const caveLabel = (c: NonNullable<typeof cave>) => {
        if (veinShut(p)) return null;
        const warn = caveWarning(c, level);
        return `${p.label} · ${CAVE_TIERS[c.tier].name} · ${levelText(c)}${warn ? ` — ${warn}` : ""}`;
      };
      const label = p.id === "castle_over_gate" ? () => (flags.cookie && bossDoneT < 0 && mode === "play" ? p.label : null) : cave ? () => caveLabel(cave) : () => p.label;
      interacts.push({ x: w.x, z: w.z, r: p.r, zone: p.from, label, act: () => travel(p) });
    }
    interacts.push({
      x: a.bed.x, z: a.bed.z, r: 2.0, zone: "over", label: () => "Rest (your bedroll)",
      act: () => !(fade > 0 || fadeTarget) && fadeThen(() => { // eyes already shut: a second tap must not sleep twice
        if (!online) {
          cutClock(hour > 18 || hour < 6 ? 6.6 : hour + 2);
        } else {
          // the world's clock moves on only if nobody else is here (it belongs to everyone)
          const o = online;
          const ask = ++restAsk;
          clockAsked = true;
          fadeHold = 1.5; // eyes stay shut until the world says what hour it is; a slow realm does not keep them shut
          heartbeat()
            .then(() => rpc<{ hour: number; day: number; slept: boolean }>("vm_rest"))
            .then((r) => {
              if (online !== o || ask !== restAsk) return;
              cutClock(r.hour);
              o.day = r.day;
              sleptSeq = ++clockSeq;
              if (!r.slept) say("Others are about. The world's clock keeps its own time.");
            })
            .catch(() => {})
            .finally(() => {
              if (ask === restAsk) clockAsked = false;
            });
        }
        P.hp = P.maxHp;
        P.stam = P.maxStam;
        P.mana = P.maxMana;
        respawnShrine = false;
        lastShrine = null;
        say("You rest. Mended.");
        if (online && discovered.size > 1) setTimeout(() => openMap("hearthfen"), 700);
      }),
    });
    interacts.push({
      x: a.chest.x, z: a.chest.z, r: 1.8, zone: "over", label: () => (flags.chest ? null : "Open your chest"),
      act: () => {
        if (cacheFull(CACHES.chest)) return;
        flags.chest = true;
        if (online) memberFlag("chest");
        else loot([["cons_bandage", 2], ["mat_fibre", 2], ["mat_wood", 1]]);
        audio.pickup();
      },
    });
    syncRack();
    if (!rackCol) {
      rackCol = true;
      world.col.circle(RACK.x, RACK.z, 0.5);
    }
    for (const d of Object.values(BOSSES)) {
      const A = arenaOf(d);
      interacts.push({
        x: A.x, z: A.z, r: d.r - 2, zone: d.zone,
        label: () => {
          const b = bosses.get(d.id);
          return b && b.st === "dead" && !rematch && bossFinished.has(d.id) && bossDoneT < 0 && env.players().length <= 1 ? `Call ${d.name.split(",")[0]} back (harder)` : null;
        },
        act: () => {
          const b = bosses.get(d.id);
          if (b) startRematch(b);
        },
      });
    }
    interacts.push({
      x: RACK.x, z: RACK.z, r: 2.6, zone: "over", label: () => "Look over your trophies",
      act: () => openTalkLines("The trophy rack", "By your door", trophyLines(trophies(codex.k))),
    });
    interacts.push({
      x: a.hollow.x, z: a.hollow.z, r: 2.0, zone: "over", label: () => (flags.hollow ? null : "Search the hollow"),
      act: () => {
        if (cacheFull(CACHES.hollow)) return;
        foundPlace("hollow");
        flags.hollow = true;
        if (online) memberFlag("hollow");
        else loot([["mat_copper", 3], ["mat_leather", 1], ["cons_bandage", 1]]);
        say("Someone hid this in the giant's roots.");
        audio.pickup();
      },
    });
    // shrines: rest, wake here after a fall, and travel between the ones you know
    if (homeTravelEnabled && online?.realm.solo) {
      if (!homeMarker) {
        homeMarker = tag(new THREE.Mesh(rockGeo(73, true, 0x7d8897), surface({ vertexColors: true })), "prop");
        homeMarker.scale.set(0.57, 1.26, 0.57);
        world.root.add(homeMarker);
      }
      homeMarker.position.set(HOME.x, groundAt(HOME.x, HOME.z) + 0.6, HOME.z);
      interacts.push({ x: HOME.x, z: HOME.z, r: 3, zone: HOME.zone,
        label: () => "Use the Homestead Waystone", act: () => openMap(HOME.id) });
    }
    if (homeMarker) homeMarker.visible = homeTravelEnabled && !!online?.realm.solo;
    for (const sh of SHRINES) {
      if (sh.id === "hearthfen" || !zones.has(sh.zone)) continue;
      const w = sh.id === "forest" ? { x: a.shrine.x, z: a.shrine.z } : toWorld(sh.zone, sh.x, sh.z);
      interacts.push({ x: w.x, z: w.z, r: 2.6, zone: sh.zone, label: () => "Rest at the " + sh.name.toLowerCase().replace(/^the /, ""), act: () => restAtShrine(sh.id, w.x, w.z) });
    }
    interacts.push({
      x: a.bell.x, z: a.bell.z, r: 2.6, zone: "over", label: () => (ropeSeen ? "Toss a pebble at the bell" : "Look at the cut rope"),
      act: () => {
        if (!ropeSeen) {
          ropeSeen = true;
          talkShop = null;
          openTalkLines("The village bell", "Hearthfen", beatLived("bell") ? [...BELL_WORDS.rope] : [BELL_WORDS.rope[0]]);
          return;
        }
        ringT = 3;
        audio.bell(0.3, 330);
        online?.room.event({ k: "bell" });
      },
    });
    interacts.push({
      x: a.well.x, z: a.well.z, r: 2.0, zone: "over", label: () => "Drink from the well",
      act: () => {
        const h = Math.min(P.maxHp - P.hp, 15);
        P.hp += h;
        say(h > 0 ? "Cold water. +" + Math.round(h) : "Cold water.");
      },
    });
    interacts.push({
      x: a.gate.x, z: a.gate.z, r: 4.5, zone: "over", label: () => (flags.gate || gateOpening ? null : "The Green Gate"),
      act: () => {
        if (gateOpen(seals)) startGate();
        else {
          openTalkLines("The Green Gate", "A March-Seal", MORE_LINES.gateShut);
          world!.gate.sealMat.uniforms.uTime.value += 3;
        }
      },
    });
    // dungeon
    if (dun) {
      const d = dun.anchors;
      interacts.push({
        x: 0, z: 0, r: 2.6, zone: "castle", label: () => (flags.slab ? null : "Heave the weight"),
        act: () => {
          weightX = Math.min(9, weightX + 1.6);
          audio.thud();
          dust.burst(10, dun!.weight.position.x, 0.2, 44, 2, 0x8a7a68, 0.6, 0.2, { up: 1 });
          say(weightX >= 9 ? "" : "The weight grinds along its rails.");
        },
      });
      (interacts[interacts.length - 1] as Interact & { weight?: boolean }).weight = true;
      interacts.push({
        x: d.nurseryDoor.x, z: d.nurseryDoor.z, r: 2.8, zone: "castle", label: () => (flags.nursery ? null : "Painted door"),
        act: () => {
          const horse = mobs.find((m) => m.kind === "horse");
          if (horse && horse.alive && (!online || !deadLeft.has("dh"))) openTalkLines("", "", MORE_LINES.horseDoor);
          else openNursery();
        },
      });
    }
  }

  function sight(x: number, z: number, height: number, radius: number) {
    const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
    const eye = P.y + (riding && steed ? steed.seat + 0.76 : eyeStature - 0.13);
    const score = aimScore(dx, dz, camYaw, camPitch, eye - groundAt(x, z), height, radius);
    if (!Number.isFinite(score)) return Infinity;
    // Targets such as trees, ore and doors have their own collider. Stop
    // the visibility test at the near face, not the centre, of that volume.
    for (let i = 0.18; i < d - radius; i += 0.12) {
      if (env.col.hit(P.x + dx * i / d, P.z + dz * i / d, 0)) return Infinity;
    }
    return score;
  }

  function nearestInteract() {
    prompt = "";
    promptAct = null;
    digPrompt = false;
    digNote = "";
    if (!digSwing) digging?.forget(); // a blow on its way still lands where it was aimed
    const field = W02 && online?.realm.solo && P.zone === "over" && !riding ? world?.terrain.excavation?.field : undefined;
    if (field?.belowSurface(P.x, P.y, P.z) && camPitch <= 0.2) {
      prompt = "Climb out of the starter cut";
      promptAct = exitExcavation;
      return;
    }
    const canDig = !!digging?.active && P.zone === "over" && !riding && !building;
    stationNear = "hand";
    // with the pick at work, or deep down, there is only the rock; in a hole a stride deep all that stands beside it is still at hand
    if (canDig && (working || digging!.under(P) && (digging!.snug || digging!.deep(P)))) return digInteract();
    let best = 1e9;
    let fallback: { score: number; label: string; act: () => void } | undefined;
    for (const it of interacts) {
      if (it.zone !== P.zone) continue;
      let x = it.x;
      let z = it.z;
      const npc = (it as Interact & { npc?: Npc }).npc;
      if (npc) {
        x = npc.x;
        z = npc.z;
      }
      if ((it as Interact & { weight?: boolean }).weight && dun) {
        x = dun.weight.position.x;
        z = dun.weight.position.z;
      }
      const d = Math.hypot(x - P.x, z - P.z);
      if (d > it.r) continue;
      if (!view.first && it.seam && online?.mining === true && !seamInFront(x - P.x, z - P.z, camYaw)) continue;
      const ang = Math.atan2(x - P.x, z - P.z);
      const front = Math.abs(Math.atan2(Math.sin(ang - P.yaw), Math.cos(ang - P.yaw)));
      const score = view.first ? sight(x, z, it.height ?? (npc ? 1.94 : 1.6), it.radius ?? (npc ? 0.38 : 0.78)) : d + front * 0.6;
      if (!Number.isFinite(score)) continue;
      if (it.fallback?.()) {
        if (fallback && score >= fallback.score) continue;
        const label = it.label();
        if (label) fallback = { score, label, act: it.act };
        continue;
      }
      if (score >= best) continue;
      const label = it.label();
      if (!label) continue;
      best = score;
      prompt = label;
      promptAct = it.act;
    }
    for (const drop of terrainPickups.nearby(P.x, P.z, undefined, P.y)) {
      if (drop.zone !== P.zone) continue;
      if (canDig && camPitch > (mainWeapon().moveset.includes("pick") ? 0.38 : 0.75) && item(drop.def).kind === "mat" && !digging!.heapFits(drop.def, drop.count, packLoad(items), LOAD_LIMIT)) continue;
      const score = view.first ? sight(drop.x, drop.z, drop.marker.position.y - groundAt(drop.x, drop.z), 0.28) : Math.hypot(drop.x - P.x, drop.z - P.z);
      if (!Number.isFinite(score) || score >= best) continue;
      best = score;
      prompt = `Pick up ${drop.count} × ${item(drop.def).name}`;
      promptAct = () => { if (drop.zone === P.zone) void claimTerrain(drop.id); };
    }
    if (online)
      for (const r of online.remotes.values()) {
        if (!r.state.dead || r.state.zone !== P.zone || !r.live(performance.now())) continue;
        const d = Math.hypot(r.state.x - P.x, r.state.z - P.z);
        if (d > 2.6) continue;
        const score = view.first ? sight(r.state.x, r.state.z, 0.75, 0.65) : d;
        if (score >= best) continue;
        best = score;
        prompt = "Revive " + r.name;
        promptAct = () => {
          if (P.action !== "none") return;
          P.yaw = Math.atan2(r.state.x - P.x, r.state.z - P.z);
          if (mpB() && online && !online.realm.solo) {
            beginRevive(r.charId, r.name);
            return;
          }
          startAction("gather", 1.1, hitWindow("gather.revive").at);
          pendingRevive = r.cid;
        };
      }
    // a carcass to dress (WILDLIFE-01)
    for (const m of mobs) {
      if (!m.carcass || m.zone !== P.zone) continue;
      const key = m.key || mobKey.get(m);
      if (!key || !carcasses.ready(key, env.time)) continue;
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (d > 2.4) continue;
      const score = view.first ? sight(m.x, m.z, 0.8, 0.68) : d;
      if (score >= best) continue;
      best = score;
      prompt = HARVEST[m.species!].verb;
      promptAct = () => {
        if (P.action !== "none" || !m.carcass) return;
        P.yaw = Math.atan2(m.x - P.x, m.z - P.z);
        startAction("gather", 1.1, hitWindow("gather.revive").at);
        pendingDress = m;
      };
    }
    if (!promptAct && fallback) {
      prompt = fallback.label;
      promptAct = fallback.act;
    }
    for (const st of STATIONS)
      if (st.zone === P.zone && Math.hypot(ZONES[st.zone].ox + st.x - P.x, st.z - P.z) < st.r) {
        stationNear = st.kind;
        break;
      }
    if (P.zone === "over" && homeReady) {
      const near = piecesNear(homestead, null, P, 2.8);
      if (near.some((p) => p.kind === "bench")) stationNear = "bench";
      if (building || chestKey) {
        prompt = "";
        promptAct = null;
        return;
      }
      for (const piece of near) {
        const act = BUILD[piece.kind].interaction;
        if (!act) continue;
        const at = piecePoint(piece);
        const d = view.first ? sight(at.x, at.z, 1.45, 0.8) : Math.hypot(P.x - at.x, P.z - at.z);
        if (d >= best) continue;
        best = d;
        prompt = act.label;
        promptAct = () => act.run({
          piece, say, openCraft: openBag,
          openChest: () => { chestKey = pieceKey(piece); push(); },
          rest: () => void changePlot({ type: "rest", key: pieceKey(piece) }, "Home respawn set."),
          warmUp: () => {
            if (combatT > 0 || performance.now() - warmedAt < 12000) return say("Give the campfire a moment.");
            if (P.hp >= P.maxHp) return say("The fire keeps the chill away.");
            warmedAt = performance.now();
            P.hp = Math.min(P.maxHp, P.hp + 24);
            say("The fire restores some health.");
          },
        });
      }
    }
    if (field && !promptAct) {
      const pitch = view.first ? camPitch : shoulderLook(camPitch);
      const cp = Math.cos(pitch);
      const block = field.target([P.x, P.y + eyeStature - 0.13, P.z],
        [Math.sin(camYaw) * cp, -Math.sin(pitch), Math.cos(camYaw) * cp], SEAM_REACH);
      if (block) {
        const issue = field.issue(block);
        const pick = mainWeapon();
        const equipped = pick.moveset.includes("pick") && Boolean(seamDamage("stone", pick.tier));
        prompt = issue ?? (equipped ? "Excavate rock" : "Equip a Stone Pick to excavate");
        promptAct = () => {
          if (issue || !equipped) {
            audio.deny();
            return say(issue ?? "Equip a Stone Pick or better.");
          }
          if (P.action !== "none") return;
          startAction("gather", 0.7, hitWindow("gather.mine").at);
          miningSwing = true;
          pendingExcavation = block;
        };
      }
    }
    // the noticeboard and the toy soldier show their own buttons while no prompt is up, and the ground they stand on is never dug
    const free = !promptAct, board = P.zone === "over" && (toyBy(P.x, P.z) || canRead(view.first ? BOARD_REACH.first : innerHeight > innerWidth ? BOARD_REACH.tall : BOARD_REACH.wide, performance.now()));
    if (canDig && free && !board) digInteract();
    else if (free && !board && sharedNow() && P.zone === "over" && camPitch > 0.8 && mainWeapon().moveset.includes("pick")) {
      prompt = "The ground here can only be dug in Single Player";
      digNote = "barred";
      promptAct = () => audio.deny();
    }
    // standing at the water with nothing else to hand: a stone to skim (engine/skim.ts). A bank that may not be dug is nothing to hand
    if (free && !digPrompt && world && P.zone === "over" && !riding && combatT <= 0 && P.speed < 1 && world.riverLife.canSkim(P.x, P.z, camYaw)) {
      prompt = "Skim a stone";
      digNote = "";
      promptAct = () => {
        if (P.action !== "none") return;
        P.yaw = camYaw;
        startAction("gather", 0.55, hitWindow("gather.mine").at);
        pendingSkim = true;
      };
    }
  }
  /** The stone leaves the hand, here and on every other screen: what is sent is the throw, and each works out the same skips. */
  function throwSkim() {
    const o = { x: r2(P.x), z: r2(P.z), yaw: r2(P.yaw), seed: Math.floor(Math.random() * 1000) };
    const flight = world?.riverLife.skim({ ...o, y: P.y }, (f) => {
      say(told(f, skimBest));
      skimBest = Math.max(skimBest, f.skips);
    });
    if (flight) online?.room.event({ k: "skim", ...o }, true);
  }
  /** Offers the block in view, and below ground whatever lies underfoot that there is room to carry. */
  function digInteract() {
    const dig = digging!, eyes = view.first || dig.snug;
    const pitch = eyes ? camPitch : shoulderLook(camPitch), cp = Math.cos(pitch);
    const pick = mainWeapon(), power = pick.moveset.includes("pick") ? pick.tier : 0;
    const offer = dig.look(P, P.y + eyeStature - 0.13, [Math.sin(camYaw) * cp, -Math.sin(pitch), Math.cos(camYaw) * cp], pitch, power);
    if (!working && dig.under(P)) {
      const lamp = dig.lampNear(P);
      if (lamp && P.action === "none") {
        prompt = "Take the lamp down";
        promptAct = () => dig.unhang(lamp);
        return;
      }
      for (const drop of terrainPickups.nearby(P.x, P.z, undefined, P.y)) {
        if (drop.zone !== P.zone || Math.hypot(drop.x - P.x, drop.z - P.z) > 1.1 || !roomFor(items, drop.def)) continue;
        // a heap there is no room for never stands between the pick and the rock
        if (item(drop.def).kind === "mat" && !dig.heapFits(drop.def, drop.count, packLoad(items), LOAD_LIMIT)) continue;
        prompt = `Pick up ${drop.count} × ${item(drop.def).name}`;
        promptAct = () => void claimTerrain(drop.id);
        return;
      }
    }
    if (!offer) return;
    prompt = offer.text;
    digPrompt = offer.can;
    digNote = offer.can ? "" : offer.barred ? "barred" : "done";
    promptAct = offer.can ? swingPick : () => { if (P.action === "none") audio.deny(); };
  }
  function swingPick() {
    if (P.action !== "none" || !digging?.target || P.stam < 3) return;
    P.stam -= 3;
    P.stamT = Math.max(P.stamT, 0.25);
    P.yaw = camYaw;
    startAction("gather", digging.swing, hitWindow("gather.mine").at);
    miningSwing = true;
    digSwing = true;
  }
  /** `working`: the buttons that keep the pick swinging and are down now, 1 the attack button and 2 the one that does what is in reach. */
  let digPrompt = false, digNote: Hud["note"] = "", digSwing = false, working = 0;
  function digs() {
    // a foe anywhere about is fought; a deer or a rabbit is only in the way when it is what the pick would hit
    const foe = (m: Mob) => { const x = m.x - P.x, z = m.z - P.z, d = Math.hypot(x, z); return m.alive && m.zone === P.zone && (m.cfg.flees ? d < 2.8 && x * Math.sin(camYaw) + z * Math.cos(camYaw) > d / 2 : d < 9); };
    if (combatT > 0 || lockOn || !mainWeapon().moveset.includes("pick") || mobs.some(foe)) return false;
    nearestInteract();
    return digPrompt;
  }
  async function changePlot(action: BuildAction, message?: string) {
    const o = online;
    if (!o?.realm.solo || !homeReady || homeBusy || P.zone !== "over" || mode !== (action.type === "upgrade" ? "bag" : "play")) return;
    homeBusy = true;
    push();
    try {
      const { plot, items: bag } = await (o.realm.backend as SoloBackend).changeHomestead(o.charId, { x: P.x, z: P.z }, action);
      if (online !== o) return;
      const tierBefore = settlementLedger(homestead).tier;
      // only what was put up or taken down: forgetting the whole field made the far meadow blink out at every piece
      const was = new Map(homestead.pieces.map((p) => [pieceKey(p), p])), is = new Map(plot.pieces.map((p) => [pieceKey(p), p]));
      const moved = [...plot.pieces.filter((p) => !was.has(pieceKey(p))), ...homestead.pieces.filter((p) => !is.has(pieceKey(p)))].map(piecePoint);
      homestead = plot;
      homeView?.refresh(plot, true);
      digging?.built();
      for (const { x, z } of moved) field.changed(x - 3, z - 3, x + 3, z + 3);
      setItems(bag);
      audio.craft();
      if (message) say(message);
      const rise = tierRiseLine(tierBefore, settlementLedger(plot).tier);
      if (rise) say(rise);
    } catch (error) {
      if (online === o) netError(error);
    } finally {
      if (online === o) { homeBusy = false; push(); }
    }
  }

  function updateBuild() {
    if (building && (mode !== "play" || P.zone !== "over")) building = false;
    if (!building || !homeView) {
      homeView?.preview(null, false);
      return;
    }
    if (atEye) camera.updateMatrixWorld();
    const aim = homeView.aim(camera, buildAim ?? homeNdc, removing, atEye);
    // at eye level a piece 3 m off fills the view, so looking out past reach holds the ghost further away
    const ahead = buildReach || (atEye ? 4.6 : 3.1);
    const fallback = { x: P.x + Math.sin(camYaw) * ahead, z: P.z + Math.cos(camYaw) * ahead };
    const at = aim && !buildReach && (buildAim || Math.hypot(aim.point.x - P.x, aim.point.z - P.z) <= PLOT.reach) ? aim.point : fallback;
    const snapped = snapPiece(buildKind, at.x, at.z, buildTurn);
    const candidate = removing ? aim?.piece ?? [...piecesNear(homestead, null, at, 1.35)].reverse()[0] : snapped;
    buildPiece = candidate ?? null;
    buildIssue = !candidate ? "Aim at a piece to salvage." : "";
    if (candidate) {
      const loc = piecePoint(candidate);
      if (Math.hypot(P.x - loc.x, P.z - loc.z) > PLOT.reach) buildIssue = "Move closer to that snap point.";
      else if (removing) buildIssue = removalIssue(homestead, candidate) ?? "";
      else {
        buildIssue = placementIssue(homestead, candidate, (id) => countOf(items, id)) ?? "";
        if (!buildIssue) buildIssue = terrainIssue(candidate.kind, loc, candidate.turn, (x, z) => excavatedFloor(x, z, Infinity)) ?? "";
        if (!buildIssue && digging?.active && [loc, ...footprintPoints(candidate)].some((p) => digging!.field.floor(p.x, groundAt(p.x, p.z), p.z) < groundAt(p.x, p.z) - 0.3))
          buildIssue = "The ground here has been dug away.";
        if (!buildIssue && world && (world.col.hit(loc.x, loc.z, 0.3) || footprintPoints(candidate).some((p) => world!.col.hit(p.x, p.z, 0.05, "homestead"))))
          buildIssue = "Something is in the way.";
        if (!buildIssue && atEye) {
          const seen = buildSeen.set(loc.x, groundAt(loc.x, loc.z) + (isWall(candidate.kind) ? 1.2 : 0.1), loc.z).project(camera);
          if (seen.z > 1 || Math.abs(seen.x) > 1 || Math.abs(seen.y) > 1) buildIssue = "Look down to see where it goes.";
        }
        if (!buildIssue) {
          const spot = `${candidate.kind}:${loc.x}:${loc.z}:${candidate.turn}`;
          if (buildSite.spot !== spot) buildSite = { spot, issue: siteIssue(candidate, (x, z) => groundAt(x, z)) ?? "" };
          buildIssue = buildSite.issue;
        }
        if (!buildIssue && BUILD[candidate.kind].collision?.length) {
          const yaw = candidate.turn * Math.PI / 2;
          const dx = P.x - loc.x, dz = P.z - loc.z;
          const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
          if (BUILD[candidate.kind].collision!.some(([x, z, w, d]) => Math.abs(lx - x) < w / 2 + 0.43 && Math.abs(lz - z) < d / 2 + 0.43))
            buildIssue = "Step away from that piece.";
        }
      }
    }
    homeView.preview(candidate ?? null, !buildIssue, removing);
  }

  function build(command: Parameters<GameApi["build"]>[0], kind?: PieceKind) {
    if (command === "closeChest") { chestKey = null; push(); return; }
    if (mode !== "play" || P.dead) return;
    if (command === "toggle") {
      if (!homeReady) { say("Homesteads are personal to Single Player and do not sync to online realms."); return; }
      if (!building && P.zone !== "over") { say("Build in the open world, within reach."); return; }
      building = !building;
      buildAim = null;
      buildReach = 0;
      if (building && view.first) buildTurn = facingTurn(camYaw);
      removing = false;
      chestKey = null;
      P.holding = P.blocking = false;
    }
    if (building) {
      if (kind && BUILD[kind]) { buildKind = kind; removing = false; }
      if (command === "rotate") buildTurn = (buildTurn + 1) % 4;
      if (command === "removal") removing = !removing;
      if (command === "farther" || command === "nearer") buildReach = Math.max(1.5, Math.min(PLOT.reach, (buildReach || 3) + (command === "farther" ? 0.75 : -0.75)));
      if ((command === "next" || command === "previous") && !kind) {
        const known = new Set(knownPieces());
        const kinds = pieceKinds().filter((k) => known.has(k) || k === buildKind); // the picker's own list
        buildKind = kinds[(kinds.indexOf(buildKind) + kinds.length + (command === "next" ? 1 : -1)) % kinds.length];
        removing = false;
      }
      updateBuild();
      if (command === "place" && buildPiece && !buildIssue) {
        if (removing) void changePlot({ type: "remove", key: pieceKey(buildPiece) }, "Piece salvaged. Half of each cost returned, rounded down.");
        else void changePlot({ type: "place", piece: buildPiece, terrain: terrainSamples(buildPiece.kind, piecePoint(buildPiece), buildPiece.turn, (x, z) => excavatedFloor(x, z, Infinity)) }, BUILD[buildPiece.kind].name + " placed.");
      }
    } else homeView?.preview(null, false);
    push();
  }

  function loot(list: [string, number][]) {
    let left = 0;
    for (const [id, n] of list) {
      const got = Math.min(n, roomFor(items, id));
      left += n - got;
      if (got <= 0) continue;
      items = addItem(items, id, got, uid);
      floater(`+${got} ${item(id).name}`, P.x, P.y + 2.1, P.z, "heal");
    }
    healLeft(left);
    push();
  }

  function gather(n: NodeDef) {
    if (n.seam) {
      if (online?.mining !== true) {
        loadMining();
        say(online?.mining === false ? "Mining is available in Single Player until this realm is updated." : "Checking whether this realm supports mining.");
        return;
      }
      if (P.action !== "none" || miningBusy || nodeLeft(n) <= 0) return;
      if (!view.first && !seamInFront(n.x - P.x, n.z - P.z, camYaw)) return;
      const pick = mainWeapon();
      if (!pick.moveset.includes("pick") || !seamDamage(n.kind, pick.tier)) {
        audio.deny();
        say(`Equip ${pickFor(n.tier) ?? `a tier ${n.tier} pick`} or better to split ${item(n.item).name.toLowerCase()}.`);
        return;
      }
      P.yaw = Math.atan2(n.x - P.x, n.z - P.z);
      startAction("gather", 0.7, hitWindow("gather.mine").at);
      miningSwing = true;
      pendingGather = n;
      return;
    }
    if (P.action !== "none" && P.action !== "gather") return;
    if (n.growTree && (P.action !== "none" || chopping)) return;
    const tier = n.tier >= 2 ? (nodeTool(n) === "axe" ? axeTier() : toolTier()) : 9;
    const why = canMine(n.tier, n.seal, tier, seals);
    if (why) {
      audio.deny();
      if (why === "sealed") openTalkLines("", "", ["The vein rings too green. A seal still holds this iron. Something must answer for it first."]);
      else if (nodeTool(n) === "axe") say(n.tier >= 4 ? "Ironwood. It wants an Iron Axe or better." : "Seasoned oak wants an axe. Make a Stone Hatchet at the workbench.");
      else say(n.tier >= 4 ? "Iron. No pick you own will bite it." : "Copper wants a pick. Craft a Stone Pick at the workbench.");
      return;
    }
    P.yaw = Math.atan2(n.x - P.x, n.z - P.z);
    startAction("gather", n.growTree ? chopSeconds(items) : 0.62 * (1 - marks.forage), hitWindow("gather.mine").at);
    pendingGather = n;
  }
  let pendingGather: NodeDef | null = null;
  let pendingExcavation: Block | null = null;
  function exitExcavation() {
    if (P.action !== "none" || !world?.terrain.excavation?.field.belowSurface(P.x, P.y, P.z)) return;
    const at = world.col.resolve(STARTER_EXIT.x, STARTER_EXIT.z, 0.42);
    P.x = at.x;
    P.z = at.z;
    P.y = groundAt(P.x, P.z);
    P.vx = P.vz = P.kx = P.kz = 0;
    snapCam();
    void heartbeat();
  }
  let earth: Earth = { revision: 0, soil: 0, stoneCells: [] };
  let work: Work = "Backfill", fill: Fill = "Soil", turn = 0;
  let workOpen = false, earthBusy = false;
  let selected: number[] | null = null;
  let protectedCut: ProtectedVolumeCheck = () => true;

  function earthPlan(intent: Intent) {
    const area = world;
    const field = area?.terrain.excavation?.field;
    if (!area || !field || !online?.realm.solo || !homeReady || building || riding || mode !== "play" || P.zone !== "over")
      return "Earthworks unavailable.";
    const pick = mainWeapon();
    return planEarth({ field, earth, stones: countOf(items, "mat_stone"), room: LOAD_LIMIT - packLoad(items),
      pick: pick.moveset.includes("pick") && !!seamDamage("stone", pick.tier),
      check: (block, cutting) => {
        const v = field.volume(block);
        if (field.protectedVolume(v) || protectedCut(v)) return "Protected ground.";
        const x = v.min[0] + 1, z = v.min[2] + 1;
        const touches = (a: { x: number; z: number }, r: number) =>
          Math.abs(a.x - x) < 1 + r && Math.abs(a.z - z) < 1 + r;
        if (Math.hypot(x - P.x, z - P.z) > 5 || Math.abs(v.max[1] - P.y) > 4.5) return "Out of reach.";
        if (area.inRiver(x, z)) return "Keep the waterway clear.";
        if ((!cutting || !("cut" in intent)) && touches(P, 0.42)) return "Step off the marked cell.";
        if (area.col.occupiesCell(x, z)) return "Occupied by a solid object.";
        if (homestead.pieces.some(p => touches(piecePoint(p), 1)) ||
            mobs.some(m => m.zone === "over" && m.alive && touches(m, m.cfg.radius)) ||
            npcs.some(n => n.zone === "over" && touches(n, 0.45))) return "That cell is occupied.";
        if (area.nodes.some(n => touches(n, 0.25))) return "Occupied by a resource.";
        return null;
      },
    }, intent);
  }

  function earthIntent(): Exclude<Intent, { cut: Block }> {
    const cells = footprint(P.x, P.z, camYaw, work, turn);
    if (selected) {
      const [x, z] = cells[0];
      for (const c of cells) { c[0] += selected[0] - x; c[1] += selected[1] - z; }
    }
    return { cells, work, fill };
  }

  function earthHud() {
    const field = world?.terrain.excavation?.field;
    if (!field || !online?.realm.solo || !homeReady || riding || building || P.zone !== "over" || mode !== "play" ||
        P.x < field.patch.minX - 3 || P.x > field.patch.maxX + 3 || P.z < field.patch.minZ - 3 || P.z > field.patch.maxZ + 3)
      return null;
    const intent = earthIntent();
    const plan = workOpen ? earthPlan(intent) : "";
    const cells = [];
    const removed = field.snapshot();
    for (let j = 2; j >= -2; j--) for (let i = -2; i <= 2; i++) {
      const x = Math.floor(P.x / 2) + i, z = Math.floor(P.z / 2) + j;
      const depth = removed.filter(b => b[0] === x && b[1] === z).length;
      cells.push({ x, z, depth, actor: !i && !j, index: intent.cells.findIndex(c => c[0] === x && c[1] === z) });
    }
    const change = typeof plan === "string" ? 0 : plan.earth.soil - earth.soil;
    return { cells, work, fill, turn, open: workOpen, busy: earthBusy, soil: earth.soil, stones: countOf(items, "mat_stone"),
      revision: earth.revision, valid: typeof plan !== "string", status: typeof plan === "string" ? plan :
        (change > 0 || plan.stoneDelta > 0 ? "Recover " : "Use ") +
        [change && Math.abs(change) + " soil", plan.stoneDelta && Math.abs(plan.stoneDelta) + " stone"].filter(Boolean).join(" · ") };
  }

  function earthCommand(command: string, x?: number, z?: number) {
    if (earthBusy || !earthHud()) return;
    if (command === "toggle") { workOpen = !workOpen; selected = null; }
    else if (command === "rotate") turn = (turn + 1) % 4;
    else if (command === "material") fill = fill === "Soil" ? "Stone" : "Soil";
    else if (command === "select" && x !== undefined && z !== undefined) selected = [x, z];
    else if (command === "Backfill" || command === "Flatten" || command === "Terrace") work = command;
    else if (command === "apply" && workOpen && x === earth.revision && P.action === "none")
      void applyEarth(earthIntent());
    push();
  }

  async function applyEarth(intent: Intent) {
    const session = online, excavation = world?.terrain.excavation;
    if (earthBusy || !session?.realm.solo || !excavation) return;
    const issue = earthPlan(intent);
    if (typeof issue === "string") { say(issue); return; }
    earthBusy = true;
    try {
      const result = await (session.realm.backend as SoloBackend).commitEarth(session.worldId, session.charId,
        () => online === session ? earthPlan(intent) : "Session changed.");
      if (online !== session) return;
      earth = result.change.earth;
      excavation.field.restore(result.change.removed);
      excavation.rebuild();
      for (const [i, j] of "cut" in intent ? [intent.cut] : intent.cells) field.changed(i * BLOCK_WIDTH - 1, j * BLOCK_WIDTH - 1, (i + 1) * BLOCK_WIDTH + 1, (j + 1) * BLOCK_WIDTH + 1);
      if (result.change.stoneDelta) setItems(result.items);
      audio.thud();
      if (!("cut" in intent)) say(intent.work + " complete.");
    } catch (error) {
      if (online === session) netError(error);
    } finally {
      if (online === session) { earthBusy = false; push(); }
    }
  }
  let chopping = false;

  function seamLabel(n: SeamNode) {
    const label = item(n.item).name;
    if (online?.mining === false) return `${label} · Single Player mining`;
    if (online?.mining !== true) return `${label} · Check mining support`;
    const left = nodeLeft(n);
    if (!left) return null;
    const w = mainWeapon();
    if (!w.moveset.includes("pick") || !seamDamage(n.kind, w.tier)) return `${label} · Equip ${pickFor(n.tier) ?? `tier ${n.tier} pick`}`;
    return `Mine ${label} · ${n.max - left}/${n.max}`;
  }

  function strikeSeam(n: SeamNode) {
    const o = online;
    if (o?.mining !== true || miningBusy || n.seam.zone !== P.zone || Math.hypot(n.x - P.x, n.z - P.z) > SEAM_REACH + 0.2) return;
    const key = strikeIds.get(n.id) ?? crypto.randomUUID();
    strikeIds.set(n.id, key);
    miningBusy = true;
    audio.gather(n.item, nodeAt(n));
    const d = Math.max(0.01, Math.hypot(n.x - P.x, n.z - P.z));
    const x = n.x + (P.x - n.x) * 0.8 / d, z = n.z + (P.z - n.z) * 0.8 / d;
    dust.burst(16, x, n.y + 0.9, z, 4, ORES[n.kind].color, 0.65, 0.16, { up: 2.8, grav: 10 });
    sparks.burst(9, x, n.y + 0.9, z, 4, 0xffe0b0, 0.28, 0.11, { up: 2 });
    shake = Math.max(shake, 0.11);
    heartbeat().then(() => {
      if (online !== o) return;
      return rpc<{ items: StackJson[]; drops: [string, number][]; node: MiningNodeJson; now: string }>("vm_mine", { p_node: n.id, p_strike: key });
    }).then((r) => {
      if (!r || online !== o) return;
      strikeIds.delete(n.id);
      rememberSeam(r.node, r.now);
      setItems(r.items);
      if (r.node.left <= 0) terrainPickups.refresh();
      if (!r.drops.length) return;
      audio.pickup();
      audio.spent(n.item, nodeAt(n)); // AUDIO-02: the seam gives way
      dust.burst(26, x, n.y + 0.8, z, 5, ORES[n.kind].color, 0.85, 0.2, { up: 3.8, grav: 9 });
      const drops = r.drops.map(([id, count]) => `+${count} ${item(id).name}`).join(" · ");
      floater(drops, n.x, n.y + 1.65, n.z, "heal");
      say(drops + " · Seam depleted");
      if (P.zone === "over") secondBell?.struck(n.x, n.z);
    }).catch((e: Error) => {
      if (online !== o) return;
      if (miningMissing(e)) {
        o.mining = false;
        strikeIds.delete(n.id);
        say("Mining is available in Single Player until this realm is updated.");
      } else netError(e);
    }).finally(() => { if (online === o) miningBusy = false; });
  }

  function finishGather(n: NodeDef) {
    if (n.seam) return strikeSeam(n);
    const st = nodeState.get(n.id) ?? { left: n.max, regrow: 0 };
    if (st.left <= 0) return;
    audio.gather(n.item, nodeAt(n));
    // what the Trail-Counted mark counts
    codex.ga = (codex.ga ?? 0) + 1;
    checkDeeds();
    const col = n.kind === "wood" ? 0x8a6a48 : n.kind === "fibre" ? 0x9aa05a : n.kind === "copper" ? 0xc07a42 : n.kind === "iron" ? 0x8a9098 : 0x9a948a;
    dust.burst(12, n.x, n.y + 0.5, n.z, 3, col, 0.7, 0.16, { up: 2, grav: 8 });
    if (n.kind !== "wood" && n.kind !== "fibre") sparks.burst(6, n.x, n.y + 0.5, n.z, 4, 0xffe0b0, 0.3, 0.12, { up: 2 });
    if (!n.growTree) n.mesh.scale.setScalar(0.92);
    if (online) {
      // the server owns the node and the reward; the world sees the node shrink
      if (n.growTree) chopping = true;
      // MARKS-02: the realm counts the gather itself; until it answers, it is counted here as well
      if (realmMarks?.gathers !== undefined) realmMarks.gathers++;
      const o = online;
      const zone = P.zone;
      heartbeat().then(() => {
        if (online !== o || P.zone !== zone) return;
        return rpc<{ items: StackJson[]; item: string; got?: number; node: { id: string; left: number; regrow_at: string }; now: string }>("vm_gather", { p_node: n.id });
      })
        .then((r) => {
          if (!r || online !== o) return;
          if (BENCH && n.growTree) console.debug("[vm_gather]", JSON.stringify({ node: r.node, item: r.item, now: r.now }));
          // the realm counts a gather it granted once told of it; it checks the grant itself
          if (online === o && realmMarks?.gathers !== undefined) markNote("gather");
          setItems(r.items);
          const rg = Math.max(0, (Date.parse(r.node.regrow_at) - Date.parse(r.now)) / 1000);
          nodeState.set(n.id, { left: r.node.left, regrow: rg });
          online?.room.event({ k: "node", id: n.id, l: r.node.left, rg: Math.round(rg) });
          const label = item(r.item).name;
          if (P.zone === "over" && answers(n.kind, false)) secondBell?.struck(n.x, n.z);
          if (r.got === 0) {
            terrainPickups.refresh();
            floater(`${label} dropped on the ground`, n.x, n.y + 1.4, n.z, "heal");
          } else floater(`+1 ${label}`, n.x, n.y + (atEye && !n.growTree ? 0 : 1.4), n.z, "heal");
          if (r.node.left <= 0) {
            say(item(r.item).name + " · the node is spent for now");
            audio.spent(n.item, nodeAt(n)); // AUDIO-02
          }
          if (!hasEdge() && countOf(items, "mat_flint") >= 2 && countOf(items, "mat_wood") >= 1) say("Enough for a knife. Open the bag → Craft.");
        })
        .catch((e: Error) => {
          if (BENCH && n.growTree) console.debug("[vm_gather]", JSON.stringify({ id: n.id, error: e.message }));
          if (online === o && realmMarks?.gathers) realmMarks.gathers--;
          if (/spent/.test(e.message)) {
            nodeState.set(n.id, { left: 0, regrow: 75 });
            say("Someone got there first. The node is spent for now.");
          } else if (!/too fast/.test(e.message)) netError(e);
        })
        .finally(() => { if (n.growTree) chopping = false; });
      return;
    }
    st.left -= 1;
    st.regrow = 75;
    nodeState.set(n.id, st);
    items = addItem(items, n.item, 1, uid);
    floater(`+1 ${item(n.item).name}`, n.x, n.y + 1.4, n.z, "heal");
    if (st.left <= 0) {
      say(item(n.item).name + " · the node is spent for now");
      audio.spent(n.item, nodeAt(n)); // AUDIO-02
    }
    if (!hasEdge() && countOf(items, "mat_flint") >= 2 && countOf(items, "mat_wood") >= 1) say("Enough for a knife. Open the bag → Craft.");
    push();
  }

  // ------------------------------------------------------------ talking
  function openTalkLines(nm: string, role: string, lines: string[], end?: () => void, trades = false, choices: { i: number; text: string }[] = []) {
    talkQueue = [...lines];
    talkChoices = choices;
    if (!choices.length) dlg = null;
    talk = { name: nm, role, text: talkQueue.shift() ?? "", more: talkQueue.length > 0, trades: trades && !talkQueue.length ? tradeList() : [], shop: talkShop, choices: talkQueue.length ? [] : choices };
    talkTrades = trades;
    onTalkEnd = end ?? null;
    mode = "talk";
    audio.ui();
    push();
  }
  function tradeList() {
    return TRADES.map((t) => ({ id: t.id, label: t.label, ok: t.give.every((g) => countOf(items, g.id) >= g.n) }));
  }
  function advanceTalk() {
    if (!talk) return;
    if (talkQueue.length) {
      talk = { ...talk, text: talkQueue.shift()!, more: talkQueue.length > 0, trades: talkTrades && !talkQueue.length ? tradeList() : [], shop: talkShop, choices: talkQueue.length ? [] : talkChoices };
      audio.ui();
      push();
      return;
    }
    // a conversation waiting on the player's reply does not close on a tap
    if (talkChoices.length) return;
    closeTalk();
  }
  function closeTalk() {
    talkChoices = [];
    dlg = null;
    talk = null;
    if (talkNpc) talkNpc.talkT = 0.5;
    talkNpc = null;
    mode = "play";
    const cb = onTalkEnd;
    onTalkEnd = null;
    cb?.();
    push();
  }

  let talkShop: string | null = null;
  // ------------------------------------------------------------ NPC-03: conversations with replies
  let talkChoices: { i: number; text: string }[] = [];
  let dlg: { g: Graph; node: string; name: string; role: string } | null = null;
  const dlgSaid = (m: string) => (codex.dl ?? []).includes(m);
  const dlgCtx = (): DialogueCtx => ({
    flag: (f) => (f === "night_foes" ? nightHere() : false) || !!(flags as Record<string, boolean>)[f] || !!worldFlags[f],
    said: dlgSaid,
    questDone: (id) => isDone(quests, id),
    questActive: (id) => isActive(quests, id),
    night: isNightHour(hour),
    count: (i) => countOf(items, i),
    kills: (k) => codex.k[k] ?? 0,
    level,
  });
  function talkEffect(e: TalkEffect | undefined) {
    if (!e) return;
    // a gift is given once: when every memory it carries is already held, it has been given
    const fresh = !e.remember?.length || !e.remember.every(dlgSaid);
    if (e.remember?.length) {
      codex.dl = [...new Set([...(codex.dl ?? []), ...e.remember])];
      saveCodex(codexId, codex);
    }
    if (e.give?.length && fresh) {
      grant(e.give);
      audio.reward();
    }
    if (e.take?.length && fresh) for (const [id, n] of e.take) {
      const next = consume(items, id, n);
      if (next) items = next;
    }
    if (e.note) say(e.note);
  }
  function dlgNode(id: string, prefix: string[] = [], trades = false) {
    const d = dlg;
    if (!d) return;
    const s = showNode(d.g, id, dlgCtx());
    if (!s) return closeTalk();
    d.node = id;
    talkEffect(s.effect);
    openTalkLines(d.name, d.role, [...prefix, ...s.lines], undefined, trades, s.choices);
    dlg = d;
  }
  function chooseReply(i: number) {
    const d = dlg;
    if (!d || !talk || talkQueue.length) return;
    const r = chooseNode(d.g, d.node, i, dlgCtx());
    if (!r) return;
    talkEffect(r.effect);
    audio.ui();
    if (r.to) dlgNode(r.to);
    else {
      talkChoices = [];
      advanceTalk();
    }
  }
  function openDialogue(npc: Npc, g: Graph, prefix: string[], trades: boolean) {
    const start = startOf(g, dlgCtx());
    if (!start) return false;
    dlg = { g, node: start, name: npc.def.name, role: npc.def.role };
    dlgNode(start, prefix, trades);
    return true;
  }

  function talkTo(npc: Npc) {
    talkNpc = npc;
    npc.talkT = 999;
    const id = npc.def.id;
    const keeps = SHOPS.find((sh) => sh.keeper === id && sh.zone === npc.zone);
    talkShop = keeps ? keeps.id : null;
    // quests first: an offer, or a step that is about this NPC
    const biz = online ? npcBusiness(quests, id, level, questCtx()) : null;
    if (biz?.kind === "offer") {
      const q = biz.quest;
      const warn = levelWarning(q, level);
      openTalkLines(npc.def.name, npc.def.role, warn ? [...q.offer, warn] : q.offer, () =>
        questCall(q.id, "start", false, () => {
          const at = carriesOn(q, npc.zone);
          if (at !== null) carryOn = { npc, quest: q.id, step: at, until: performance.now() + 8000 };
        }),
      );
      return;
    }
    if (biz?.kind === "step") {
      const q = biz.quest;
      const step = biz.step;
      if (biz.ready) {
        const lines = step.lines?.length ? step.lines : step.k === "give" ? [`You hand over ${step.n ?? 1} ${item(step.item!.split("|")[0]).name}.`] : [];
        const after = () =>
          questCall(q.id, "step", false, (r) => {
            if (r.done && q.thanks.length) openTalkLines(npc.def.name, npc.def.role, q.thanks);
          });
        if (lines.length) openTalkLines(npc.def.name, npc.def.role, lines, after);
        else {
          after();
          talkNpc = null;
          npc.talkT = 0.5;
        }
        return;
      }
      if (step.k === "give") {
        const have = step.item!.split("|").reduce((n, x) => Math.max(n, countOf(items, x)), 0);
        openTalkLines(npc.def.name, npc.def.role, [`${step.text}. You have ${have} of ${step.n ?? 1}.`]);
        return;
      }
    }
    // NPC-03: someone with a conversation of their own speaks it, opening with a remark about the hour or the sky
    const graph = DIALOGUES[id];
    if (graph) {
      const r2 = ambientRemark(talkMem, id, { hour, weather: wxLabel, hurt: P.hp < P.maxHp / 3, roofed: !!WX_LAND[P.zone] || !!dun });
      if (openDialogue(npc, graph, r2 ? [r2] : [], id === "corrin")) return;
    }
    const L = MORE_LINES;
    // NPC-02: a villager works through their lines before repeating one, and never says the same one twice running
    const pick = (a: string[]) => [nextLine(talkMem, id, a)];
    let lines: string[];
    let end: (() => void) | undefined;
    let trades = false;
    if (id === "tanic") {
      if (!flags.talked) {
        lines = L.tanicHello;
        end = () => {
          flags.talked = true;
          charFlag("talked");
          audio.quest();
          say("New task: gather flint and wood");
        };
      } else if (hasEdge() && !flags.ember) {
        lines = [...L.tanicKnife, "Tanic presses a warm coal into your palm. Ember. It spends a little breath, and it burns what is made of cloth and wax.", ...L.tanicAfter];
        end = () => {
          flags.ember = true;
          charFlag("ember");
          P.maxMana = 30;
          P.mana = 30;
          audio.reward();
          say("Learned Ember · tap the flame button");
        };
      } else if (flags.cookie) lines = L.tanicCookie;
      else if (flags.ember) lines = L.tanicAfter;
      else lines = [L.tanicHello[2]];
    } else if (id === "mara") lines = pick(L.mara);
    else if (id === "penn") lines = pick(L.penn);
    else if (id === "bramble") lines = pick(L.bramble);
    else if (id === "sera") lines = L.sera;
    else if (id === "corrin") {
      lines = pick(L.corrin);
      trades = true;
    } else if (id.startsWith("child")) lines = flags.cookie ? L.childAfter : L.child;
    else if (id === WIFE.id) {
      lines = wifeLines(codex.sb, cookieDown());
      end = () => liveBeat("bowl");
    }
    else if (id === "hale") lines = flags.gate ? L.haleOpen : L.haleShut;
    else if (id.startsWith("guard")) lines = flags.gate ? L.guardOpen : pick(L.guard);
    else if (id === "bran") {
      if (isDone(quests, "q_ashen_truth")) lines = ["Voss has it now. The watch is posted, and the bell comes down. I hope she forgives me."];
      else if (isDone(quests, "q_ashen_mercy")) lines = ["She rang it once, properly, and then it was quiet. She's coming home. That's worth more than the cart."];
      else if (isActive(quests, "q_ashen_truth")) lines = ["You told Voss, then. The watch will be posted soon. I hope we did right."];
      else if (isActive(quests, "q_ashen_mercy")) lines = ["Merren's waiting at the chapel. Three rotcap, and she'll ring it once. Go on."];
      else if (isDone(quests, "q_ashen")) lines = ["Well? Voss, or the bell? I'll stand by either, but choose soon — the drowned don't wait on us."];
      else lines = pick(npc.def.lines!);
    } else if (id === "merren") {
      if (isDone(quests, "q_ashen_mercy")) lines = ["The chapel is quiet now. Anselm rests, and so do I. Thank you for standing with me."];
      else if (isActive(quests, "q_ashen_mercy")) lines = ["Three rotcap, for the candles. Then we ring it once, and I go home."];
      else if (isDone(quests, "q_ashen_truth")) lines = ["The bell comes down, then. Voss's men, Voss's law. I kept the candles lit as long as I could."];
      else lines = pick(npc.def.lines!);
    }
    else if (npc.def.after && (worldFlags[npc.def.after.flag] || (flags as Record<string, boolean>)[npc.def.after.flag])) lines = pick(npc.def.after.lines);
    else if (npc.def.lines?.length) lines = pick(npc.def.lines);
    else lines = pick(L.villager);
    // NPC-03: Hearthfen's people have news of the latest boss you put down, once each
    const news = !end ? latestBossNews(id, (f) => !!worldFlags[f] || !!(flags as Record<string, boolean>)[f]) : null;
    if (news && firstTime(talkMem, id, "boss", news.flag)) lines = [news.line, ...lines];
    // people notice what the March has made of you, once per change
    if (!end && lines.length === 1) {
      const r = remark(marksView({ c: markCodex(), deaths }));
      const held = mainWeapon().id;
      const trophy = id !== "tanic" && !id.startsWith("child") ? TROPHY_REMARKS[held] : undefined;
      let r2: string | null;
      if (r && remarked[id] !== r.key) {
        remarked[id] = r.key;
        lines = [r.line, ...lines];
      } else if (trophy && firstTime(talkMem, id, "trophy", held)) {
        // NPC-03: or they notice a boss's weapon in your hand
        lines = [speakerPick(id, trophy), ...lines];
      } else if ((r2 = ambientRemark(talkMem, id, { hour, weather: wxLabel, hurt: P.hp < P.maxHp / 3, roofed: !!WX_LAND[P.zone] || !!dun }))) {
        // NPC-02: or they say something about the hour, the sky or the state of you, once per change
        lines = [r2, ...lines];
      } else if (!gossiped.has(id)) {
        // otherwise they pass on one rumour of a hidden place, kept in the Journal
        const rid = nextRumour(P.zone, codex.r, placeFound);
        if (rid) {
          gossiped.add(id);
          codex.r.push(rid);
          saveCodex(codexId, codex);
          lines = [...lines, RUMOURS[rid].line];
          end = () => say("Rumour noted · Journal → Places");
        }
      }
    }
    openTalkLines(npc.def.name, npc.def.role, lines, end, trades);
  }

  // ------------------------------------------------------------ transitions
  function fadeThen(cb: () => void) {
    fadeTarget = 1;
    fadeCb = cb;
  }

  /** The hour jumps to `h`, or another land's sky begins. Behind a black screen the light cuts to it; in view it eases. */
  function cutClock(h = hour) {
    hour = h;
    if (fade < 1) return;
    lightCut = true;
    if (fadeHold === 0) fadeHold = 1; // a wait already counting, or run out (-1), keeps its own limit: two waits never add up
  }

  function restAtShrine(id: string, x: number, z: number) {
    const sh = SHRINES.find((s) => s.id === id);
    if (!sh) return;
    const first = !discovered.has(id);
    discovered.add(id);
    checkDeeds();
    lastShrine = id;
    if (id === "forest") {
      if (online && !flags.shrine) memberFlag("shrine");
      flags.shrine = true;
      respawnShrine = true;
    }
    if (first) void heartbeat().then(() => memberFlag("sh_" + id));
    if (online) {
      const o = online;
      void heartbeat()
        .then(() => rpc<{ hp: number }>("vm_shrine_rest", { p_shrine: id }))
        .then((r) => {
          if (online === o) P.hp = Math.min(P.maxHp, r.hp);
        })
        .catch(netError);
    }
    P.hp = P.maxHp;
    P.mana = P.maxMana;
    P.stam = P.maxStam;
    sparks.burst(30, x, groundAt(x, z) + 1.2, z, 2, 0xffd28a, 1.2, 0.2, { up: 1.5, grav: -0.5 });
    audio.bell(0.12, 523);
    if (first) {
      showBanner(sh.name, "Shrine found · you will wake here, and travel between shrines you know");
      if (id === "forest") openTalkLines("Ruined shrine", "Giant Forest", MORE_LINES.shrine);
    } else openMap(id);
  }

  function openMap(here: string | null) {
    if (mode !== "play" && mode !== "talk") return;
    surveyHere();
    talk = null;
    mapHere = here;
    waystoneNote = "";
    mode = "map";
    audio.ui();
    push();
  }

  function mapView(): Hud["map"] {
    const waystones = homeTravelEnabled && online?.realm.solo ? [...SHRINES, HOME] : SHRINES;
    return {
      here: mapHere,
      shrines: waystones.map((sh) => ({ id: sh.id, name: sh.name, zone: sh.zone, zoneName: ZONES[sh.zone].name, known: sh.id === HOME.id || discovered.has(sh.id), here: sh.id === mapHere })),
      chart: chart(),
    };
  }

  function chart(): Chart {
    const obj = objective();
    const land = obj.at ? wayLand.get(obj.at) : undefined;
    const now = performance.now();
    const allies = online ? [...online.remotes.values()].filter((r) => r.live(now)).map((r) => ({ name: r.name, zone: r.state.zone, x: r.state.x, z: r.state.z })) : [];
    const places = [
      ...npcs.filter((n) => n.zone === P.zone).map((n) => ({ k: "npc" as const, x: n.x, z: n.z, label: n.def.name })),
      ...SHOPS.filter((s) => s.zone === P.zone).map((s) => ({ k: "shop" as const, ...toWorld(s.zone, s.x, s.z), label: s.name })),
    ];
    return chartOf({
      zone: P.zone,
      me: { x: P.x, z: P.z, yaw: P.yaw },
      shrines: discovered,
      visited: codex.z,
      survey: codex.survey?.[P.zone],
      surveys: codex.survey,
      finds: codex.fd,
      places,
      objective: obj.at ? { x: obj.at.x, z: obj.at.z, text: obj.text, land } : null,
      allies,
    });
  }

  /** Fast travel: the server checks you stand at a shrine you know and moves you to another. */
  function fastTravel(id: string) {
    const o = online;
    if (homeTravelEnabled && o?.realm.solo && mapHere && id !== mapHere && (mapHere === HOME.id || id === HOME.id)) {
      const sh = SHRINES.find((s) => s.id === id && discovered.has(id));
      if (id === HOME.id) void moveByWaystone(HOME.zone, { x: HOME.x, z: HOME.z + 1.5 });
      else if (sh) {
        const at = toWorld(sh.zone, sh.x, sh.z + 1.5);
        void moveByWaystone(sh.zone, at, sh.id);
      }
      return;
    }
    if (!o || !mapHere || id === mapHere || !discovered.has(id)) return;
    mode = "play";
    push();
    heartbeat()
      .then(() => rpc<{ zone: ZoneId; x: number; z: number }>("vm_travel", { p_shrine: id }))
      .then(async (r) => {
        if (online !== o) return;
        if (!(await loadTravelZone(r.zone))) return say("That road is not open yet.");
        fadeThen(() => {
          const from = P.zone;
          setZone(r.zone);
          P.x = r.x;
          P.z = r.z;
          P.y = groundAt(P.x, P.z);
          P.kx = P.kz = P.vx = P.vz = 0;
          snapCam();
          lastShrine = id;
          arrived(from, r.zone);
          void heartbeat();
        });
      })
      .catch(netError);
  }

  function recallSafe(): boolean {
    const pursued = mobs.some((m) => m.zone === P.zone && m.alive && m.aggro &&
      m.state !== "return" && m.state !== "flee" && Math.hypot(m.x - P.x, m.z - P.z) < m.cfg.leash);
    return mayRecall(combatT, pursued, !!zoneBoss()?.fighting);
  }

  function waystoneRefusal(message: string) {
    waystoneNote = message;
    push();
  }

  async function moveByWaystone(zone: ZoneId, at: { x: number; z: number }, shrine?: string) {
    const o = online;
    if (!o?.realm.solo || travelling || P.dead) return;
    if (!recallSafe()) return waystoneRefusal("The Home Stone won't answer during combat.");
    if (P.action !== "none" && P.action !== "gather") return waystoneRefusal("Finish what you're doing before travelling.");
    travelling = true;
    try {
      if (!await ensureZone(zone)) return waystoneRefusal("That road is not open yet.");
      if (online !== o || P.dead) return;
      if (!recallSafe()) return waystoneRefusal("The Home Stone won't answer during combat.");
      await (o.realm.backend as SoloBackend).moveByWaystone(o.charId, o.worldId, { zone, ...at });
      if (online !== o) return;
      if (P.action === "gather") {
        pendingGather = null;
        P.action = "none";
      }
      const from = P.zone;
      setZone(zone);
      P.x = at.x;
      P.z = at.z;
      P.y = groundAt(P.x, P.z);
      P.kx = P.kz = P.vx = P.vz = 0;
      snapCam();
      if (shrine) lastShrine = shrine;
      mode = "play";
      arrived(from, zone);
      audio.bell(0.18, 523);
      say(shrine ? "The waystone brings you through." : "Home again.");
    } catch (e) {
      waystoneRefusal("The waystone couldn't move you. Try again.");
      netError(e);
    } finally {
      travelling = false;
    }
  }

  function recallHome() {
    if (!homeTravelEnabled || mode !== "bag") return;
    if (!online?.realm.solo) return say("Home Stone recall is available in Single Player only.");
    void moveByWaystone(HOME.zone, { x: HOME.x, z: HOME.z + 1.5 });
  }

  /** Shows one zone, hides the rest, and tells the room (each zone has its own runner). */
  function setZone(z: ZoneId) {
    dismount();
    P.zone = z;
    lastZonePresent.set(z, simNow());
    lockOn = null;
    lootPop.flush();
    for (const [id, b] of zones) b.root.visible = id === z;
    if (playerRig) zoneRoot(z).add(playerRig.group);
    for (const p of bolts) p.life = 0;
    for (const a of arrows) a.left = a.stick = 0;
    if (online) {
      online.room.setZone(z);
      if (online.sa) {
        // the lease is for the zone the server has us in: tell it first
        online.sa.lease.setZone(z, Date.now());
        void heartbeat();
      }
      applyRole(true);
    }
    if (mode === "play") preloadAdjacent(z);
    lightCut = true; // a waystone moves you in plain view: the picture cuts to the new land, so its light must too
    cutClock(); // arriving through the black, this land's own light and air are there at first sight
  }

  // a chapter's roads open in a shared world only once the realm carries that chapter (solo restores skip the check)
  const chapterShut = (p: PortalDef, shared = sharedNow()) => !!p.chapter && shared && questContent() < p.chapter;
  // the mine opens only once the realm is known to carry mining (a restore before the session exists trusts the save)
  const mineShut = (p: PortalDef, shared = !!online) => p.to === "mine" && shared && online?.mining !== true;
  const burgerShut = (p: PortalDef, shared = sharedNow()) => p.to === "burger" && shared;
  // the caves (data/caves.ts) are Single Player until the realm carries them (server/migrations/CAVES-01.sql)
  const caveShut = (p: PortalDef, shared = sharedNow()) => isCave(p.to) && shared;
  // a cave mouth walled with ore opens once the wall is broken (single-player codex)
  const veinShut = (p: PortalDef) => !!p.vein && !broken(codex.mg, p.vein);
  const portalOpen = (p: PortalDef, shared?: boolean) => !burgerShut(p, shared) && !mineShut(p, shared) && !chapterShut(p, shared) && !caveShut(p, shared) && !veinShut(p) && (!p.flag || !!worldFlags[p.flag]);
  const shutText = (p: PortalDef) =>
    burgerShut(p) ? "Burger Land is available in Single Player until this realm is updated." :
    caveShut(p) ? "The caves are available in Single Player until this realm is updated." :
    veinShut(p) ? "Fallen stone packed with ore seals the way. Break the ore wall with a good enough pick." :
    mineShut(p) ? "The mine is available in Single Player until this realm is updated." :
      chapterShut(p) ? "Chapter II is not open in online worlds yet. Play it in Single Player while the realm is updated." : p.shut ?? "It will not open.";
  let travelling = false;
  let shutSaidAt = 0;

  /** Through a door or along a road into the next zone. The server checks the doorway too. */
  function travel(p: PortalDef) {
    if (travelling || P.dead || waking) return;
    if (mineShut(p) && online?.mining === null) {
      loadMining();
      say("Checking whether this realm supports mining.");
      return;
    }
    if (!zones.has(p.to)) {
      if ((ZONE_BUILDERS[p.to] || p.to === "castle") && portalOpen(p) && !(p.id === "over_castle" && !hasEdge())) {
        // the next zone's code and scene are made the first time someone walks this way
        travelling = true;
        say("The road unrolls…");
        void loadTravelZone(p.to).then((ok) => {
          travelling = false;
          if (ok) travel(p);
          else say("The way is blocked. Try again in a moment.");
        });
        return;
      }
      if (!ZONE_BUILDERS[p.to] && p.to !== "castle") {
        if (simNow() - shutSaidAt > 4000) say("That road is not open yet.");
        shutSaidAt = simNow();
        return;
      }
    }
    if (!portalOpen(p)) {
      if (p.flag === "citadel_gate" && mobByKey.get("wgc")?.alive === false) openSoloBoneGate();
      if (p.edge) {
        if (simNow() - shutSaidAt > 4000) say(shutText(p));
        shutSaidAt = simNow();
      } else openTalkLines(p.label, "", [shutText(p)]);
      return;
    }
    if (p.id === "over_castle" && !hasEdge()) {
      openTalkLines("", "", MORE_LINES.noEdge);
      return;
    }
    travelling = true;
    fadeThen(() => {
      travelling = false;
      const from = P.zone;
      setZone(p.to);
      const w = toWorld(p.to, p.tx, p.tz);
      P.x = w.x;
      P.z = w.z;
      P.y = groundAt(P.x, P.z);
      P.yaw = p.tyaw;
      camYaw = p.tyaw;
      P.kx = P.kz = P.vx = P.vz = 0;
      snapCam();
      arrived(from, p.to);
      void heartbeat();
    });
  }

  function arrived(from: ZoneId, to: ZoneId) {
    surveyHere();
    if (to === "castle" && !flags.entered) {
      flags.entered = true;
      memberFlag("entered");
      audio.quest();
    }
    if (from === "castle" && flags.cookie) say("The toys are still. The box has nothing left to call.");
    region = null;
  }

  /** Roads out of a zone work by walking into them. */
  function edgePortals() {
    if (mode !== "play" || P.dead || travelling) return;
    for (const p of PORTALS) {
      if (!p.edge || p.from !== P.zone) continue;
      const w = toWorld(p.from, p.x, p.z);
      const d = Math.hypot(P.x - w.x, P.z - w.z);
      if (d > p.r) continue;
      if (zones.has(p.to) && portalOpen(p)) travel(p);
      else {
        travel(p);
        // a shut road pushes you back a step
        const l = d || 1;
        P.x += ((P.x - w.x) / l) * (p.r - d + 0.4);
        P.z += ((P.z - w.z) / l) * (p.r - d + 0.4);
      }
      return;
    }
  }
  function openNursery() {
    flags.nursery = true;
    if (online)
      worldFlag("nursery").catch(() => {
        flags.nursery = false;
        openTalkLines("", "", MORE_LINES.horseDoor);
      });
    audio.thud();
    say("The painted door swings in. A music box is playing.");
  }

  function startGate(local = true) {
    if (gateOpening || flags.gate) return;
    if (online && local) worldFlag("gate").catch(() => {});
    gateOpening = true;
    gateT = 0;
    audio.gate();
    say("The Green Gate answers the Core.");
    shake = 0.3;
  }

  // ------------------------------------------------------------ combat
  function startAction(a: HumanAction, dur: number, hitAt: number) {
    miningSwing = false;
    // a new action forgets what an interrupted gather or revive was aimed at
    pendingGather = null;
    pendingExcavation = null;
    digSwing = false;
    pendingRevive = null;
    pendingDress = null;
    pendingSkim = false;
    actionCount++;
    P.action = a;
    P.at = 0;
    P.dur = dur;
    P.hitAt = hitAt;
    P.hitDone = false;
  }

  function findTarget(range = 4.8): { x: number; z: number; r: number; y: number } | null {
    let best: { x: number; z: number; r: number; y: number } | null = null;
    let bs = 1e9;
    const fx = view.first ? camYaw : Math.hypot(P.vx, P.vz) > 0.5 ? Math.atan2(P.vx, P.vz) : P.yaw;
    const consider = (x: number, z: number, r: number, y: number) => {
      const d = Math.hypot(x - P.x, z - P.z);
      if (d > range + r) return;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(x - P.x, z - P.z) - fx), Math.cos(Math.atan2(x - P.x, z - P.z) - fx)));
      if (ang > (view.first ? Math.atan2(r, d) + 0.065 : 1.9)) return;
      const sc = d + ang * 1.5;
      if (sc < bs) {
        bs = sc;
        best = { x, z, r, y };
      }
    };
    for (const m of mobs) if (m.alive && m.zone === P.zone && !m.cfg.flees) consider(m.x, m.z, m.cfg.radius, m.y);
    const zb = zoneBoss();
    if (zb && zb.fighting) {
      consider(zb.x, zb.z, 1.1, zb.y);
      for (const m of zb.adds) if (m.alive) consider(m.x, m.z, m.cfg.radius, m.y);
    }
    return best;
  }

  function softLock(range = 4.8) {
    if (view.first && !lockPos()) {
      P.yaw = camYaw;
      return;
    }
    const t = lockPos() ?? findTarget(range);
    if (t) P.yaw = Math.atan2(t.x - P.x, t.z - P.z);
  }

  // ---- target lock: hold the view on one foe until it falls, you let go, or you leave it behind
  const LOCK_RANGE = 16;
  let lockOn: { mob: Mob } | { boss: Boss } | null = null;
  function lockPos(): { x: number; z: number; r: number; y: number } | null {
    if (!lockOn) return null;
    if ("mob" in lockOn) {
      const m = lockOn.mob;
      return m.alive && m.zone === P.zone ? { x: m.x, z: m.z, r: m.cfg.radius, y: m.y } : null;
    }
    const b = lockOn.boss;
    return b.fighting && b.def.zone === P.zone ? { x: b.x, z: b.z, r: 1.1, y: b.y } : null;
  }
  /** Foes the view can be held on, nearest to the middle of the view first. */
  function lockCandidates() {
    const out: { ref: NonNullable<typeof lockOn>; sc: number }[] = [];
    const consider = (ref: NonNullable<typeof lockOn>, x: number, z: number) => {
      const d = Math.hypot(x - P.x, z - P.z);
      if (d > LOCK_RANGE) return;
      const a = Math.atan2(x - P.x, z - P.z) - camYaw;
      const ang = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (ang > 1.3 && d > 4) return;
      out.push({ ref, sc: d + ang * 6 });
    };
    for (const m of mobs) if (m.alive && m.zone === P.zone && !m.cfg.flees) consider({ mob: m }, m.x, m.z);
    const zb = zoneBoss();
    if (zb && zb.fighting) {
      consider({ boss: zb }, zb.x, zb.z);
      for (const m of zb.adds) if (m.alive) consider({ mob: m }, m.x, m.z);
    }
    return out.sort((a, b) => a.sc - b.sc).map((o) => o.ref);
  }
  const sameLock = (a: typeof lockOn, b: typeof lockOn) => !!a && !!b && ("mob" in a ? "mob" in b && a.mob === b.mob : "boss" in b && a.boss === b.boss);
  /** One press takes the foe in view; another lets go. With `next`, moves to the next foe instead. */
  function toggleLock(next = false) {
    if (mode !== "play" || P.dead) return;
    const c = lockCandidates();
    if (lockOn && !next) {
      lockOn = null;
      audio.ui();
      push();
      return;
    }
    const i = c.findIndex((r) => sameLock(r, lockOn));
    const pick = c.length ? c[(i + 1) % c.length] : null;
    if (!pick) {
      if (!lockOn) say("Nothing to hold in view");
      return;
    }
    lockOn = pick;
    audio.ui();
    push();
  }
  /** CB-06: with a foe held, step the lock to the nearest foe to its left or right on screen (within 16 m). */
  function switchLock(dir: "left" | "right") {
    if (mode !== "play" || P.dead || !lockOn) return;
    const foes = lockCandidates().map((ref) => {
      const q = "mob" in ref ? ref.mob : ref.boss;
      return { ref, x: q.x, z: q.z };
    });
    const cur = foes.find((f) => sameLock(f.ref, lockOn))?.ref ?? null;
    const pick = switchTarget(foes, cur, dir, P, camYaw);
    if (!pick) return;
    lockOn = pick;
    audio.ui();
    push();
  }
  function updateLock(rdt: number) {
    if (!lockOn) return;
    const t = lockPos();
    if (!t || mode !== "play" || P.dead || Math.hypot(t.x - P.x, t.z - P.z) > LOCK_RANGE + 4) {
      // the foe fell or was left behind: take the next one close by, or let go
      const was = lockOn;
      lockOn = null;
      if (!t && mode === "play" && !P.dead) {
        const c = lockCandidates().filter((r) => !sameLock(r, was));
        const near = c.find((r) => { const q = "mob" in r ? r.mob : r.boss; return Math.hypot(q.x - P.x, q.z - P.z) < 9; });
        if (near) lockOn = near;
      }
      push();
      return;
    }
    const by = Math.atan2(t.x - P.x, t.z - P.z);
    const diff = Math.atan2(Math.sin(by - camYaw), Math.cos(by - camYaw));
    camYaw += diff * Math.min(1, rdt * 5);
    const aim = view.first ? Math.atan2(P.y + eyeStature - 0.13 - t.y - Math.min(1.6, t.r * 1.65),
      Math.max(0.4, Math.hypot(t.x - P.x, t.z - P.z))) : 0.3;
    camPitch += (aim - camPitch) * Math.min(1, rdt * (view.first ? 5 : 2));
    lookT = 0;
  }

  let lockDecal: ReturnType<DecalPool["get"]> | null = null;
  function updateLockRing() {
    if (!lockDecal) (lockDecal = decals.get()).mesh.userData.quiet = true;
    const held = mode === "play" ? lockPos() : null;
    const t = held ?? (mode === "play" && combatT > 0 ? findTarget(4.8) : null);
    if (!t) {
      lockDecal.hide();
      return;
    }
    if (held) lockDecal.show(0, t.x, t.y, t.z, 0, t.r + 0.55 + Math.sin(performance.now() / 180) * 0.05, 0, { color: 0xff6a3a, alpha: 0.9 });
    else lockDecal.show(0, t.x, t.y, t.z, 0, t.r + 0.45, 0, { color: 0xffd27a, alpha: 0.55 });
  }

  function attack(heavy: boolean) {
    if (mode !== "play" || P.dead) return;
    if (ff("cb16") && swapping(playTime - swapAt)) return;
    const w = mainWeapon();
    // CB-02: with veyrmarch.ff.movesets on, sword, mace and spear (and their mapped families) swing their own moveset
    const msOn = ff("movesets");
    const cost = Math.round(((heavy ? w.stamHeavy * 1.3 : w.stamLight * 1.4) + 2) * (1 + (MODIFIERS[mainMod()]?.stam ?? 0)));
    if (P.action !== "none" && P.action !== "charge") {
      if (P.action.startsWith("light") && P.at > P.dur * 0.45) P.queued = true;
      return;
    }
    if (P.stam < cost * 0.5) {
      say("Out of breath");
      return;
    }
    // the combo step this press would start, so the moveset can price and time it
    const step = heavy ? 0 : P.comboT > 0 ? (P.combo % 3) + 1 : 1;
    const slotNow = heavy ? "heavy" : step === 1 ? "light1" : step === 2 ? "light2" : "light3";
    // CB-10: with veyrmarch.ff.cb10 on, axes swing their own wide, slower moveset
    const axeOn = w.family === "axe" && ff("cb10");
    // CB-11: with veyrmarch.ff.cb11 on, greatswords swing their own slow moveset
    const gsOn = w.family === "greatsword" && ff("cb11");
    // CB-13: with veyrmarch.ff.cb13 on, a full-held heavy is a charged attack and a sprinting light a running one
    const spKind = ff("cb13") ? specialFor(w.family, heavy, P.holdT, P.sprint, Math.hypot(P.vx, P.vz)) : undefined;
    const spDef = spKind ? specialOf(w.family, spKind) : undefined;
    swingSpecial = spDef && spKind ? spKind : null;
    const msDef = spDef ? spDef : axeOn ? axeAttack(slotNow) : gsOn ? gsAttack(slotNow) : msOn ? attackOf(w.family, slotNow) : undefined;
    const spend = msDef ? attackStamina(msDef, heavy ? w.stamHeavy : w.stamLight, heavy, MODIFIERS[mainMod()]?.stam ?? 0) : cost;
    if (msDef && P.stam < spend * 0.5) {
      say("Out of breath");
      return;
    }
    P.stam = Math.max(0, P.stam - spend);
    P.stamT = 0.7;
    softLock();
    // CB-09: with veyrmarch.ff.cb09 on, daggers use their own quicker moveset
    const dagger = w.family === "dagger" && ff("cb09");
    if (heavy) {
      startAction("heavy", spDef ? spDef.dur : axeOn ? axeDuration("heavy") : gsOn ? gsDuration("heavy") : dagger ? daggerDuration("heavy") : msDef ? attackDuration(w.family, "heavy") : 0.62 * swingScale(w), hitWindow("heavy", w.id !== "wpn_fists").at);
      P.combo = 0;
    } else {
      P.combo = step;
      const a: HumanAction = P.combo === 1 ? "light1" : P.combo === 2 ? "light2" : "light3";
      startAction(a, spDef ? spDef.dur : axeOn ? axeDuration(a as "light1") : gsOn ? gsDuration(a as "light1") : dagger ? daggerDuration(a as "light1") : msDef ? attackDuration(w.family, a) : (P.combo === 3 ? 0.5 : 0.38) * swingScale(w), hitWindow(a, w.id !== "wpn_fists").at);
    }
    swingCues(-1, 0);
  }

  /** Sounds the swing's clip asks for between two fractions of the action (markers `sfxAt`). */
  function swingCues(prev: number, next: number) {
    if (!isSwing(P.action)) return;
    trackFoes();
    for (const c of cuesDue(P.action, prev, next, mainWeapon().id !== "wpn_fists")) if (c.id === "swing") audio.swing(P.action === "heavy");
  }

  /** Where each foe was on the previous swing frame, so a foe crossing the blade between frames is swept, not skipped (CB-01). */
  const foeTrail = new WeakMap<object, { x: number; z: number; px: number; pz: number; t: number }>();
  function trackFoes() {
    const note = (m: { x: number; z: number }) => {
      const f = foeTrail.get(m);
      if (f && playTime - f.t < 0.25) {
        f.px = f.x;
        f.pz = f.z;
        f.x = m.x;
        f.z = m.z;
        f.t = playTime;
      } else foeTrail.set(m, { x: m.x, z: m.z, px: m.x, pz: m.z, t: playTime });
    };
    for (const m of mobs) if (m.alive && m.zone === P.zone) note(m);
    const zb = zoneBoss();
    if (zb) {
      note(zb);
      for (const m of zb.adds) if (m.alive) note(m);
    }
  }

  /** The last blows that connected, newest last (test hook `hits`; the shape MP-07 will validate). */
  const hitEvents: HitEvent[] = [];
  /** One blow's feedback plays once, however often the same event is reported (CB-02). */
  const impactGate = new FeedbackGate();

  /** A strike, made harder by the marks this character has earned against that kind of foe. */
  const marked = (d: number, kind: string, heavy: boolean) => Math.max(1, Math.round(d * (1 + markVs(marks, kind) + (heavy ? marks.heavy : 0))));

  function resolveSwing() {
    const w = mainWeapon();
    const heavy = P.action === "heavy";
    const swingSlot = heavy ? "heavy" : (P.action as "light1" | "light2" | "light3");
    const msDef = ff("movesets") ? attackOf(w.family, swingSlot) : undefined;
    const dgDef = w.family === "dagger" && ff("cb09") ? (heavy ? DAGGER.heavy : DAGGER.light[Math.max(0, Math.min(2, Number(P.action.slice(5)) - 1))]) : undefined;
    const axDef = w.family === "axe" && ff("cb10") ? axeAttack(swingSlot) : undefined;
    const gsDef = w.family === "greatsword" && ff("cb11") ? gsAttack(swingSlot) : undefined;
    const spDef = swingSpecial && ff("cb13") ? specialOf(w.family, swingSpecial) : undefined;
    // a bow looses along a narrow line out to its own range (systems/combat/bow.ts)
    const bwDef = w.family === "bow" ? bowAttack(swingSlot) : undefined;
    // DISC-01: Reaping widens and lengthens the third light blow; a bow's line is left as it is
    const reach = w.range + (bwDef ? bwDef.reach : spDef ? spDef.reach : gsDef ? gsDef.reach : axDef ? axDef.reach : dgDef ? dgDef.reach : msDef ? msDef.reach : heavy ? 0.9 : 0.7) + (bwDef ? 0 : tech.reachAdd(P.action));
    const arc = bwDef?.arc ?? (spDef?.arc ?? gsDef?.arc ?? axDef?.arc ?? dgDef?.arc ?? msDef?.arc ?? (heavy ? (w.family === "axe" ? 2.3 : 1.7) : w.family === "spear" ? 0.8 : 1.2)) * tech.arcMul(P.action);
    // DISC-01: Bloodrush makes this blow a certain critical; Kindled Blade bursts where it first lands
    const rush = tech.rush(playTime);
    let firstHit: { x: number; z: number } | null = null;
    const fx = Math.sin(P.yaw);
    const fz = Math.cos(P.yaw);
    const ax = P.x + fx * 0.5;
    const az = P.z + fz * 0.5;
    let hits = 0;
    let swingCrit = false;
    const chain = bwDef ? bwDef.dmgMul : spDef ? spDef.dmgMul : gsDef ? gsDef.dmgMul : axDef ? axDef.dmgMul : dgDef ? dgDef.dmgMul : msDef ? msDef.dmgMul : P.action === "light3" ? 1.2 : 1;
    // level, the Black Knight's Oath and a Finlay riposte all add to the weapon's own number
    const ripOld = riposte > 0 ? (w.id === "wpn_finlay_longsword" ? 2 : 1) + tm.riposte : 1;
    // CB-04: with the flag on, any parry opens a 0.8 s riposte for the next light blow; the larger of the two applies
    const ripNew = ff("riposte") ? riposteFor(ripUntil, playTime, w.family, heavy) : 1;
    const ripo = Math.max(ripOld, ripNew);
    const dmgBase = strikeDamage({ weapon: w, heavy, skillRank: 0, weakness: false, blocking: false, shield: false, defence: 0 }) * statsFor(level).power * (setWorn("bk") ? 1.15 : 1) * ripo * tm.dmg * (1 + (MODIFIERS[mainMod()]?.dmg ?? 0)) * (bwDef ? 1 + marks.bow : 1);
    const tryHit = (x: number, z: number, r: number, hit: (dmg: number) => number, open = false, target = "foe", who?: { x: number; z: number }, height = 1.8) => {
      const dx = x - P.x;
      const dz = z - P.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + r) return;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - P.yaw), Math.cos(Math.atan2(dx, dz) - P.yaw)));
      if (ang > arc && d > r + 0.4) {
        // out of the arc where the foe stands now: did it cross the swung blade since the last frame? (CB-01)
        const f = who && foeTrail.get(who);
        const moved = !!f && playTime - f.t < 0.25 && Math.hypot(who!.x - f.px, who!.z - f.pz) < 4;
        if (!moved || !sweepArc({ x: P.x, y: P.y + 1.2, z: P.z, yaw: P.yaw, arc, reach }, { x: f!.px, z: f!.pz }, { x: who!.x, z: who!.z }, r, height)) return;
      }
      let dmg = Math.max(1, Math.round(dmgBase * chain * (0.92 + rng() * 0.16)));
      // Smacko: every fourth connecting hit lands twice
      if (w.id === "wpn_smacko" && hits === 0 && (hitChain + 1) % 4 === 0) {
        dmg *= 2;
        floater("Smack!", x, P.y + 2.6, z, "crit");
      }
      // a critical blow by luck; an opening by craft (a reeling foe, or a blade in the back)
      const crit = rush || rng() < tm.crit;
      if (crit) swingCrit = true;
      if (crit) dmg = Math.round(dmg * CRIT_MUL);
      if (open) dmg = Math.round(dmg * (ff("cb14") ? openingMulFor(openWord, !!dgDef, openUnaware) : dgDef ? openingMul(w.family, openWord) : 1.25) * tm.opening);
      // CB-14: a crit, or a backstab on an unaware foe, takes poise as a heavy blow (veyrmarch.ff.cb14)
      blowHard = ff("cb14") && hardPoise(crit, open && openWord === "Backstab", openUnaware);
      const dealt = hit(dmg);
      blowHard = false;
      if (combatLog.length < 2000) combatLog.push({ dmg, dealt, crit, open });
      if (dealt <= 0) return;
      if (bwDef) noteArrow();
      const hx = P.x + (dx / (d || 1)) * Math.min(d, 1.2);
      const hz = P.z + (dz / (d || 1)) * Math.min(d, 1.2);
      const ev = swingHit({ attacker: online?.charId ?? "local", target: target, family: w.family, slot: P.action as "light1", t: playTime, at: { x: hx, y: P.y + 1.2, z: hz }, dmg });
      hitEvents.push(ev);
      if (hitEvents.length > 32) hitEvents.shift();
      const fb = hitFeedback(ev, { crit, open });
      if (fb.burst) {
        sparks.burst(fb.burst[0], x, P.y + 1.3, z, 6, fb.burst[1], 0.4, 0.2, { up: 2, grav: 5 });
        if (crit) audio.crit();
        shake = Math.max(shake, 0.18);
      }
      if (hits === 0) hitChain++;
      if (hits === 0) firstHit = { x, z };
      hits++;
      // a foe shows its own matter where it is struck (Mob.showBlow); a boss keeps the plain sparks
      const foe = who instanceof Mob ? who : null;
      if (!foe) sparks.burst(fb.sparks[0], ev.at.x, ev.at.y, ev.at.z, fb.sparks[1], 0xffe6b8, 0.35, 0.16, { up: 1, grav: 6 });
      const head = foe ? foe.y + foe.cfg.height + 0.55 : P.y + 2.0;
      floater(crit ? dealt + "!" : String(dealt), x, head, z, !crit && foe?.look?.guarded ? "guard" : fb.floater, who);
      if (open && !crit) floater(openWord, x, head + 0.35, z, "info");
    };
    let openWord = "Opening";
    let openUnaware = false;
    const opening = (m: Mob) => {
      openUnaware = isUnaware(m);
      if (m.state === "stagger") return ((openWord = "Reeling"), true);
      // behind it, and it has not turned on you yet
      const l = Math.hypot(P.x - m.x, P.z - m.z) || 1;
      const behind = ((P.x - m.x) * Math.sin(m.yaw) + (P.z - m.z) * Math.cos(m.yaw)) / l < -0.45;
      if (behind && (m.state === "idle" || m.state === "tell" || m.state === "active" || m.state === "recover")) return ((openWord = "Backstab"), true);
      return false;
    };
    // CB-15: a staggered humanoid under 30% HP falls to this blow, and the player is untouchable while it plays (veyrmarch.ff.cb15)
    const foeBlow = (m: Mob, d: number) => {
      if (ff("cb15") && finishable(m)) {
        d = finishDamage(m, d);
        P.iframe = finishIframe(P.iframe);
        floater("Finisher", m.x, P.y + 2.6, m.z, "crit");
      }
      return onMobHit(m, marked(d, m.kind, heavy), heavy);
    };
    // ARCHERY-02: a bow's shot lands only on the foes its arrow reaches (systems/combat/bow.ts arrowTargets);
    // every other weapon strikes all it reaches, as before
    const inLine: { d: number; x: number; z: number; go: () => void }[] = [];
    const strike = (x: number, z: number, r: number, go: () => void) => {
      if (!bwDef) return go();
      const d = Math.hypot(x - P.x, z - P.z);
      if (d > reach + r) return;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(x - P.x, z - P.z) - P.yaw), Math.cos(Math.atan2(x - P.x, z - P.z) - P.yaw)));
      if (ang > arc && d > r + 0.4) return;
      inLine.push({ d: Math.max(0, d - r), x, z, go });
    };
    for (const m of mobs) if (m.alive && m.zone === P.zone) strike(m.x, m.z, m.cfg.radius, () => tryHit(m.x, m.z, m.cfg.radius, (d) => foeBlow(m, d), opening(m), m.key || m.kind, m, m.cfg.height));
    const zb = zoneBoss();
    if (zb) {
      if (zb.fighting) strike(zb.x, zb.z, 1.1, () => tryHit(zb.x, zb.z, 1.1, (d) => bossHit(zb, marked(d, "boss_" + zb.def.id, heavy), heavy, false), false, "boss_" + zb.def.id, zb, 1.8));
      for (const m of zb.adds) if (m.alive) strike(m.x, m.z, m.cfg.radius, () => tryHit(m.x, m.z, m.cfg.radius, (d) => foeBlow(m, d), opening(m), m.key || m.kind, m, m.cfg.height));
    }
    if (bwDef) {
      const struck = arrowTargets(inLine, swingSlot);
      for (const t of struck) t.go();
      const last = struck[struck.length - 1];
      looseArrow(last ? Math.hypot(last.x - P.x, last.z - P.z) : reach);
    }
    // a bow shows its arrow in flight (looseArrow), not a blade's swing
    if (!atEye && !bwDef) flashes.arc(ax, P.y + 1.15, az, P.yaw, reach * 0.8, P.action === "light3" || heavy, w.id === "wpn_cookie_blade" ? 0xffb0a0 : 0xffe6b8, P.action === "light2");
    if (hits) {
      if (rush) tech.spendRush();
      // (assigned inside tryHit, which the compiler cannot see through)
      const fh = firstHit as { x: number; z: number } | null;
      if (fh && tech.kindled(playTime)) {
        tech.spendKindled();
        fireBurst(fh.x, fh.z, TECH.kindleRadius, Math.max(1, Math.round(emberDamage(tm.ember, mainWeapon().id) * TECH.kindleShare)), "Kindled");
      }
      if (riposte > 0) riposte = 0;
      if (ripNew > 1) ripUntil = 0;
      const last = hitEvents[hitEvents.length - 1];
      if (impactGate.take(last)) {
        audio.hit(heavy);
        const fb = hitFeedback(last);
        hitStop = clampHitStop(fb.hitStop);
        shake = Math.max(shake, fb.shake);
        if (ff("feel")) {
          // CB-07: by weapon family; shake 0% and haptics off (veyrmarch.shake 0..100, veyrmarch.haptics "0") are honoured
          const pct = Number(localStorage.getItem("veyrmarch.shake") ?? 100);
          const fl = feelFor(last, { crit: swingCrit, shakeScale: Number.isFinite(pct) ? pct / 100 : 1, haptics: localStorage.getItem("veyrmarch.haptics") !== "0", baseShake: fb.shake });
          hitStop = clampHitStop(fl.hitStop);
          shake = fl.shake;
          if (fl.haptic > 0 && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(fl.haptic);
        }
      }
      combatT = 3;
    }
  }

  function onMobHit(m: Mob, dmg: number, heavy: boolean, fire = false) {
    online?.eng?.note(m.key, performance.now());
    if (online && m.puppet) {
      // another client runs this foe: show the blow now, let the runner apply it
      if (!m.alive) return 0;
      const d = fire ? Math.round(dmg * m.cfg.fireWeak) : dmg;
      m.showBlow(P.x, P.z, heavy, fire);
      m.hp = Math.max(1, m.hp - d);
      online.room.event({ k: "hit", m: m.key, d: dmg, hv: heavy ? 1 : 0, f: fire ? 1 : 0, x: r2(P.x), z: r2(P.z) }, true);
      combatT = 3;
      return d;
    }
    // a carried name ends it in one blow
    if (carried && sayName(m)) dmg = Math.max(dmg, m.hp * 20);
    const dealt = m.takeHit(dmg, P.x, P.z, heavy, fire, P, mainWeapon().family, blowHard);
    // Smacko's charged hits and a mace's heavy blows keep foes reeling
    const w = mainWeapon();
    if (heavy && m.alive && (w.id === "wpn_smacko" || w.family === "mace")) m.stagger(w.family === "mace" ? 1.4 : 1.1);
    // BOSS-UNIQUE-01: Lullaby (Cookie's Blade) and Rootbound (Bram's Maul) hold the foe where it stands
    const proc = dealt > 0 && m.alive ? uniqueOnHit(w.id, heavy, rng()) : null;
    if (proc) {
      m.stagger(proc.hold);
      floater(proc.word, m.x, P.y + 2.6, m.z, "info");
    }
    if (dealt > 0) coachNote(m.alive ? "hit" : "kill");
    if (online) {
      if (dealt > 0) online.room.event({ k: "hx", m: m.key, hv: heavy ? 1 : 0, f: fire ? 1 : 0, x: r2(P.x), z: r2(P.z) });
      if (!m.alive) claimKill(m.key, m);
      return dealt;
    }
    if (!m.alive) {
      kills++;
      killHeal();
      noteKill(m.kind);
      forgetEngage(m.key);
      const key = mobKey.get(m);
      if (key && ZONES[m.zone].indoor) deadMobs.add(key);
      // a wild animal leaves a carcass to dress; other foes drop their loot where they fall
      if (m.wild && key) carcasses.fall(key, m.wild.species, env.time, true);
      else {
        const drops: [string, number][] = [];
        for (const [id, n, ch] of m.cfg.loot) if (rng() < ch) drops.push([id, n]);
        if (drops.length) loot(drops);
      }
      if (m.kind === "horse") {
        say("The rocking horse is still. The painted door is free.");
        audio.quest();
      }
    }
    return dealt;
  }

  /**
   * DISC-01: fire around a point, from a Technique. Burns every foe in reach (the zone's boss and its adds too),
   * and counts toward Ember-Touched like any other burn.
   */
  function fireBurst(x: number, z: number, r: number, dmg: number, word: string) {
    flashes.ring(x, P.y + 0.1, z, r, 0xff8a30, 0.45);
    sparks.burst(18, x, P.y + 0.8, z, 5, 0xff8a30, 0.5, 0.25, { up: 1.5, grav: 3 });
    audio.burn();
    floater(word, x, P.y + 2.7, z, "fire");
    let burned = 0;
    const scorch = (m: Mob) => {
      if (!m.alive || Math.hypot(m.x - x, m.z - z) > r + m.cfg.radius) return;
      const d = onMobHit(m, dmg, false, true);
      if (d) floater(d + " fire", m.x, m.y + 1.6, m.z, "fire");
      burned++;
    };
    for (const m of [...mobs]) if (m.zone === P.zone) scorch(m);
    const bz = zoneBoss();
    if (bz && bz.def.zone === P.zone) {
      if (bz.fighting && Math.hypot(bz.x - x, bz.z - z) < r + 1.1) {
        const d = bossHit(bz, dmg, false, true);
        if (d) floater(d + " fire", bz.x, bz.y + 2.8, bz.z, "fire");
        burned++;
      }
      for (const m of [...bz.adds]) scorch(m);
    }
    if (burned) noteBurn(burned);
  }
  /** Foes this character's Ember has burned: what the Ember-Touched mark counts. */
  function noteBurn(n = 1) {
    codex.em = (codex.em ?? 0) + n;
    queueNote("burn", n);
    checkDeeds();
  }

  /** Arrows this character has landed on foes: what the Deadeye mark counts. */
  function noteArrow() {
    codex.bo = (codex.bo ?? 0) + 1;
    queueNote("arrow");
    checkDeeds();
  }

  /** Talent numbers, with the Ember-Touched mark folded into how hot Ember burns. */
  function refreshMods() {
    tm = talentMods(talents);
    tm.ember *= 1 + marks.ember;
  }

  function killHeal() {
    if (tech.kill(playTime)) floater("Bloodrush", P.x, P.y + 2.6, P.z, "crit");
    // a talent's share plus Soul Harvest when the Grave King's Blade is in hand (BOSS-UNIQUE-01)
    const heal = tm.killHeal + uniqueKillHeal(mainWeapon().id);
    if (heal <= 0 || P.dead || P.hp >= P.maxHp) return;
    P.hp = Math.min(P.maxHp, P.hp + heal);
    floater("+" + heal, P.x, P.y + 2.3, P.z, "heal");
  }

  /** Recompute what talents add on top of level stats. */
  function applyTalents() {
    refreshMods();
    if (baseMaxHp > 0) {
      const was = P.maxHp;
      P.maxHp = baseMaxHp + (sharedNow() ? 0 : tm.hp);
      if (P.maxHp > was && !P.dead) P.hp = Math.min(P.maxHp, P.hp + (P.maxHp - was));
      P.hp = Math.min(P.hp, P.maxHp);
    }
    if (baseMaxStam > 0) P.maxStam = baseMaxStam + tm.stam;
    if (P.maxMana > 0 && baseMana > 0) P.maxMana = baseMana + tm.mana;
  }

  function castEmber() {
    if (mode !== "play" || P.dead || !flags.ember) return;
    if (P.action !== "none") return;
    // blows cannot reach a miner deep in the rock, so fire cannot leave it either
    if (deepDown()) return say("No room to cast Ember down here");
    // MAGE-01: a staff in the main hand makes Ember cheaper and quicker (none: 8 breath, 0.6 s, as before)
    const cast = emberCast(mainWeapon().id);
    if (P.mana < cast.cost) {
      say("No breath for Ember");
      return;
    }
    if (P.emberCd > 0) return;
    P.mana -= cast.cost;
    P.emberCd = cast.cd;
    softLock(14);
    startAction("cast", 0.5, hitWindow("cast").at);
    audio.ember();
  }

  function launchBolt() {
    const fx = Math.sin(P.yaw);
    const fz = Math.cos(P.yaw);
    const from = new THREE.Vector3(P.x + fx * 0.8, P.y + 1.3, P.z + fz * 0.8);
    elementsVisuals.cast("Fireball", from, from.clone().add(new THREE.Vector3(fx, 0, fz).multiplyScalar(3.5)));
    bolts.push({ x: from.x, y: from.y, z: from.z, vx: fx * 19, vz: fz * 19, life: 0.9, zone: P.zone, dmg: emberDamage(tm.ember, mainWeapon().id) });
    if (tech.cast(playTime)) floater("Kindled", P.x, P.y + 2.6, P.z, "fire");
  }

  // ARCHERY-02: the arrow a bow looses (Quaternius arrow from the asset library, tip at the origin along +Z).
  // Purely what you see: the shot's damage has already landed in resolveSwing.
  const arrows: { mesh: THREE.Object3D; dx: number; dz: number; left: number; stick: number }[] = [];
  let arrowTpl: Promise<THREE.Object3D> | null = null;
  function arrowTemplate() {
    return arrowTpl ??= loadModel(weapons01Url("shared_weapon_arrow_plain.glb")).then((g) => g.scene);
  }
  function prepareArrow(owner: FirstPerson) {
    void arrowTemplate().then(t => { if (hands === owner) owner.nockArrow(t); }, () => {});
  }
  function looseArrow(dist: number) {
    const fx = Math.sin(P.yaw);
    const fz = Math.cos(P.yaw);
    const x = P.x + fx * 0.6;
    const y = P.y + 1.35;
    const z = P.z + fz * 0.6;
    const yaw = P.yaw;
    const zone = P.zone;
    void arrowTemplate().then((tpl) => {
      if (P.zone !== zone) return;
      let a = arrows.find((e) => e.left <= 0 && e.stick <= 0);
      if (!a) {
        const mesh = tag(tpl.clone(true), "fx");
        scene.add(mesh);
        a = { mesh, dx: 0, dz: 0, left: 0, stick: 0 };
        arrows.push(a);
      }
      a.mesh.position.set(x, y, z);
      a.mesh.rotation.set(0, yaw, 0);
      a.mesh.visible = true;
      a.dx = Math.sin(yaw);
      a.dz = Math.cos(yaw);
      a.left = arrowFlight(Math.max(0, dist - 0.6));
      a.stick = 0.35;
    }, () => {});
  }

  function updateArrows(dt: number) {
    for (const a of arrows) {
      if (a.left > 0) {
        const t = Math.min(dt, a.left);
        a.left -= t;
        a.mesh.position.x += a.dx * ARROW_SPEED * t;
        a.mesh.position.z += a.dz * ARROW_SPEED * t;
      } else if (a.stick > 0) a.stick -= dt;
      a.mesh.visible = a.left > 0 || a.stick > 0;
    }
  }

  function updateBolts(dt: number) {
    while (boltMeshes.length < bolts.length) {
      const m = tag(new THREE.Mesh(boltGeo, boltMat), "fx");
      scene.add(m);
      boltMeshes.push(m);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      sparks.emit({ x: b.x, y: b.y, z: b.z, vx: (Math.random() - 0.5), vy: Math.random(), vz: (Math.random() - 0.5), life: 0.35, size: 0.35, color: Math.random() < 0.5 ? 0xff7a2a : 0xffc060, grav: -1 });
      let hit = false;
      const boom = (foe = true) => {
        hit = true;
        if (foe) noteBurn();
        sparks.burst(24, b.x, b.y, b.z, 5, 0xff8a30, 0.5, 0.3, { up: 1, grav: 2 });
        audio.burn();
        // Wildfire: the burst scorches whoever stands close
        if (tm.wildfire > 0) {
          flashes.ring(b0.x, P.y + 0.1, b0.z, tm.wildfire, 0xff8a30, 0.45);
          for (const o of mobs)
            if (o.alive && o.zone === b.zone && Math.hypot(o.x - b0.x, o.z - b0.z) < tm.wildfire + o.cfg.radius) splash.push(o);
        }
      };
      const splash: Mob[] = [];
      const fireDmg = b.dmg ?? Math.round(14 * tm.ember);
      const b0 = { x: b.x, z: b.z };
      for (const m of mobs)
        if (!hit && m.alive && m.zone === b.zone && Math.hypot(m.x - b.x, m.z - b.z) < m.cfg.radius + 0.5) {
          const d = onMobHit(m, fireDmg, false, true);
          floater(d + " fire", m.x, m.y + 1.8, m.z, "fire");
          boom();
        }
      const bz = zoneBoss();
      if (!hit && bz && b.zone === bz.def.zone) {
        if (bz.fighting && Math.hypot(bz.x - b.x, bz.z - b.z) < 1.4) {
          const d = bossHit(bz, fireDmg, false, true);
          if (d) floater(d + " fire", bz.x, bz.y + 2.8, bz.z, "fire");
          boom();
        }
        for (const m of bz.adds)
          if (!hit && m.alive && Math.hypot(m.x - b.x, m.z - b.z) < m.cfg.radius + 0.5) {
            const d = onMobHit(m, fireDmg, false, true);
            floater(d + " fire", m.x, m.y + 1.6, m.z, "fire");
            boom();
          }
      }
      if (!hit && env.col.hit(b.x, b.z, 0)) boom(false);
      for (const o of splash) {
        const d = onMobHit(o, Math.max(1, Math.round(fireDmg * 0.5)), false, true);
        if (d) floater(d + " fire", o.x, o.y + 1.5, o.z, "fire");
      }
      if (hit || b.life <= 0) bolts.splice(i, 1);
    }
    boltMeshes.forEach((m, i) => {
      const b = bolts[i];
      m.visible = !!b;
      if (b) m.position.set(b.x, b.y, b.z);
    });
  }

  const steedCtx = () => ({ level, online: !soloSession(), zone: P.zone, inCombat: combatT > 0, dead: P.dead, busy: P.action !== "none" && P.action !== "charge" });
  /** G: whistle for the steed, or get down from it. */
  function whistle() {
    if (mode !== "play") return;
    if (riding || steedCallT > 0) return dismount();
    const why = mountRefusal(steedCtx());
    if (why !== null) {
      if (why) say(why);
      return;
    }
    steedCallT = STEED_CALL;
    P.holding = false;
    audio.bell(0.1, 784);
    say("You whistle. Hooves on the road.");
    push();
  }
  function mount() {
    steedCallT = 0;
    // something may have changed while it came: a foe, a door
    if (mountRefusal(steedCtx()) !== null) return;
    if (!steed) steed = new SteedBody();
    zoneRoot(P.zone).add(steed.group);
    riding = true;
    P.blocking = false;
    P.holding = false;
    dust.burst(10, P.x, P.y + 0.1, P.z, 2, 0x9a8a70, 0.8, 0.4, { up: 0.6, grav: 0, a: 0.4 });
    push();
  }
  /** Out of the saddle. `thrown`: a blow knocked you off. */
  function dismount(thrown = false) {
    steedCallT = 0;
    if (!riding) return;
    riding = false;
    steed?.group.parent?.remove(steed.group);
    if (thrown) say("You are thrown from the saddle!");
    dust.burst(8, P.x, P.y + 0.1, P.z, 1.5, 0x9a8a70, 0.6, 0.35, { up: 0.5, grav: 0, a: 0.4 });
    push();
  }

  function hurtPlayer(dmg: number, sx: number, sz: number, o: HurtOpts = {}) {
    // a shared world does not stop for menus
    const exposed = mode === "play" || (online && (mode === "bag" || mode === "talk" || mode === "pause" || mode === "map"));
    if (P.dead || !exposed) return false;
    // nothing on the grass can reach a miner deep below it
    if (deepDown()) return false;
    // only the boss's own blows are harder in a rematch, not its helpers'
    if (rematch && o.src && BOSS_SRC.has(o.src) && bosses.get(rematch)?.fighting) dmg = Math.round(dmg * REMATCH.dmg);
    if (P.iframe > 0) {
      if (P.action === "dodge") {
        floater("Dodged", P.x, P.y + 2.0, P.z, "info");
        coachNote("dodged");
        // one roll counts once, however many blades it passes through
        if (simNow() - dodgedAt > 600) {
          dodgedAt = simNow();
          codex.dodges++;
          if (realmMarks) realmMarks.dodges++;
          markNote("dodge");
          slowT = 0.45;
          checkDeeds();
          // DISC-01: a clean roll feeds Slipstream (stamina back, a burst of speed) and Cinder Step (fire where you were)
          const clean = tech.dodge(playTime);
          if (clean.slip) {
            P.stam = Math.min(P.maxStam, P.stam + 20 * tm.rollCost * (1 - marks.roll));
            floater("Slipstream", P.x, P.y + 2.6, P.z, "info");
          }
          if (clean.cinder) fireBurst(P.x, P.z, TECH.cinderRadius, Math.max(1, Math.round(TECH.cinderDamage * tm.ember)), "Cinder Step");
        }
      }
      return false;
    }
    let d = dmg;
    const ang = Math.atan2(sx - P.x, sz - P.z);
    const facing = Math.abs(Math.atan2(Math.sin(ang - P.yaw), Math.cos(ang - P.yaw))) < 1.75;
    if (P.blocking && facing && !o.unblockable) {
      if (P.blockT < 0.22 + marks.parry && o.parryable && o.source) {
        o.source.stagger(1.3);
        // DISC-01 Shockguard: the parry rings outward and every other foe close by reels too
        const shock = tech.shockRadius();
        if (shock > 0) {
          flashes.ring(P.x, P.y + 0.1, P.z, shock, 0xfff0c0, 0.4);
          for (const m of [...mobs, ...(zoneBoss()?.adds ?? [])])
            if (m.alive && m.zone === P.zone && m !== (o.source as unknown) && Math.hypot(m.x - P.x, m.z - P.z) < shock + m.cfg.radius) m.stagger(TECH.shockStagger);
        }
        if (mainWeapon().id === "wpn_finlay_longsword" || tm.riposte > 0) riposte = 3;
        if (ff("riposte")) ripUntil = openRiposte(playTime);
        audio.parry();
        rumble(0.3, 0.9, 90);
        if (atEye) hands?.deflect();
        codex.parries++;
        if (realmMarks) realmMarks.parries++;
        markNote("parry");
        checkDeeds();
        sparks.burst(20, P.x + Math.sin(P.yaw) * 0.7, P.y + 1.3, P.z + Math.cos(P.yaw) * 0.7, 6, 0xfff0c0, 0.4, 0.2, { up: 1 });
        floater("Parried!", P.x, P.y + 2.2, P.z, "crit");
        const pg = guardFeedback("parry");
        hitStop = pg.hitStop;
        shake = pg.shake;
        return false;
      }
      // CB-11: a greatsword blocks without a shield as a half guard (flag off: the bare block)
      const gb = ff("cb11") ? blockOf(mainWeapon().family, P.shield, true) : null;
      d = Math.round(d * (P.shield ? 0.3 : gb ? gb.cut : BARE_BLOCK.cut));
      P.stam -= dmg * (P.shield ? 0.9 : gb ? gb.stam : BARE_BLOCK.stam) * (setWorn("bk") ? 0.5 : 1) * tm.blockCost;
      P.stamT = 0.8;
      audio.block();
      sparks.burst(8, P.x + Math.sin(P.yaw) * 0.6, P.y + 1.2, P.z + Math.cos(P.yaw) * 0.6, 3, 0xffe0b0, 0.3, 0.15);
      shake = Math.max(shake, guardFeedback("block").shake);
      if (P.stam <= 0) {
        P.stam = 0;
        P.blocking = false;
        d = dmg;
        say("Guard broken");
        // CB-04: a guard broken at 0 stamina staggers the player for 0.9 s
        if (ff("riposte") && guardBroken(P.stam)) {
          startAction("hurt", GUARD_BREAK_STAGGER, 2);
          P.holding = false;
        }
      }
    }
    // CB-11: a greatsword heavy in its armoured part shrugs the blow (less damage, no knock-back)
    const hyper = ff("cb11") && mainWeapon().family === "greatsword" && hyperActive(P.action, P.at / P.dur);
    if (hyper && d > 0) d = Math.max(1, Math.round(d * HYPER_DAMAGE));
    // armour takes its share of whatever got through
    if (d > 0) d = Math.max(1, Math.round(d * (1 - armourCut(gearDefence())) * (1 - marks.guard)));
    if (d > 0 && revChan.active) {
      d = Math.max(1, Math.round(d * revChan.hurtScale()));
      cancelRevive("hit");
    }
    // DISC-01 Last Stand: once in a long while, the blow that should have killed leaves one health and a breath of safety
    const stand = tech.lastStand(playTime, P.hp, d);
    if (stand.saved) {
      d = stand.dmg;
      P.iframe = Math.max(P.iframe, TECH.standSafe);
      showBanner("LAST STAND", "Not this time. On your feet.");
      flashes.ring(P.x, P.y + 0.1, P.z, 2.5, 0xfff0c0, 0.6);
      audio.reward();
    }
    P.hp -= d;
    if (d > 0) coachNote("hurt");
    if (riding) dismount(true);
    hurtAt = performance.now();
    rumble(Math.min(1, 0.35 + d * 0.02), 0.4, 160);
    combatT = 4;
    P.regenT = 6;
    floater("\u2212" + d, P.x, P.y + 1.7, P.z, "hurt", P);
    audio.hurt();
    post.flash(0x8a1010, Math.min(0.35, 0.12 + d * 0.01));
    shake = Math.max(shake, 0.18 + d * 0.01);
    const dx = P.x - sx;
    const dz = P.z - sz;
    const l = Math.hypot(dx, dz) || 1;
    const k = hyper ? 0 : (o.knock ?? 1);
    P.kx += (dx / l) * k * 4;
    P.kz += (dz / l) * k * 4;
    if (P.action === "none" || P.action === "charge" || P.action === "gather") {
      startAction("hurt", 0.35, 2);
      P.holding = false;
    }
    if (P.hp <= 0) {
      if (cold) endCold();
      else die(resolveKillerName(o.src, (o.source as { kind?: string } | undefined)?.kind ?? (o.src ? findMob(o.src)?.kind : undefined)));
    }
    push();
    return true;
  }

  function die(killer = "") {
    P.hp = 0;
    P.dead = true;
    P.deadT = 0;
    lastKiller = killer;
    waking = false;
    deaths++;
    codex.falls++;
    tech.reset();
    checkDeeds();
    startAction("dead", 99, 99);
    mode = "dead";
    talk = null;
    audio.death();
    cancelRevive("died");
    goDown();
    if (!online)
      for (const m of mobs) {
        m.aggro = false;
        if (m.state !== "dead") m.state = "return";
      }
    push();
  }

  function startCold() {
    coldDue = false;
    if (!world || !("undead_knight" in MOBS)) return;
    const g = world.anchors.gate;
    const at = world.col.resolve(g.x - 12, g.z, 0.5);
    P.x = at.x;
    P.z = at.z;
    P.yaw = Math.PI / 2;
    P.y = groundAt(P.x, P.z);
    cutClock(23.5);
    const k = world.col.resolve(g.x - 4, g.z, 0.7);
    const m = new Mob("undead_knight", k.x, k.z, "over", env, true);
    m.key = "cold_open";
    m.hp = 1e6;
    m.aggro = true;
    mobs.push(m);
    cold = { mob: m, t: 0, x: P.x, z: P.z };
    camYaw = P.yaw;
    snapCam();
    showBanner("THE KINGSROAD, AT NIGHT", "Something dead is standing on the bridge.");
  }

  /** However the cold open ends (struck down, run off, or time), you wake in your bed and nothing is counted against you. */
  function endCold() {
    const c = cold;
    if (!c) return;
    cold = null;
    P.hp = 1;
    P.iframe = 5;
    fadeThen(() => {
      const i = mobs.indexOf(c.mob);
      if (i >= 0) mobs.splice(i, 1);
      c.mob.remove();
      const bed = world!.anchors.bed;
      P.x = bed.x;
      P.z = bed.z + 0.6;
      P.yaw = 0.4;
      P.hp = P.maxHp;
      P.stam = P.maxStam;
      P.iframe = 0;
      P.action = "none";
      P.kx = P.kz = 0;
      cutClock(7.5);
      camYaw = P.yaw;
      snapCam();
      mode = "play";
      surveyHere();
      showBanner("THE MARCH MARKS YOU", "You should have died on that bridge. You woke in Hearthfen instead.");
    });
  }

  function wake() {
    if (!world || mode !== "dead" || waking) return;
    waking = true;
    push();
    const died = P.zone;
    // a dungeon sends you back out of its front door; out in the open, back to your shrine or bed
    const door = ZONES[died].indoor && died !== "castle" ? PORTALS.find((p) => p.to === died && !ZONES[p.from].indoor) : undefined;
    const atDoor = died === "castle" ? flags.entered && !flags.cookie : !!door;
    const home = homeReady ? homesteadBed(homestead) : undefined;
    const sh = !home && !door && !atDoor && lastShrine && lastShrine !== "forest" && lastShrine !== "hearthfen" ? SHRINES.find((x) => x.id === lastShrine) : undefined;
    const useShrine = !!sh && ((zoneUnloadEnabled && soloSession()) || zones.has(sh.zone));
    const destination = home ? "over" : door?.from ?? (useShrine ? sh!.zone : "over");
    const finish = (landAtShrine = useShrine, landAtDoor = !!door) => fadeThen(() => {
      waking = false;
      if (!P.dead) return;
      P.dead = false;
      P.hp = P.maxHp;
      P.stam = P.maxStam;
      P.mana = P.maxMana;
      setHunger(Math.max(hunger, HUNGER_RESPAWN), true);
      P.action = "none";
      P.kx = P.kz = 0;
      saveWake(home);
      if (home) {
        landAtHome(home);
      } else if (landAtDoor && door) {
        setZone(door.from);
        const w = toWorld(door.from, door.x, door.z);
        P.x = w.x;
        P.z = w.z - 2.5;
        P.yaw = 0;
      } else if (landAtShrine && sh) {
        setZone(sh.zone);
        const w = toWorld(sh.zone, sh.x, sh.z);
        P.x = w.x;
        P.z = w.z + 1.4;
        P.yaw = Math.PI;
      } else {
        setZone("over");
        const at = atDoor ? world!.anchors.castleDoor : respawnShrine && flags.shrine ? world!.anchors.shrine : world!.anchors.bed;
        P.x = at.x;
        P.z = at.z + (atDoor ? -3 : respawnShrine ? 1.2 : 0.6);
        P.yaw = atDoor ? 0 : respawnShrine ? Math.PI : 0.4;
      }
      camYaw = P.yaw;
      P.y = groundAt(P.x, P.z);
      snapCam();
      mode = "play";
      say(home ? "You wake at your homestead." : atDoor ? "You wake at the castle door. The music box is still playing." : respawnShrine ? "You wake at the shrine." : "Hearthfen. Still breathing.");
    });
    if (!zones.has(destination)) {
      void loadTravelZone(destination).then((ok) => {
        if (!disposed) finish(ok && useShrine, ok && !!door);
      });
    } else finish();
  }

  function saveWake(home?: Piece) {
    const o = online;
    if (!o) return;
    void rpc("vm_died").then(() => home && o.realm.solo
      ? (o.realm.backend as SoloBackend).wakeAtHomestead(o.charId, o.worldId) : undefined).catch(() => {});
  }

  function landAtHome(home: Piece) {
    setZone("over");
    Object.assign(P, piecePoint(home), { yaw: Math.PI, vx: 0, vz: 0 });
    P.y = groundAt(P.x, P.z);
  }

  // ------------------------------------------------------------ inventory
  function openBag() {
    if (mode !== "play") return;
    waystoneNote = "";
    mode = "bag";
    audio.ui();
    push();
  }

  let craftBusy = false;
  async function doCraft(id: string, quantity = 1) {
    if (craftBusy || !Number.isSafeInteger(quantity) || quantity < 1) return;
    craftBusy = true;
    const session = online;
    try {
      for (let i = 0; i < quantity; i++) {
        if (online !== session || (i > 0 && mode !== "bag")) break;
        if (!await craftOnce(id)) break;
      }
    } catch (error) {
      if (online === session) netError(error);
    } finally {
      craftBusy = false;
    }
  }

  async function craftOnce(id: string): Promise<boolean> {
    const base = BASE_RECIPES.find((r) => r.id === id);
    if (base) {
      const o = online;
      const lock = baseCraftLock(base, homestead, { x: P.x, z: P.z, zone: P.zone, level }, !!o?.realm.solo);
      if (lock || !o) {
        if (lock) say(lock);
        audio.deny();
        return false;
      }
      return heartbeat()
        .then(() => online === o ? (o.realm.backend as SoloBackend).craftAtHomestead(o.charId, o.worldId, id) : null)
        .then((res) => {
          if (online !== o || !res) return false;
          homestead = res.plot;
          setItems(res.items);
          audio.craft();
          codex.crafts++;
          // a realm homestead craft (vm_home_craft) will report the realm's count; the solo one has none
          noteRealmCrafts((res as { crafts?: unknown }).crafts);
          checkDeeds();
          say(item(res.made).name + " crafted at home.");
          push();
          return true;
        });
    }
    const r = RECIPES.find((x) => x.id === id);
    if (!r) return false;
    if (level < recipeLevel(r)) {
      say("You need to be level " + recipeLevel(r) + " to craft that.");
      audio.deny();
      return false;
    }
    const o = online;
    if (o) {
      if (healFull(r.out, r.n ?? 1, r.inputs)) return false;
      if (r.station !== "hand" && r.station !== stationNear) {
        say("That needs a " + STATION_NAMES[r.station].toLowerCase() + ".");
        audio.deny();
        return false;
      }
      if (!r.inputs.every((i) => countOf(items, i.id) >= i.n)) {
        say("Missing materials.");
        audio.deny();
        return false;
      }
      // the server checks the station from your last known position, so tell it where you are first
      if (r.station !== "hand") await heartbeat();
      if (online !== o) return false;
      return rpc<{ items: StackJson[]; made: string; crafts?: number }>("vm_craft", { p_recipe: id, p_station: stationNear })
        .then((res) => {
          if (online !== o) return false;
          setItems(res.items);
          const made = item(res.made);
          audio.craft();
          codex.crafts++;
          noteRealmCrafts(res.crafts);
          checkDeeds();
          say(made.name + " crafted" + (made.slot === "main" && !made.moveset.includes("pick") ? " and equipped" : ""));
          if (made.id === "wpn_stone_knife") {
            audio.quest();
            setTimeout(() => say("Show Tanic your knife."), 1800);
          }
          return true;
        });
    }
    const res = tryCraft(items, id, stationNear, uid, level);
    if (!res.ok) {
      say(res.reason === "full" ? HEAL_FULL + "." : res.reason === "station" ? (r.station === "forge" ? "That needs Mara's forge." : "That needs the workbench.") : "Missing materials.");
      audio.deny();
      return false;
    }
    items = res.items;
    const made = res.made ? item(res.made) : null;
    if (made && made.slot !== "none" && made.id !== "wpn_stone_pick" && made.id !== "wpn_copper_pick") {
      const s = items.find((x) => x.def === made.id);
      if (s) items = equip(items, s.uid);
    }
    syncGear();
    audio.craft();
    codex.crafts++;
    checkDeeds();
    say((made?.name ?? "Item") + " crafted" + (made?.slot === "main" ? " and equipped" : ""));
    if (made?.id === "wpn_stone_knife") {
      audio.quest();
      setTimeout(() => say("Show Tanic your knife."), 1800);
    }
    push();
    return true;
  }

  function homesteadCraftList() {
    return BASE_RECIPES;
  }

  // ---- the recipe book: recipes and pieces show once their ingredients have been in hand
  const bookEntries = (): Learnable[] => [
    ...RECIPES.map((r) => ({ key: r.id, needs: r.inputs.map((i) => i.id) })),
    ...BASE_RECIPES.map((r) => ({ key: r.id, needs: r.inputs.map((i) => i.id) })),
    ...pieceKinds().map((k) => ({ key: bookPiece(k), needs: BUILD[k].cost.map(([id]) => id) })),
  ];
  const inHand = (id: string) => countOf(items, id) > 0 || (homeReady && storedCount(homestead, id) > 0);
  /** ids of the recipes in the book, in book order */
  function craftBook() {
    return [...RECIPES, ...BASE_RECIPES].filter((r) => inBook(codex, { key: r.id, needs: r.inputs.map((i) => i.id) })).map((r) => r.id);
  }
  function knownPieces(): PieceKind[] {
    return pieceKinds().filter((k) => inBook(codex, { key: bookPiece(k), needs: BUILD[k].cost.map(([id]) => id) }));
  }
  /** Learn what the bag and chests now allow (only when either changed); quiet just after a load. */
  let bookQuietUntil = 0;
  let bookSeen: unknown[] = [];
  function learnRecipes() {
    if (bookSeen[0] === items && bookSeen[1] === homestead && bookSeen[2] === homeReady && bookSeen[3] === codex) return;
    bookSeen = [items, homestead, homeReady, codex];
    const fresh = learn(codex, bookEntries(), inHand);
    if (!fresh.length) return;
    saveCodex(codexId, codex);
    if (performance.now() < bookQuietUntil || mode === "title") return;
    const names = fresh.map((k) => k.startsWith("piece:") ? BUILD[k.slice(6)]?.name ?? k : [...RECIPES, ...BASE_RECIPES].find((r) => r.id === k)?.name ?? k);
    const line = learntLine(names);
    if (line) queueMicrotask(() => say(line));
  }

  function doTrade(id: string) {
    const t = TRADES.find((x) => x.id === id);
    if (!t || healFull(t.get.id, t.get.n, t.give)) return;
    if (online) {
      if (!t.give.every((g) => countOf(items, g.id) >= g.n)) {
        say("You don't have enough.");
        audio.deny();
        return;
      }
      rpc<{ items: StackJson[] }>("vm_trade", { p_trade: id })
        .then((r) => {
          setItems(r.items);
          audio.pickup();
          say(`Traded for ${t.get.n} ${item(t.get.id).name}`);
          if (talk) talk = { ...talk, trades: tradeList() };
          push();
        })
        .catch(netError);
      return;
    }
    let next: Stack[] | null = items;
    for (const g of t.give) {
      next = next ? consume(next, g.id, g.n) : null;
    }
    if (!next) {
      say("You don't have enough.");
      audio.deny();
      return;
    }
    items = addItem(next, t.get.id, t.get.n, uid);
    audio.pickup();
    say(`Traded for ${t.get.n} ${item(t.get.id).name}`);
    if (talk) talk = { ...talk, trades: tradeList() };
    push();
  }

  // ------------------------------------------------------------ hunger (SURVIVAL-01)
  function setHunger(v: number, save = false) {
    hunger = clampHunger(v);
    codex.hu = Math.round(hunger * 10) / 10;
    const state = hungerState(hunger);
    if (state !== hungerSeen) {
      const worse = ["well_fed", "satisfied", "hungry", "starving"].indexOf(state) > ["well_fed", "satisfied", "hungry", "starving"].indexOf(hungerSeen);
      hungerSeen = state;
      if (worse && state === "hungry") say("You are getting hungry. Eat something, or cook at a fire.");
      if (worse && state === "starving") say("You are starving. You will not heal until you eat.");
    }
    if (save) {
      hungerSaveT = 0;
      saveCodex(codexId, codex);
    }
  }

  function tickMeal(dt: number) {
    if (!meal || !world) return;
    const at = world.anchors.gladeCamp;
    const line = meal.tick(dt, {
      night: nightfall(hour),
      key: codexId, level, hunger, bellDone: !!quests.q_bell?.done,
      full: roomFor(items, "cons_roast") < 1,
      held: mealHeld({ level, armoured: items.some((s) => s.equipped && ITEMS[s.def]?.kind === "armour" && ITEMS[s.def].slot !== "off" && ITEMS[s.def].defence > 0), castleBegun: isDone(quests, "q_cookie") || (quests.q_cookie?.s ?? 0) > 0 }),
      count: (id) => countOf(items, id), away: P.zone === "over" ? Math.hypot(P.x - at.x, P.z - at.z) : null,
    });
    if (line) say(line);
    // the first night by the fire: wolves leave you be in its light, as they do a Hound Bell (syncGear)
    P.calm = meal.guarded() || items.some((s) => s.equipped && s.def === "trk_hound_bell");
  }

  function tickHunger(dt: number, inCombat: boolean) {
    tickMeal(dt);
    setHunger(drainHunger(hunger, dt, inCombat));
    P.hp = starveHp(P.hp, P.maxHp, hunger, dt);
    if ((hungerSaveT += dt) >= 30) setHunger(hunger, true);
  }

  /** Fill the meter after the bag has given the food up (never before, so nothing is eaten twice or for free). */
  function fed(nourish: number, name: string, healed: number) {
    setHunger(hunger + nourish, true);
    if (!name.endsWith(" raw")) meal?.ate();
    if (nourish > 0) floater("+" + Math.round(nourish) + " food", P.x, P.y + 2.4, P.z, "info");
    say(`Ate ${name}.` + (healed > 0 ? ` +${healed} health.` : "") + ` ${hungerName(hunger)}.`);
  }

  function eatRaw(s: Stack) {
    const d = item(s.def);
    const plan = planEat(d.id, hunger, false, false);
    if (!plan.ok) return say("You are too full to eat.");
    const o = online;
    if (!o) {
      const next = consume(items, d.id, 1);
      if (!next) return;
      items = next;
      audio.pickup();
      fed(plan.nourish, d.name + " raw", 0);
      push();
      return;
    }
    // the realm only takes meals (vm_use); raw food is eaten from a single player save, or cooked first
    if (!o.realm.solo) return say(d.name + " needs cooking first. Take it to a cooking fire.");
    if (rawEating) return;
    rawEating = true;
    (o.realm.backend as SoloBackend).eatRawFood(o.charId, d.id, s.uid)
      .then((r) => {
        if (online !== o) return;
        setItems(r.items);
        audio.pickup();
        fed(foodOf(d.id)?.nourish ?? 0, d.name + " raw", 0);
      })
      .catch((e) => { if (online === o) netError(e); })
      .finally(() => { rawEating = false; push(); });
  }

  function useItem(id: string) {
    const s = items.find((x) => x.uid === id);
    if (!s) return;
    const d = item(s.def);
    if (d.kind !== "consumable" && isRawFood(d.id)) return eatRaw(s);
    if (d.kind === "consumable" && d.heal > 0) {
      const hurt = P.hp < P.maxHp;
      const food = foodOf(d.id);
      const plan = food ? planEat(d.id, hunger, hurt, true) : null;
      if (plan && !plan.ok) {
        say("You are too full to eat.");
        return;
      }
      if (!plan && !hurt) {
        say("Already whole.");
        return;
      }
      const next = consume(items, d.id, 1);
      if (!next) return;
      items = next;
      const heal = hurt ? makerHeal(d.heal, makerCrafts()) : 0;
      const healed = Math.min(heal, Math.ceil(P.maxHp - P.hp));
      const before = P.hp;
      const o = online;
      if (o) {
        // one bag item, one vm_use; the meter fills only once the save has taken it
        rpc<{ items: StackJson[]; heal?: number; maker_pct?: number }>("vm_use", { p_uid: id }, false)
          .then((r) => {
            setItems(r.items);
            if (plan?.ok && online === o) fed(food!.nourish, d.name, healed);
            // A realm that adds the Maker's Hands bonus itself (it reports maker_pct) saved its own heal: show that one,
            // so the next heartbeat neither loses a bonus nor reports one the realm did not give. An older realm reports
            // no maker_pct and is left exactly as before.
            if (online !== o || typeof r.maker_pct !== "number" || typeof r.heal !== "number" || r.heal === heal || P.hp <= 0) return;
            P.hp = makerReconcile(P.hp, before, heal, r.heal, P.maxHp);
            push();
          })
          .catch(netError);
      } else if (plan?.ok) fed(plan.nourish, d.name, healed);
      if (heal > 0) {
        P.hp = Math.min(P.maxHp, P.hp + heal);
        elementsVisuals.cast("Aegis", new THREE.Vector3(P.x, P.y + 1, P.z));
        floater("+" + heal, P.x, P.y + 2, P.z, "heal");
      }
      audio.pickup();
      if (!plan) say("Bandaged. +" + d.heal);
    } else if (d.slot !== "none") {
      // CB-16: the weapon this replaces becomes the alternate (veyrmarch.ff.cb16)
      if (ff("cb16") && d.slot === "main") setAlt(altAfterEquip(items, id, getAlt()));
      items = equip(items, id);
      if (online) rpc<{ items: StackJson[] }>("vm_equip", { p_uid: id }, false).then((r) => setItems(r.items)).catch(netError);
      syncGear();
      audio.ui();
    }
    push();
  }

  /** CB-16: remember the alternate weapon (alt_uid) beside this character, until the realm saves it (see the PR) */
  function setAlt(uid: string | null) {
    altUid = uid;
    try { if (uid) localStorage.setItem(altKey(), uid); else localStorage.removeItem(altKey()); } catch { /* storage may be off */ }
  }

  function swapWeapon() {
    if (!ff("cb16") || mode !== "play" || P.dead || riding) return;
    if (P.action !== "none" && P.action !== "charge") return;
    if (swapping(playTime - swapAt)) return;
    const plan = swapPlan(items, getAlt());
    if (!plan) { say("No second weapon"); return; }
    items = equip(items, plan.equipUid);
    if (online) rpc<{ items: StackJson[] }>("vm_equip", { p_uid: plan.equipUid }, false).then((r) => setItems(r.items)).catch(netError);
    setAlt(plan.newAlt);
    swapAt = playTime;
    P.holding = false;
    P.blocking = false;
    syncGear();
    audio.ui();
    push();
  }

  function quickHeal() {
    // a bandage first; without one, the weakest thing carried that heals
    const s = items.find((x) => x.def === "cons_bandage")
      ?? items.filter((x) => isHeal(x.def)).sort((a, b) => item(a.def).heal - item(b.def).heal)[0];
    if (s) useItem(s.uid);
    else say("Nothing to heal with. Craft bandages from fibre.");
  }

  /** Hotbar: select a slot. Weapons/tools equip through useItem; a consumable is only highlighted, and pressing its slot again uses it. */
  function hotbarSelect(i: number) {
    if (mode !== "play" || chestKey || building) return;
    if (i < 0 || i >= HOTBAR_SIZE) return;
    const id = hotbar[i];
    if (!id) return;
    const uid = resolveHotbarSlot(items, id);
    if (!uid) return;
    const d = item(id);
    if (hotbarSelected === i && d.kind === "consumable") { useItem(uid); return; }
    hotbarSelected = i;
    if (d.slot !== "none") useItem(uid);
    push();
  }

  function hotbarCycle(dir: 1 | -1) {
    if (mode !== "play" || chestKey || building) return;
    const filled = hotbar.map((id, idx) => (id ? idx : -1)).filter((x) => x >= 0);
    if (!filled.length) return;
    const at = filled.indexOf(hotbarSelected);
    const from = at < 0 ? (dir > 0 ? filled.length - 1 : 0) : at;
    hotbarSelect(filled[(from + dir + filled.length) % filled.length]);
  }

  /**
   * Hotbar: the player's own slot choices. Assigning moves the item from any
   * slot it already held; clearing leaves the slot empty (and empty it stays —
   * reconcile only refills a slot a dropped item vacated). Both persist per
   * character in localStorage and push a fresh HUD. Assign/clear validate
   * against the inventory, so a choice can never name an item not carried.
   */
  function hotbarAssign(slot: number, defId: string) {
    const basis = hotbarSaved ?? deriveHotbar(items);
    const next = assignHotbarSlot(basis, slot, defId, items);
    if (next === basis) return;
    hotbarSaved = next;
    saveHotbar();
    push();
  }

  function hotbarClear(slot: number) {
    const basis = hotbarSaved ?? deriveHotbar(items);
    const next = clearHotbarSlot(basis, slot);
    if (next === basis) return;
    hotbarSaved = next;
    saveHotbar();
    push();
  }

  // ------------------------------------------------------------ camera
  function titleCam() {
    camPos.set(-22, 9, -34);
    camera.position.copy(camPos);
    camera.lookAt(0, 4, 10);
  }
  function snapCam() {
    const tx = P.x;
    const tz = P.z;
    camPos.set(tx - Math.sin(camYaw) * camDist, P.y + 3, tz - Math.cos(camYaw) * camDist);
    camera.position.copy(camPos);
    post.cut();
  }

  function updateCamera(dt: number, rdt: number) {
    if (!world) return;
    // Keep portraits, the death scene and boss introductions on their original camera.
    const inWorld = mode !== "title" && mode !== "select" && mode !== "create" && mode !== "loading";
    const first = (view.first || (P.zone === "over" && !!digging?.snug)) && inWorld && !P.dead && !(introCam > 0 && introBoss && mode === "play");
    const returning = atEye && !first;
    if (returning) hands?.lower();
    if (atEye !== first) post.cut();
    atEye = first;
    clearLeaves(0);
    if (playerRig && (first || returning)) playerRig.group.visible = !first;
    const near = first ? 0.045 : 0.15;
    const goal = first ? view.fov : camera.aspect < 1 ? 70 : 60;
    if (camera.near !== near || camera.fov !== goal) {
      camera.near = near;
      camera.fov = !inWorld || reducedMotion.matches || FREEZE || Math.abs(camera.fov - goal) < 0.1
        ? goal : THREE.MathUtils.lerp(camera.fov, goal, 1 - Math.exp(-rdt * 23));
      camera.updateProjectionMatrix();
    }
    if (first) {
      updateLock(rdt);
      revealT = 0;
      const motion = reducedMotion.matches || FREEZE ? 0 : view.bob / 100;
      stride += (Math.min(1, P.speed / SPEEDS.walk) - stride) * (1 - Math.exp(-rdt * 10));
      const bob = motion * stride * Math.sin(P.phase * 2) * (P.sprint ? 0.045 : 0.026);
      const ceiling = ZONES[P.zone].indoor ? zones.get(P.zone)?.ceiling?.(P.x, P.z) ??
        (P.zone === "castle" && P.z > DUN.galleryZ1 + 6 ? Infinity : 6.6) : P.zone === "over" && digging?.near(P) ? digging.ceiling(P) : Infinity;
      // Stay on the resolved player centre, never advance the lens through
      // a wall or interpolate across a corner. Clamp separately for stairs.
      const y = eyeHeight(P.y, excavatedFloor(P.x, P.z, P.y), ceiling, eyeStature, riding && steed ? steed.seat : null, bob);
      const at = P.zone === "over" && digging?.near(P) ? digging.eye(P, y) : P;
      camera.position.set(at.x, y, at.z);
      const jolt = reducedMotion.matches ? 0 : Math.min(0.025, shake * 0.08);
      shake = Math.max(0, shake - rdt * 1.6);
      camera.rotation.set(-camPitch + jolt, Math.PI + camYaw, 0, "YXZ");
      if (!building) {
        if (!hands) {
          hands = new FirstPerson(lookToHuman(look, armourLook(equippedDefs())));
          if (mainWeapon().family === "bow") prepareArrow(hands);
        }
        const weapon = mainWeapon();
        hands.equip(heldMain, heldOff, weapon.family === "bow");
        hands.pose(P, weapon.family, rdt, camYaw, camera.aspect, stride, reducedMotion.matches, miningSwing);
      }
      return;
    }
    if (mode === "title") {
      const t = performance.now() / 1000;
      const a = t * 0.04 + 2.2;
      camPos.set(Math.cos(a) * 30, 10 + Math.sin(t * 0.1) * 2, Math.sin(a) * 30 - 4);
      camera.position.lerp(camPos, 1 - Math.exp(-rdt * 2));
      camera.lookAt(0, 3.5, 4);
      return;
    }
    if (mode === "select") {
      // same framing as create: the character stands right of the panel, the
      // camera fixed — dragging turns the character (previewSpin), not the camera
      const yaw = P.yaw;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      camPos.set(P.x + fx * 3.1, P.y + 1.45, P.z + fz * 3.1);
      camera.position.copy(camPos);
      camera.lookAt(P.x - fz * 1.0, P.y + 1.0, P.z + fx * 1.0);
      return;
    }
    if (mode === "create") {
      const yaw = P.yaw;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      // stand in front of the character; aim a little to its right so it sits right of the panel
      camPos.set(P.x + fx * 3.1, P.y + 1.45, P.z + fz * 3.1);
      camera.position.copy(camPos);
      camera.lookAt(P.x - fz * 1.0, P.y + 1.0, P.z + fx * 1.0);
      return;
    }
    const portrait = canvas.clientHeight > canvas.clientWidth;
    const camBoss = zoneBoss();
    const bossOn = camBoss && camBoss.fighting;
    const camGoal = portrait ? 7.2 : bossOn ? 7.4 : ZONES[P.zone].indoor ? 5.4 : 5.8;
    if (camHold !== null) camDist = camHold;
    else if (camSnap) { camDist = camGoal; camSnap = false; }
    else camDist += (camGoal - camDist) * (FREEZE ? 1 : Math.min(1, rdt * 2)); // GX-A01 close camera (dev hook)
    lookT += rdt;
    // a frozen view keeps the boom where it was put: no reveal pan, no drift back, no pull-in behind a wall
    if (FREEZE) revealT = lookT = 0;
    const moving = Math.hypot(P.vx, P.vz) > 0.5;
    if (lookT > 1.6 && moving && P.action === "none") {
      const tgtYaw = Math.atan2(P.vx, P.vz);
      const diff = Math.atan2(Math.sin(tgtYaw - camYaw), Math.cos(tgtYaw - camYaw));
      if (Math.abs(diff) < 2.6) camYaw += diff * Math.min(1, rdt * 0.9);
    }
    if (revealT > 0) {
      revealT -= rdt;
      const ty = Math.atan2(0 - P.x, 186 - P.z);
      const diff = Math.atan2(Math.sin(ty - camYaw), Math.cos(ty - camYaw));
      camYaw += diff * Math.min(1, rdt * 2.5);
      camPitch += (-0.12 - camPitch) * Math.min(1, rdt * 2.5);
      if (revealT <= 0) lookT = 0;
    } else if (lookT > 2.5 && camPitch < 0.22) camPitch += (0.3 - camPitch) * Math.min(1, rdt * 1.2);
    updateLock(rdt);
    if (bossOn && !lockOn && lookT > 1.2) {
      const by = Math.atan2(camBoss!.x - P.x, camBoss!.z - P.z);
      const diff = Math.atan2(Math.sin(by - camYaw), Math.cos(by - camYaw));
      if (Math.abs(diff) > 0.45) camYaw += diff * Math.min(1, rdt * 1.6);
    }
    camTgt.set(P.x, P.y + 1.55, P.z);
    const cp = Math.cos(camPitch);
    let dist = camDist;
    const dirX = -Math.sin(camYaw) * cp;
    const dirZ = -Math.cos(camYaw) * cp;
    const dirY = Math.sin(camPitch);
    let lift = 0;
    const close = bossOn && !!camBoss.hides; // The Shift Below only: rocks all round, so the camera comes in rather than up
    for (let s = 0.6; s <= camDist && !FREEZE; s += 0.3) {
      const x = camTgt.x + dirX * s;
      const z = camTgt.z + dirZ * s;
      const mineWall = (P.zone === "mine" && (z < 0.75 || z > 86.25 || blockedAt(x, z))) || (isCave(P.zone) && (z < CAVE_DAYLIGHT_Z + 0.6 || blockedAt(x, z)));
      const rock = close && camBoss.hides!(x, camTgt.y + dirY * s, z);
      if (mineWall || rock || env.col.hit(x, z, 0.25)) {
        dist = mineWall ? Math.max(0.25, s - 0.65) : Math.max(close ? 1.3 : 2.4, s - 0.35);
        if (!mineWall) lift = close ? 0 : (camDist - dist) * 0.55;
        break;
      }
    }
    const right = { x: -Math.cos(camYaw), z: Math.sin(camYaw) };
    const pit = P.zone === "over" && digging?.near(P) ? digging : null, inPit = !!pit?.under(P);
    if (pit) {
      dist = Math.min(dist, pit.boom(camTgt, dirX, dirY, dirZ, dist));
      if (inPit) lift = 0;
    }
    const shoulder = portrait || inPit ? 0 : 0.45;
    let x = camTgt.x + dirX * dist + right.x * shoulder;
    let z = camTgt.z + dirZ * dist + right.z * shoulder;
    let y = camTgt.y + dirY * dist + lift;
    const g = inPit ? -Infinity : (pit ? pit.cameraFloor(x, z, y) : groundAt(x, z)) + 0.5;
    if (y < g) y = g;
    if (P.zone === "castle" && !(P.z > DUN.galleryZ1 + 6)) y = Math.min(y, 6.6);
    else if (ZONES[P.zone].indoor && P.zone !== "castle") y = Math.min(y, zones.get(P.zone)?.ceiling?.(P.x, P.z) ?? 6.6);
    const rock = FREEZE ? undefined : zones.get(P.zone)?.rock;
    if (rock) ({ x, y, z } = clearView(camTgt, { x, y, z }, rock));
    const k = returning ? 1 : 1 - Math.exp(-rdt * (inPit ? 22 : 10));
    camPos.x += (x - camPos.x) * k;
    camPos.y += (y - camPos.y) * k;
    camPos.z += (z - camPos.z) * k;
    if (rock) clearView(camTgt, camPos, rock); // easing round a corner may not cut through it
    camera.position.copy(camPos);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.6;
      camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      shake = Math.max(0, shake - rdt * 1.6);
    }
    x = camTgt.x + right.x * shoulder * 0.9;
    z = camTgt.z + right.z * shoulder * 0.9;
    camera.lookAt(x, camTgt.y, z);
    if (introCam > 0 && introBoss && mode === "play" && !P.dead) {
      introCam -= rdt;
      const u = 1 - introCam / INTRO_CAM;
      // ease in over the first quarter, hold, and hand back over the last quarter
      const w = Math.min(1, u / 0.22, (1 - u) / 0.22);
      const e = w * w * (3 - 2 * w);
      const bx = introBoss.x;
      const bz = introBoss.z;
      const size = introBoss.def.r ? Math.min(3.2, 1.6 + introBoss.def.r * 0.12) : 2;
      const a0 = Math.atan2(P.x - bx, P.z - bz) + (u - 0.5) * 0.7;
      const rad = size * 2.6 - u * 0.8;
      const ix = bx + Math.sin(a0) * rad;
      const iz = bz + Math.cos(a0) * rad;
      const iy = Math.max(groundAt(ix, iz) + 0.6, introBoss.y + size * 0.45);
      const here = camera.position.clone();
      camera.position.set(here.x + (ix - here.x) * e, here.y + (iy - here.y) * e, here.z + (iz - here.z) * e);
      camera.lookAt(x + (bx - x) * e, camTgt.y + (introBoss.y + size * 0.85 - camTgt.y) * e, z + (bz - z) * e);
    } else introCam = 0;
    clearLeaves(camera.position.distanceTo(camTgt));
    void dt;
  }

  // ------------------------------------------------------------ lighting
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const zen = new THREE.Color();
  const hor = new THREE.Color();
  const fogC = new THREE.Color();
  const sunDir = new THREE.Vector3();
  const sunNdc = new THREE.Vector3();
  const moonKey = new THREE.Vector3(...MOON_KEY).normalize();
  /** the lighting actually applied, eased toward each frame's computed values (PERF-FLICKER) */
  let sunGap = 0;
  const litEased = { ready: false, zone: "" as string, sunI: 0, hemiI: 0, sky: 1, sunC: new THREE.Color(), hemiC: new THREE.Color(), hemiG: new THREE.Color(), zen: new THREE.Color(), hor: new THREE.Color(), dir: new THREE.Vector3(0, 1, 0) };
  // PERF-01: updateLighting ran a linear child scan, a fresh grade object and a fresh sorted
  // light-candidate list on every frame. The window mesh is looked up once, the night grade is one
  // reused object, and the light list is re-sorted at most 4x/s (or on zone / day-night change).
  let windowMesh: THREE.Mesh | undefined;
  let windowMeshSearched = false;
  let hearthLamps = 0; // the lamp level, kept for the homes' chimneys
  const nightGrade = { ...DEFAULT_GRADE };
  const blendGrade = { ...DEFAULT_GRADE };
  let lightCands: { p: THREE.Vector3; fire: boolean }[] = [];
  let lightCandsT = -1;
  let lightCandsX = 0;
  let lightCandsZ = 0;
  let lightCandsZone: ZoneId | null = null;
  let lightCandsNight = false;
  const airGlow = new THREE.Color();
  const envGround = new THREE.Color();
  function lerpHex(a: number, b: number, t: number, out: THREE.Color) {
    return out.copy(cA.setHex(a)).lerp(cB.setHex(b), t);
  }

  function updateLighting(rdt: number) {
    if (!world) return;
    const h = mode === "title" || mode === "select" || mode === "create" ? 8.2 : hour;
    const morning = h < 12;
    let i = 0;
    while (i < TIME_KEYS.length - 2 && TIME_KEYS[i + 1].h <= h) i++;
    const a = TIME_KEYS[i];
    const b = TIME_KEYS[i + 1];
    const t = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
    const el = THREE.MathUtils.lerp(a.el, b.el, t);
    const dayK = THREE.MathUtils.clamp((el + 4) / 14, 0, 1);
    const azi = ((h - 6) / 14) * Math.PI;
    const elR = THREE.MathUtils.degToRad(el);
    sunDir.set(Math.cos(azi) * Math.cos(elR), Math.sin(elR), -Math.sin(azi) * Math.cos(elR) - 0.25);
    sunDir.normalize();
    lerpHex(a.sun, b.sun, t, sun.color);
    sun.intensity = THREE.MathUtils.lerp(a.si, b.si, t);
    lerpHex(a.hs, b.hs, t, hemi.color);
    lerpHex(a.hg, b.hg, t, hemi.groundColor);
    hemi.intensity = THREE.MathUtils.lerp(a.hi, b.hi, t);
    lerpHex(a.zen, b.zen, t, zen);
    lerpHex(a.hor, b.hor, t, hor);
    lerpHex(a.fog, b.fog, t, fogC);
    let exposure = THREE.MathUtils.lerp(a.ex, b.ex, t);
    const profile = ATMOSPHERE[P.zone] ?? ATMOSPHERE.over;
    let density = profile.fog;
    const reg = region ?? "hearthfen";
    // the Keep's courtyards and broken ring are open to a grey rain sky (a high ceiling there)
    const openSky = ZONES[P.zone].indoor && P.zone !== "castle" && (zones.get(P.zone)?.ceiling?.(P.x, P.z) ?? 0) >= 10;
    if (ZONES[P.zone].indoor && mode !== "title" && openSky) {
      sun.color.setHex(0xc8d0dc);
      sun.intensity = 0.45 + 0.4 * dayK;
      hemi.color.setHex(0x9aa4b4);
      hemi.groundColor.setHex(0x2a2a30);
      hemi.intensity = 0.7 + 0.3 * dayK;
      zen.setHex(0x3a4250);
      hor.setHex(0x6a7280);
      fogC.setHex(0x3a4048);
      density = 0.02;
      // LIGHTING-01: was 1.5 — interiors must never expose brighter than the
      // daylight outside; the open-sky roof already lets the sun in.
      exposure = 0.95;
      sunDir.set(0.3, 0.9, -0.3).normalize();
    } else if (ZONES[P.zone].indoor && mode !== "title") {
      const court = P.zone === "castle" && P.z > DUN.galleryZ1 + 4;
      sun.color.setHex(court ? 0xffc890 : 0xffb070);
      sun.intensity = court ? 1.1 : 0.45;
      hemi.color.setHex(0x9a8c7c);
      hemi.groundColor.setHex(0x3a3028);
      hemi.intensity = 0.6;
      zen.setHex(0x3a3050);
      hor.setHex(0xb07a5a);
      fogC.setHex(court ? 0x4a3438 : 0x1e1814);
      density = court ? 0.012 : 0.03;
      // LIGHTING-01: was 1.15 (court) / 1.32 — an interior lit by torches and
      // a dim sun must read darker than the overworld, not brighter.
      exposure = 0.95;
      sunDir.set(0.35, 0.9, -0.25).normalize();
    } else {
      if (reg === "forest" || reg === "castle") {
        density = 0.0105;
        fogC.lerp(cA.setHex(0x8a9068), 0.18 * dayK);
      } else if (reg === "kingdom" || reg === "gate" || reg === "bridge") density = profile.fog;
    }
    // Medium and above: the sun's lead over the shade, and the lens to suit it (look/daylight.ts)
    let envShare = 1, shadeFill = 0;
    const roofed = !!ZONES[P.zone].indoor && mode !== "title", key = keyShare(el);
    if (!roofed) sun.intensity *= key.k;
    if (quality !== "low") {
      const d = roofed ? roomLight(P.zone) : daylight(h);
      sun.intensity *= d.sun;
      hemi.intensity *= d.hemi;
      hemi.color.lerp(cA.copy(hemi.color).multiply(cB.fromArray(SKY_FILL)), d.blue);
      envShare = d.env;
      shadeFill = d.fill;
      const ev = d.ev + (roofed ? 0 : lens(P.zone) * dayK);
      exposure *= 2 ** ev;
      fogC.multiplyScalar(2 ** (ev * -0.35)); // the haze keeps most of its place in the picture
    }
    // a zone may bring its own air: Blackwood mist, the Mire's green murk, rain over the Keep
    const zf = mode !== "title" && mode !== "select" && mode !== "create" && !openSky ? zones.get(P.zone)?.fog : undefined;
    if (zf) {
      // a zone's own air keeps its colour but follows the sun down: a fixed mid-grey mist would glow pale all night
      cA.setHex(zf.color);
      if (!ZONES[P.zone].indoor) cA.multiplyScalar(THREE.MathUtils.lerp(0.28, 1, dayK));
      fogC.lerp(cA, ZONES[P.zone].indoor ? 1 : Math.min(1, profile.fogMix + 0.18 * dayK));
      density = THREE.MathUtils.lerp(zf.density, profile.fog, profile.haze * 0.35);
    }
    const zs = mode !== "title" && mode !== "select" && mode !== "create" && !ZONES[P.zone].indoor ? zones.get(P.zone)?.sky : undefined;
    if (zs) {
      zen.lerp(cA.setHex(zs.zen), zs.mix);
      hor.lerp(cA.setHex(zs.hor), zs.mix);
      sun.color.lerp(cA.setHex(zs.sun), zs.mix);
      sun.intensity *= zs.dim;
    }
    // WEATHER-01: what the sky is doing now, eased; then its hand on the light
    const menu = mode === "title" || mode === "select" || mode === "create";
    const live = requestedWeather !== "zone";
    let wxTo: Weather = CLEAR;
    wxCold = requestedWeather === "snow" || !!CLIMATE[P.zone]?.cold;
    if (live && !menu) {
      if (requestedWeather === "live") {
        // world time that never runs backwards: the server's day, plus midnights this client has seen since
        const dayNow = online?.day ?? 0;
        if (dayNow !== wxDayWas) { wxDayWas = dayNow; wxWraps = 0; }
        else if (wxHourWas >= 0 && hour < wxHourWas - 12) wxWraps++;
        wxHourWas = hour;
        const climate = CLIMATE[P.zone] ?? CLIMATE[WX_LAND[P.zone] ?? ""];
        if (climate) {
          const seed = weatherSeed(online?.worldId ?? "solo"), at = (dayNow + wxWraps) * 24 + hour;
          wxTo = weatherAt(seed, at, climate);
          wxCold = freezing(seed, at, climate);
        }
      } else wxTo = fixedWeather(requestedWeather as WeatherLabel);
    }
    // a sky held by a script is there at once; only the world's own weather drifts in
    if (menu || !live) Object.assign(wx, CLEAR);
    else if (requestedWeather !== "live") Object.assign(wx, wxTo);
    else if (lightCut) Object.assign(wx, wxTo); // hours have gone by unseen: the front has already arrived
    else stepToward(wx, wxTo, rdt);
    /** under the sky itself: the open lands, and the roofless courts of the Keep */
    const wxOpen = live && !menu && (!ZONES[P.zone].indoor || openSky);
    /** the authored grey of an open court already is an overcast sky; only the open lands are dimmed */
    const wxLit = wxOpen && !ZONES[P.zone].indoor;
    const cover = wxLit ? wx.cloud : 0;
    // the moon's shape and light follow the world's day; wxWraps covers midnights the server has not sent yet
    const moon = moonPhase((online?.day ?? 0) + wxWraps, h);
    if (wxLit) {
      const m = moonlight(moon.lit, 1 - dayK);
      sun.intensity *= m.key;
      hemi.intensity *= m.fill;
    }
    if (cover > 0.01) {
      const k = cover * (0.45 + 0.55 * dayK);
      wxGrey.setHex(0x8d959f).lerp(cA.setHex(0x4b5159), wx.storm).multiplyScalar(0.12 + 0.88 * dayK);
      sun.intensity *= 1 - 0.62 * k;
      sun.color.lerp(cA.setHex(0xcfd6de), k * 0.6);
      hemi.intensity *= 1 - 0.2 * k - 0.1 * wx.storm * dayK;
      zen.lerp(wxGrey, cover * 0.85);
      hor.lerp(wxGrey, cover * 0.8);
      fogC.lerp(wxGrey, Math.min(1, cover * (0.5 + 0.35 * wx.storm))); // a storm's air is as dark as its sky, or the far trees stand out pale against it
      exposure *= 1 - 0.1 * k;
    }
    if (wxOpen && (wx.fog > 0.01 || wx.precip > 0.01)) {
      fogC.lerp(wxGrey.setHex(0x9aa2a8).lerp(cA.setHex(0x646b74), wx.storm).multiplyScalar(0.15 + 0.85 * dayK), Math.min(0.6, wx.fog * 0.6));
      // mist thickens the air, but never past what the Mire already is
      density = Math.max(density, Math.min(0.04, density * (1 + wx.fog * 2.4 + wx.precip * 0.7)));
    }
    // PERF-FLICKER: the key light, the ambient and the sky colours above are recomputed from scratch every frame and
    // jump wherever their inputs jump (stepping under the Keep's open-sky courtyards and back, a zone's own sky mix),
    // which flashed the whole picture for a frame. They now ease toward the computed values like fog and exposure do;
    // a new zone, the menus and the frozen benchmark views still take them at once. The weather's cloud cover above is
    // part of what is eased; its lightning below is added after, so a flash stays a flash.
    {
      const snapLit = !litEased.ready || litEased.zone !== P.zone || mode === "title" || mode === "create" || lightCut || BENCH || FREEZE;
      const k = snapLit ? 1 : 1 - Math.exp(-rdt * 3);
      litEased.sky += ((!ZONES[P.zone].indoor || openSky || mode === "title" ? 1 : 0) - litEased.sky) * k;
      litEased.ready = true;
      litEased.zone = P.zone;
      litEased.sunI += (sun.intensity - litEased.sunI) * k;
      litEased.hemiI += (hemi.intensity - litEased.hemiI) * k;
      sun.intensity = litEased.sunI;
      hemi.intensity = litEased.hemiI;
      sun.color.copy(litEased.sunC.lerp(sun.color, k));
      hemi.color.copy(litEased.hemiC.lerp(hemi.color, k));
      hemi.groundColor.copy(litEased.hemiG.lerp(hemi.groundColor, k));
      zen.copy(litEased.zen.lerp(zen, k));
      hor.copy(litEased.hor.lerp(hor, k));
      sunGap = snapLit ? 0 : litEased.dir.angleTo(sunDir); // how far the eased sun still is from this hour's
      sunDir.copy(litEased.dir.lerp(sunDir, k).normalize());
    }
    // lightning: a flash on the lens and across the land, then the thunder some seconds behind it
    if (live && !menu && wx.storm > 0.3) {
      boltT -= rdt;
      if (boltT <= 0) {
        boltT = lightningGap(wx.storm, Math.random());
        thunderIn = 0.4 + Math.random() * 2.8;
        if (wxOpen) {
          boltGlow = 1;
          if (!CALM_FLASH) post.flash(0xdfe6ff, 0.22 + 0.18 * Math.random());
        }
      }
    }
    if (thunderIn >= 0) {
      thunderIn -= rdt;
      if (thunderIn < 0) audio.thunder();
    }
    if (boltGlow > 0) {
      boltGlow = Math.max(0, boltGlow - rdt * (CALM_FLASH ? 1.2 : 3.2));
      hemi.intensity += boltGlow * boltGlow * (CALM_FLASH ? 0.35 : 1.1);
    }
    shared.wind.value += ((live ? 0.75 + wx.wind * 1.5 : 1) - shared.wind.value) * Math.min(1, rdt * 0.8);
    if (requestedWeather === "live" && !menu) {
      wxLineT -= rdt;
      const label = weatherLabel(wxTo, wxCold);
      if (label !== wxLabel && wxLineT <= 0) {
        const line = weatherLine(wxLabel, label);
        wxLabel = label;
        if (line && wxOpen && mode === "play") { say(line); wxLineT = 45; }
      }
    } else wxLabel = weatherLabel(wx);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.lerp(fogC, lightCut ? 1 : Math.min(1, rdt * 2));
    fog.density += (density - fog.density) * (lightCut ? 1 : Math.min(1, rdt * 1.5));
    renderer.toneMappingExposure += (exposure - renderer.toneMappingExposure) * (lightCut ? 1 : Math.min(1, rdt * 2));
    if (lightCut) post.settleGrade();
    const cutNow = lightCut;
    lightCut = false;
    sky.set({ sunDir, sunColor: sun.color, night: 1 - dayK, time: wallT(), cloud: cover, storm: wx.storm, haze: fog.color, exposure: renderer.toneMappingExposure, morning, moonAngle: moon.angle, bare: clouds.mesh.visible });
    clouds.update({ level: quality === "low" || roofed || openSky ? 0 : gfx.clouds, time: wallT(), frame: frameN, sunDir, haze: fog.color, dayK, overcast: cover, share: zs ? 1 - zs.mix : 1, exposure: renderer.toneMappingExposure, day: skyMood(((online?.day ?? 0) + wxWraps) * 24 + h) });
    setSkyShade(roofed ? 0 : 0.4 + 0.22 * dayK); // what trees and eaves take from the sky's light; at night less, so a wood can still be walked
    // fireflies keep to the green lands, after dark and out of the rain; Low goes without their draw call
    const flyLand = !menu && quality !== "low" && (P.zone === "over" || P.zone === "kingdom" || P.zone === "hunt" || P.zone === "mire");
    fireflies.update(wallT(), P.x, P.z, flyLand ? skyPhase(1 - dayK, 0, morning).fireflies * (1 - Math.min(1, wx.precip * 3)) : 0, zones.get(P.zone)?.groundAt ?? (() => P.y));
    // environment light. Medium/High outdoors: the sky overhead (it darkens and colours itself with the hour, the
    // zone sky and the cloud deck). Low and interiors: the sunset HDR, dimmed with the sun so it does not light the night.
    const indoorNow = !!ZONES[P.zone]?.indoor;
    const hdrMean = hdrEnv?.userData.meanLum as number | undefined;
    let liveSky: SkyCapture | null = null;
    if (quality !== "low" && !indoorNow && hdrMean) {
      skyEnv ??= createSkyEnv(renderer, sky.dome, sky.deck);
      envGround.copy(hemi.groundColor).multiplyScalar(litEased.hemiI); // the eased level: a lightning flash must not be captured
      liveSky = skyEnv.update({ hour: h, key: `${P.zone}|${mode === "title" || mode === "select" || mode === "create"}|${Math.round(cover * 6)}`, dayK, sunDir, ground: envGround, settled: sunGap < 0.02 });
    }
    if (liveSky && hdrMean) {
      scene.environment = liveSky.texture;
      // same overall level as the HDR the lighting was tuned on (and #132's sun-down curve); colour and direction from the
      // sky. The level follows the clock, not the capture, or dusk would dim in steps
      scene.environmentIntensity = iblIntensity(dayK, false) * skyEnvGain(hdrMean, liveSky.meanLum) * skyEnvLift(dayK) * envGain * envShare;
    } else {
      scene.environment = hdrEnv;
      scene.environmentIntensity = iblIntensity(dayK, indoorNow) * envShare;
    }
    if (quality === "low" && skyEnv) { skyEnv.dispose(); skyEnv = null; }
    // LIVING-02: the wild animals read the same sky
    const wild = (env.sky ??= { dark: 0, foul: 0 });
    wild.dark = 1 - dayK;
    wild.foul = wxOpen ? Math.max(wx.precip, wx.storm, wx.fog) : 0;
    // haze lights up around a low sun; cloud and night put it out, and a roof keeps it out
    const lowSun = 1 - 0.7 * THREE.MathUtils.smoothstep(sunDir.y, 0.1, 0.85);
    airGlow.copy(fog.color).lerp(sun.color, 0.7).multiplyScalar(1.15);
    const spec = THREE.MathUtils.lerp(iblSpecular(true, fog.color), iblSpecular(false, fog.color), litEased.sky);
    setAir(sunDir, airGlow, 0.7 * dayK * lowSun * (1 - 0.8 * cover) * litEased.sky, litEased.sky, spec, shadeFill);
    alignEnvironment(scene, sunDir, liveSky ? liveSky.sunAzimuth : HDR_SUN_AZIMUTH);
    WATER.uWTime.value = wallT();
    const glint = waterLight(1 - dayK, cover, morning, moon.lit); // after sunset the creek mirrors the moon
    WATER.uWSun.value.copy(glint.moon ? MOON_DIR : sunDir);
    WATER.uWSunCol.value.copy(glint.moon ? MOON_GLINT : sun.color).multiplyScalar(glint.moon && ZONES[P.zone]?.indoor ? 0 : glint.strength);
    WATER.uWZenith.value.copy(zen);
    sky.mesh.position.copy(camera.position);
    // light shafts: only under an open sky, and only while the sun is in front of the lens
    sunNdc.copy(camera.position).addScaledVector(sunDir, 800).project(camera);
    const sunSeen = sunNdc.z < 1 && Math.abs(sunNdc.x) < 1.5 && Math.abs(sunNdc.y) < 1.5;
    const openAir = !ZONES[P.zone].indoor || openSky || mode === "title";
    post.setDaylight(ZONES[P.zone].indoor && mode !== "title" ? 0 : dayK);
    post.setSun(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5, sunSeen && openAir ? profile.shafts * (0.25 + 0.45 * (1 - Math.min(1, sunDir.y * 1.4))) * dayK : 0, sun.color);
    night = 1 - dayK;
    const baseGrade = mode === "title" || mode === "select" || mode === "create" ? DEFAULT_GRADE : (ZONE_GRADES[P.zone] ?? DEFAULT_GRADE);
    nightGrade.tint = 0x9aadd2;
    nightGrade.sat = baseGrade.sat * 0.82;
    nightGrade.contrast = 1.02; // the dark is in the light now, not in the grade: what the moon reaches stays readable
    nightGrade.vignette = Math.min(0.42, baseGrade.vignette + 0.1);
    nightGrade.bloom = baseGrade.bloom * 0.65;
    nightGrade.lift = 0;
    // Blend into the night grade across twilight instead of switching it at one instant. The old switch
    // (night > 0.35) put the full blue night grade on at about 19:05 and held it until 06:20, while the sun
    // was still 5 degrees up: on Medium and High a lit sunset measured almost as dark as midnight. It now
    // starts at the sunset key (night 0.5, sun 3 degrees up) and is complete when the sun is 4 degrees under.
    const ng = THREE.MathUtils.smoothstep(night, 0.5, 1);
    blendGrade.tint = cA.setHex(baseGrade.tint).lerp(cB.setHex(nightGrade.tint), ng).getHex();
    blendGrade.sat = THREE.MathUtils.lerp(baseGrade.sat, nightGrade.sat, ng);
    blendGrade.contrast = THREE.MathUtils.lerp(baseGrade.contrast, nightGrade.contrast, ng);
    blendGrade.vignette = THREE.MathUtils.lerp(baseGrade.vignette, nightGrade.vignette, ng);
    blendGrade.bloom = THREE.MathUtils.lerp(baseGrade.bloom, nightGrade.bloom, ng);
    blendGrade.lift = THREE.MathUtils.lerp(baseGrade.lift, nightGrade.lift, ng);
    const gradeNow = blendGrade;
    post.setGrade(gradeNow);
    if (!live) {
      // scripted runs: each zone's fixed air, as before WEATHER-01 (rain over the Keep, nothing elsewhere)
      const weatherKind: WeatherKind = P.zone === "keep" ? "rain" : "clear";
      weather.setWeather(weatherKind, 0.3, 0);
      post.setWeatherGrade(weatherKind === "rain" ? { tint: profile.weatherTint, haze: profile.haze, lift: -profile.haze * 0.02 } : {});
    } else {
      const wet = wxOpen && !(P.zone === "over" && digging?.snug) ? wx.precip : 0; // none falls under a dug roof
      weather.setWeather(wxCold ? "snow" : "rain", wet, wx.wind, wxOpen ? wx.fog : -1);
      // rain cools and flattens the grade it falls through (day or night), rather than replacing it
      if (wet > 0.05) {
        wxTint.setHex(gradeNow.tint);
        wxTint.lerp(cA.copy(wxTint).multiply(wxCool).multiply(cB.setHex(profile.weatherTint)), Math.min(1, wet));
        post.setWeatherGrade({ tint: wxTint.getHex(), lift: gradeNow.lift - 0.012 * wet });
      } else post.setWeatherGrade({});
    }
    const fx = mode === "play" || mode === "bag" || mode === "talk" || mode === "dead" || mode === "reward" || mode === "end" ? P.x : camera.position.x;
    const fz = mode === "play" || mode === "bag" || mode === "talk" || mode === "dead" || mode === "reward" || mode === "end" ? P.z : camera.position.z;
    // the maps follow the player, the close one leaning the way the camera looks (its back axis is the matrix's third column)
    const cm = camera.matrixWorld.elements;
    sunShadows.follow(key.moon && !ZONES[P.zone].indoor ? moonKey : sunDir, fx, fz, -cm[8], -cm[10]);
    const lamps = Math.max(skyPhase(night, 0, morning).lamps, wxLit ? gloomLamps(wx.precip, wx.storm) : 0); // rain brings the lights on
    hearthLamps = lamps;
    glowI.value = ZONES[P.zone].indoor ? 1.1 : 0.15 + lamps * 1.1;
    if (!windowMeshSearched) {
      windowMeshSearched = true;
      windowMesh = world.root.children.find((c) => c.name === "window") as THREE.Mesh | undefined;
    }
    if (windowMesh) (windowMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.15 + lamps * 1.6;
    for (const s of world.shafts) s.visible = P.zone === "over" && dayK > 0.5 && quality !== "low";
    (world.shafts[0]?.material as THREE.MeshBasicMaterial | undefined)?.opacity !== undefined &&
      // fades from zero where the shafts appear (dayK 0.5), so they do not pop in at a fixed hour
      ((world.shafts[0].material as THREE.MeshBasicMaterial).opacity = 0.1 * THREE.MathUtils.smoothstep(dayK, 0.5, 0.8) * (reg === "forest" ? 1 : 0.5));
    const litBoss = zoneBoss();
    const bossLit = litBoss && litBoss.stageLight && litBoss.active && litBoss.st !== "dead";
    stage.intensity += ((bossLit ? 60 : 0) - stage.intensity) * Math.min(1, rdt * 2);
    if (litBoss) stage.position.set(litBoss.x, litBoss.y + 6.5, litBoss.z - 1.5);
    // a hand lantern's worth of warm light around the player where there is no sky
    const dim = mode === "title" || mode === "select" || mode === "create" ? 0 : ZONES[P.zone].indoor ? (openSky ? 0.7 : 1) : Math.max(night * 0.45, digging?.glow ?? 0);
    // while a boss is being shown, the same light keys it from the camera so it is not a silhouette
    const keyed = introCam > 0.4;
    lantern.intensity += ((keyed ? 55 : dim * 7) - lantern.intensity) * (cutNow ? 1 : Math.min(1, rdt * 3));
    lantern.distance = keyed ? 26 : 13;
    if (keyed) lantern.position.set(camera.position.x, camera.position.y + 0.8, camera.position.z);
    else lantern.position.set(P.x, P.y + 2.1, P.z);
    // point lights: nearest fires (always) and lamps (at night). The candidate list is re-sorted at most
    // 4x/s (or on zone / day-night change / 2 m of movement); the four pool lights still retarget every frame.
    const lampsNow = !ZONES[P.zone].indoor && night > 0.3;
    const nowMs = performance.now();
    if (lightCandsZone !== P.zone || lightCandsNight !== lampsNow || nowMs - lightCandsT > 250 || Math.hypot(P.x - lightCandsX, P.z - lightCandsZ) > 2) {
      lightCandsT = nowMs;
      lightCandsX = P.x;
      lightCandsZ = P.z;
      lightCandsZone = P.zone;
      lightCandsNight = lampsNow;
      const zb = zones.get(P.zone);
      lightCands = [];
      for (const p of zb?.fires ?? []) lightCands.push({ p, fire: true });
      if (lampsNow) for (const p of zb?.lamps ?? []) lightCands.push({ p, fire: false });
      lightCands.sort((u, v) => u.p.distanceToSquared(camTgt) - v.p.distanceToSquared(camTgt));
    }
    const cands = lightCands;
    const tnow = wallT();
    lightPool.forEach((l, k) => {
      const c = cands[k];
      if (!c || c.p.distanceTo(camTgt) > 40 || quality === "low" && k > 1) {
        l.intensity = 0;
        return;
      }
      l.position.copy(c.p);
      l.color.setHex(c.fire ? 0xff8a40 : 0xffb060);
      const flick = 0.85 + Math.sin(tnow * 11 + k * 3) * 0.08 + Math.sin(tnow * 23 + k) * 0.06;
      // lamps join the list at night 0.3; their light rises from zero there instead of switching on at 3
      l.intensity = (c.fire ? (ZONES[P.zone].indoor ? 14 : 9 + night * 8) : 10 * THREE.MathUtils.smoothstep(night, 0.3, 0.7)) * flick;
      l.distance = c.fire ? 14 : 12;
    });
  }

  // ------------------------------------------------------------ the frame
  let last = performance.now();
  let raf = 0;
  let frames = 0;
  let frameN = 0;
  let autoT = 0;
  let autoFrames = 0;
  let autoTime = 0;
  let autoDrops = 0;
  let fpsT = 0;
  /** Xbox Safe Startup: when the scene behind a menu was last drawn, and how long the frame after that took */
  let drewAt = 0, menuCost = 0, drewLast = false;
  let smokeT = FREEZE ? Infinity : 0;
  let ambT = FREEZE ? Infinity : 0;
  let cullT = 0;
  let disposed = false;

  function playerUpdate(dt: number) {
    if (!world || !playerRig || !playerPoser) return;
    const t = env.time;
    // input
    let ix = stickX;
    let iy = stickY;
    if (heldBinding("forward")) iy += 1;
    if (heldBinding("back")) iy -= 1;
    if (heldBinding("right")) ix += 1;
    if (heldBinding("left")) ix -= 1;
    const mag = Math.min(1, Math.hypot(ix, iy));
    const playing = mode === "play" && !P.dead && !chestKey;
    const fy = Math.sin(camYaw);
    const fyz = Math.cos(camYaw);
    let wx = fy * iy - fyz * ix;
    let wz = fyz * iy + fy * ix;
    const wl = Math.hypot(wx, wz);
    if (wl > 0.001) {
      wx /= wl;
      wz /= wl;
    }
    if (!playing) {
      wx = wz = 0;
    }
    // timers
    P.iframe = Math.max(0, P.iframe - dt);
    P.comboT = Math.max(0, P.comboT - dt);
    P.emberCd = Math.max(0, P.emberCd - dt);
    P.stamT = Math.max(0, P.stamT - dt);
    P.regenT = Math.max(0, P.regenT - dt);
    if (P.blocking) P.blockT += dt;
    if (P.holding) {
      P.holdT += dt;
      if (P.holdT > 0.25 && P.action === "none" && playing) startAction("charge", 99, 99);
    }
    const inCombat = combatT > 0;
    // action progress
    const priorX = P.x, priorZ = P.z;
    let canMove = true;
    let speedMul = 1;
    if (P.action !== "none") {
      const was = P.at / P.dur;
      P.at += dt;
      const k = P.at / P.dur;
      swingCues(was, k);
      if (P.action === "dodge") {
        canMove = false;
        const sp = 9 * (1 - k * 0.55) * rollMul;
        const nx = P.x + P.dodgeX * sp * dt;
        const nz = P.z + P.dodgeZ * sp * dt;
        if (!blockedAt(nx, nz)) {
          P.x = nx;
          P.z = nz;
        }
      } else if (P.action === "charge") {
        speedMul = 0.35;
      } else if (P.action === "gather" || P.action === "cast" || P.action === "hurt" || P.action === "dead") {
        canMove = P.action === "cast";
        speedMul = 0.3;
      } else {
        canMove = k > 0.7;
        speedMul = 0.35;
        if (!P.hitDone && P.at >= P.dur * P.hitAt * 0.95) {
          const spL = swingSpecial && ff("cb13") ? specialOf(mainWeapon().family, swingSpecial) : undefined;
          const lunge = spL ? spL.lunge : P.action === "heavy" ? 2.4 : 1.5;
          P.kx += Math.sin(P.yaw) * lunge;
          P.kz += Math.cos(P.yaw) * lunge;
        }
      }
      if (!P.hitDone && P.at >= P.dur * P.hitAt) {
        P.hitDone = true;
        if (P.action.startsWith("light") || P.action === "heavy") resolveSwing();
        if (P.action === "cast") launchBolt();
        if (P.action === "gather" && pendingGather) {
          finishGather(pendingGather);
          pendingGather = null;
        }
        if (P.action === "gather" && pendingExcavation) {
          void applyEarth({ cut: pendingExcavation });
          pendingExcavation = null;
        }
        if (P.action === "gather" && pendingSkim) {
          pendingSkim = false;
          throwSkim();
        }
        if (P.action === "gather" && digSwing) {
          const pick = mainWeapon();
          digSwing = false;
          digging?.strike(P, pick.moveset.includes("pick") ? pick.tier : 0, level);
        }
        if (P.action === "gather" && pendingDress) {
          const m = pendingDress;
          pendingDress = null;
          if (m.carcass && m.zone === P.zone && m.distTo(P.x, P.z) < 3.2) dressCarcass(m, "dress");
        }
        if (P.action === "gather" && pendingRevive && online) {
          const r = online.remotes.get(pendingRevive);
          if (r && r.state.dead) {
            online.room.event({ k: "revive", to: pendingRevive, by: name }, true);
            sparks.burst(24, r.state.x, r.state.y + 1, r.state.z, 3, 0xffd28a, 1, 0.2, { up: 2, grav: -0.5 });
            audio.bell(0.12, 523);
            say("You pull " + r.name + " to their feet.");
          }
          pendingRevive = null;
        }
      }
      if (P.action !== "dead" && P.at >= P.dur) {
        const wasLight = P.action.startsWith("light");
        P.action = "none";
        if (wasLight) P.comboT = 0.45;
        if (wasLight && P.queued) {
          P.queued = false;
          attack(false);
        }
      }
    }
    // the steed comes at the whistle, and will not stay where it cannot go
    if (steedCallT > 0) {
      steedCallT -= dt;
      if (steedCallT <= 0) mount();
    }
    if (riding && (P.dead || online || ZONES[P.zone].indoor)) dismount();
    // movement
    // with the view held on a foe you circle it at a walk; Shift still breaks into a run
    const sprintWant = (mag > 0.92 && !lockOn) || sprintHeld || heldBinding("sprint");
    P.sprint = !riding && sprintWant && (!inCombat || P.stam > 5) && P.action === "none" && !P.blocking;
    // in the saddle a gallop is free on an open road; with foes about it tires you like a run
    const gallop = riding && sprintWant && (!inCombat || P.stam > 5);
    let target = 0;
    if (playing && canMove && mag > 0.08) {
      target = riding ? rideSpeed(Math.min(1, mag), gallop) : (P.sprint ? SPEEDS.sprint : SPEEDS.walk * Math.min(1, mag * 1.25)) * speedMul * tech.speedMul(playTime) * (zoneBoss()?.footing?.() ?? 1);
      if (P.blocking) target = Math.min(target, 2.0);
      const wet = P.zone === "over" ? world.terrain.waterAt(P.x, P.z) : (zones.get(P.zone)?.waterAt?.(P.x, P.z) ?? 0);
      if (wet > 0.3) target *= 0.7;
      if (soloSession() && packLoad(items) > LOAD_LIMIT) target *= 0.76;
    }
    if (P.sprint && inCombat && target > 0) {
      P.stam = Math.max(0, P.stam - 11 * (1 - marks.sprint) * dt);
      P.stamT = 0.4;
    }
    if (gallop && inCombat && target > 0) {
      P.stam = Math.max(0, P.stam - GALLOP_STAM * dt);
      P.stamT = 0.4;
    }
    const k = 1 - Math.exp(-dt * (target > 0 ? 10 : 14));
    P.vx += (wx * target - P.vx) * k;
    P.vz += (wz * target - P.vz) * k;
    if (P.action !== "dodge") {
      let nx = P.x + (P.vx + P.kx) * dt;
      let nz = P.z + (P.vz + P.kz) * dt;
      if (blockedAt(nx, nz) && !deepDown()) {
        nx = P.x;
        nz = P.z;
      }
      P.x = nx;
      P.z = nz;
    }
    P.kx *= Math.exp(-dt * 9);
    P.kz *= Math.exp(-dt * 9);
    // the weight in the hall: push it by walking into it
    if (P.zone === "castle" && dun && !flags.slab) {
      const wp = dun.weight.position;
      if (Math.abs(P.z - wp.z) < 1.3 && P.x < wp.x && P.x > wp.x - 1.6 && P.vx > 0.5) weightX = Math.min(9, weightX + P.vx * dt * 0.5);
    }
    const deep = deepDown();
    const solved = deep ? P : env.col.resolve(P.x, P.z, 0.42, P.y);
    P.x = solved.x;
    P.z = solved.z;
    {
      const zd = ZONES[P.zone];
      const pad = zd.indoor ? 0.5 : 6;
      P.x = Math.min(zd.ox + zd.bounds.maxX - pad, Math.max(zd.ox + zd.bounds.minX + pad, P.x));
      P.z = Math.min(zd.bounds.maxZ - pad, Math.max(zd.bounds.minZ + pad, P.z));
    }
    if (P.zone === "castle" && dun && !flags.slab) {
      const wp = dun.weight.position;
      if (Math.abs(P.z - wp.z) < 1.35 && Math.abs(P.x - wp.x) < 1.35) {
        if (Math.abs(P.x - wp.x) > Math.abs(P.z - wp.z)) P.x = wp.x + Math.sign(P.x - wp.x) * 1.35;
        else P.z = wp.z + Math.sign(P.z - wp.z) * 1.35;
      }
    }
    const cutField = P.zone === "over" ? world.terrain.excavation?.field : undefined;
    if (cutField && (cutField.near(priorX, priorZ) || cutField.near(P.x, P.z))) {
      const walked = cutField.walk(priorX, priorZ, P.x, P.z, P.y, eyeStature + 0.12);
      P.x = walked.x;
      P.z = walked.z;
      const y = excavatedFloor(P.x, P.z, P.y);
      P.y = homeView?.walkHeight(P.x, P.z, P.y, y) ?? y;
    } else if (P.zone === "over" && digging?.active && (digging.field.near(priorX, priorZ) || digging.near(P))) {
      digging.walk(priorX, priorZ, P);
      const y = digging.stand(P, dt);
      P.y = digging.under(P) ? y : homeView?.walkHeight(P.x, P.z, P.y, y) ?? y;
    } else {
      const y = groundAt(P.x, P.z);
      P.y = P.zone === "over" ? homeView?.walkHeight(P.x, P.z, P.y, y) ?? y : y;
    }
    const sp = Math.hypot(P.vx, P.vz);
    P.speed = sp;
    const lk = lockPos();
    const strafe = !riding && !!lk && !P.sprint && (P.action === "none" || P.action === "charge" || P.action === "cast");
    // Keep the same direction through a committed strike. Moving sideways or
    // backing away in first person should never turn a guard away from the foe.
    if ((view.first || (P.zone === "over" && digging?.snug)) && !riding && !strafe && (P.action === "none" || P.action === "charge")) P.yaw = camYaw;
    else if (strafe || (sp > 0.3 && (P.action === "none" || P.action === "charge" || P.action === "cast"))) {
      const want = strafe ? Math.atan2(lk!.x - P.x, lk!.z - P.z) : Math.atan2(P.vx, P.vz);
      const diff = Math.atan2(Math.sin(want - P.yaw), Math.cos(want - P.yaw));
      P.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * (riding ? STEED_TURN : 12));
    }
    // stamina, health, mana
    const regenMod = 1 + items.reduce((a, it) => a + (it.equipped && it.mod ? MODIFIERS[it.mod]?.regen ?? 0 : 0), 0);
    const fed = hungerEffects(hunger);
    if (P.stamT <= 0 && !(P.sprint && inCombat)) P.stam = Math.min(P.maxStam, P.stam + (P.blocking ? 10 : 32) * dt * (setWorn("hound") ? 1.25 : 1) * regenMod * tm.stamRegen * fed.stamRegen);
    if (P.maxMana > 0) P.mana = Math.min(P.maxMana, P.mana + (inCombat ? 1.2 : 3) * dt);
    if (!inCombat && P.regenT <= 0 && P.hp > 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 2 * fed.hpRegen * dt);
    if (playing && mode === "play") tickHunger(dt, inCombat);
    // footsteps
    P.phase = advanceHumanGait(P.phase, sp, P.sprint, dt);
    stepGait(playerGait, sp, P.yaw, dt);
    const footfall = stepIndex(P.phase / (2 * Math.PI), P.sprint);
    if (sp > 1 && footfall !== P.lastStep) {
      P.lastStep = footfall;
      const surf = surfaceAt(P.zone, P.x, P.z);
      audio.step(surf);
      if (P.sprint && !ZONES[P.zone].indoor && Math.random() < 0.5) dust.emit({ x: P.x, y: P.y + 0.1, z: P.z, vx: (Math.random() - 0.5) * 0.6, vy: 0.5, vz: (Math.random() - 0.5) * 0.6, life: 0.7, size: 0.35, grow: 0.4, color: 0x9a8a70, a: 0.35, grav: 0 });
    }
    // pose
    const g = playerRig.group;
    g.position.set(P.x, P.y, P.z);
    g.rotation.y = P.yaw + (mode === "select" ? previewSpin : 0);
    if (riding && steed) {
      steed.group.position.set(P.x, P.y, P.z);
      steed.group.rotation.y = P.yaw;
      steed.update(dt, sp);
      // the floor-sitting clip, lifted onto the saddle
      g.position.y += steed.seat - RIDER_HIP;
    }
    const armed = mainWeapon().id !== "wpn_fists";
    const isPick = mainWeapon().moveset.includes("pick");
    const hp = {
      t, move: riding ? 0 : sp / SPEEDS.walk * (P.sprint ? 1.45 : 1), phase: P.phase,
      action: P.action === "gather" && miningSwing ? "heavy" : P.action,
      style: mainWeapon().family === "bow" ? "bow" as const : mainWeapon().family === "staff" ? "staff" as const : undefined,
      at: P.action === "dead" ? P.at : P.at / P.dur, block: P.blocking && P.action === "none", armed: armed || isPick,
      // GX-D02: attacks peak where the combat data resolves the blow; foot planting and start/stop/turn blends while on foot
      strikeAt: P.action.startsWith("light") || P.action === "heavy" || (P.action === "gather" && miningSwing) ? P.hitAt : undefined,
      ...(riding ? {} : { plant: strideAmp(sp, P.sprint), lean: playerGait.lean, bank: playerGait.bank, brake: playerGait.brake }),
    };
    if (playerActor) poseAdventurer(playerActor, riding ? { ...hp, action: "sit" } : hp, dt);
    else poseHuman(playerPoser, hp, dt);
    playerSkin?.sync();
    trinketWear.update(items, playerRig, playerSkin, dt, hands?.["right"] ?? null);
  }

  function worldUpdate(dt: number, rdt: number) {
    if (!world) return;
    const t = env.time;
    shared.time.value = t;
    glowTime.value = t;
    for (const g of zoneGlowTimes.values()) g.value = t;
    if (P.zone !== "over" && P.zone !== "castle") zones.get(P.zone)?.update?.(dt, t);
    // nodes regrow
    for (const st of nodeState.values()) st.regrow = Math.max(0, st.regrow - dt);
    for (const n of zones.get(P.zone)?.nodes ?? []) {
      if (n.seam) {
        n.showDamage(nodeLeft(n));
        continue;
      }
      const st = nodeState.get(n.id);
      if (st && st.regrow <= 0) {
        nodeState.delete(n.id);
      }
      const left = nodeLeft(n);
      if (n.growTree) {
        n.growTree(left, dt);
        continue;
      }
      const target = left <= 0 ? 0.35 : 1;
      const s = n.mesh.scale.x + (target - n.mesh.scale.x) * Math.min(1, dt * 6);
      n.mesh.scale.setScalar(s);
    }
    woodcutting.update(dt, zones.get(P.zone)?.nodes, nodeLeft, (id) => nodeState.get(id)?.regrow ?? 0, P, chopping);
    world.yard.enter(online?.room);
    world.yard.update(dt, online?.room.cid ?? "me", P.zone === "over" && !P.dead ? P : null,
      livePeers().filter((q) => q.zone === "over" && !q.dead).map((q) => ({ id: q.cid ?? "", x: q.x, y: q.y, z: q.z })),
      online?.room.peers.size ? (ev) => online?.room.event(ev) : undefined);
    // water and gate
    if (P.zone === "over") {
      riverBodies.length = 0;
      riverBodies.push(P);
      if (online) for (const r of online.remotes.values()) if (r.state.zone === "over" && r.live(performance.now())) riverBodies.push(r.rig.group.position);
      // by the river's own clock, not the capped frame: on a slow phone its fish still settle when they do for everybody else
      const since = riverClock() - riverScene.now;
      riverScene.now += since;
      riverScene.dt = dt && Math.max(dt, Math.min(0.2, since));
      riverScene.eye = P;
      riverScene.eyeY = P.y;
      riverScene.dark = env.sky?.dark ?? 0;
      riverScene.foul = env.sky?.foul ?? 0;
      riverScene.rain = env.sky ? wx.precip : 0;
      riverScene.quality = quality;
      riverScene.finds = world.nodes;
      world.stream.update(dt, env.sky ? wx.precip : 0);
      world.riverLife.update(riverScene, riverSplash);
    }
    world.gate.sealMat.uniforms.uTime.value = t;
    if (gateOpening) {
      gateT += dt;
      const k = Math.min(1, gateT / 3.5);
      world.gate.sealMat.uniforms.uOpen.value = k * 1.3;
      world.gate.doorL.rotation.y = -1.35 - k * 0.1;
      world.gate.doorR.rotation.y = 1.35 + k * 0.1;
      if (gateT > 3.6 && !flags.gate) {
        flags.gate = true;
        gateOpening = false;
        audio.quest();
        say("The Green Gate is open. Walk the wheat east to Harrenvale.");
      }
    } else if (flags.gate) {
      world.gate.sealMat.uniforms.uOpen.value = 1.3;
      world.gate.doorL.rotation.y = -1.45;
      world.gate.doorR.rotation.y = 1.45;
    } else {
      world.gate.sealMat.uniforms.uOpen.value = 0;
      world.gate.doorL.rotation.y = -1.35;
      world.gate.doorR.rotation.y = 1.35;
    }
    world.gate.seal.visible = !flags.gate;
    // bell, sails, key, banners, toy blocks
    secondBell?.update(dt, { who: codexId, zone: P.zone, x: P.x, z: P.z, camX: camera.position.x, camZ: camera.position.z, hour, playing: mode === "play", cookie: cookieDown() });
    if (ringT > 0) ringT -= dt;
    world.bell.rotation.x = ringT > 0 ? Math.sin(t * 7) * 0.45 * (ringT / 3) : Math.sin(t * 0.6) * 0.02;
    world.sails.rotation.z += dt * 0.5;
    if (!flags.cookie) world.key.rotation.y += dt * 0.35;
    for (const b of world.banners) b.rotation.y = -Math.PI / 2 + Math.sin(t * 2 + b.position.z) * 0.12;
    if (!flags.cookie && P.zone === "over") {
      for (const tb of world.toyBlocks) {
        const d = Math.hypot(tb.position.x - P.x, tb.position.z - P.z);
        if (d < 14) tb.rotation.z = 0.15 + Math.sin(t * 9 + tb.position.x) * 0.04 * (1 - d / 14);
      }
    }
    // the dungeon puzzle
    if (dun) {
      const wp = dun.weight.position;
      const wantX = dun.anchors.weightHome.x + weightX;
      wp.x += (wantX - wp.x) * Math.min(1, dt * 4);
      if (!flags.slab && weightX >= 8.8) {
        flags.slab = true;
        if (online) worldFlag("slab").catch(() => {});
        audio.thud();
        shake = 0.3;
        say("The weight settles. The slab grinds up.");
        audio.quest();
      }
      dun.slab.position.y += ((flags.slab ? 9.2 : 3.1) - dun.slab.position.y) * Math.min(1, dt * 1.5);
      dun.plate.position.y = flags.slab ? 0.0 : 0.06;
      dun.nurseryDoor.rotation.y += ((flags.nursery ? -1.6 : 0) - dun.nurseryDoor.rotation.y) * Math.min(1, dt * 2);
      dun.exitGate.position.y += ((flags.cookie ? 6.5 : 0) - dun.exitGate.position.y) * Math.min(1, dt * 1.2);
      // marked floor tiles
      if (P.zone === "castle" && mode === "play") {
        for (const tile of dun.tiles) {
          const on = Math.abs(P.x - tile.x) < 0.7 && Math.abs(P.z - tile.z) < 0.7;
          const st = tile as typeof tile & { arm?: number; cd?: number; decal?: ReturnType<DecalPool["get"]> | null; block?: THREE.Mesh | null };
          st.cd = Math.max(0, (st.cd ?? 0) - dt);
          if (on && !st.arm && !st.cd) {
            st.arm = 0.6;
            st.decal = decals.get();
            audio.clack();
            tile.mesh.position.y = -0.02;
          }
          if (st.arm) {
            st.arm -= dt;
            st.decal?.show(0, tile.x, 0, tile.z, 0, 1.4, 1 - st.arm / 0.6, { color: 0xb04a3a });
            if (st.arm <= 0) {
              st.arm = 0;
              decals.release(st.decal);
              st.decal = null;
              st.cd = 2.5;
              tile.mesh.position.y = 0.02;
              dust.burst(12, tile.x, 0.4, tile.z, 4, 0xd8c8b0, 0.6, 0.25, { up: 1.5 });
              audio.thud();
              flashes.ring(tile.x, 0, tile.z, 1.6, 0xffcf90, 0.35);
              if (Math.abs(P.x - tile.x) < 1.1 && Math.abs(P.z - tile.z) < 1.1) {
                hurtPlayer(12, tile.x, tile.z - 1, { knock: 1.5, src: "trap" });
                say("The floor finished its tell.");
              }
            }
          }
        }
      }
    }
    if (rematch && (P.dead || P.zone !== BOSSES[rematch].zone)) endRematch(false);
    // arena
    // the boss of this zone: whoever stands in its arena wakes it; only the zone's runner decides
    const zb = zoneBoss();
    if (zb) {
      const A = arenaOf(zb.def);
      const arena = (q: PlayerState) => q.zone === zb.def.zone && !q.dead && Math.hypot(q.x - A.x, q.z - A.z) < A.r - 1.5;
      const inArena = online ? env.players().some(arena) : arena(P);
      const runs = !online || online.room.isRunner;
      // the realm sizes the boss from saved places: save ours the moment we step in, not at the next heartbeat
      const stepped = arena(P);
      if (stepped && !wasInArena && online && !online.realm.solo) void heartbeat();
      wasInArena = stepped;
      // MP-30: tell the realm we are inside this arena (it locks the party size and lets it grow for 20 s)
      if (online && mpB() && !online.realm.solo && !rematch) {
        const here = !P.dead && !worldFlags[zb.def.flag] && arena(P);
        if (encJoin.due(dt * 1000, here)) {
          const id = zb.def.id;
          rpc<{ ok?: boolean; max?: number; boss?: BossJson }>("vm_encounter_join", { p_boss: id, p_x: r2(P.x), p_z: r2(P.z) })
            .then((a) => {
              encJoin.done();
              if (!online || !a?.ok || !a.boss) return;
              online.boss[id] = a.boss;
              const b = bosses.get(id);
              if (b && a.max && a.max !== b.max && !a.boss.dead && online.room.isRunner) {
                b.setMax(a.max);
                online.room.event({ k: "bmax", b: id, m: a.max }, true);
              }
            })
            .catch(() => encJoin.done());
        }
      }
      if (rematch === zb.def.id && zb.st === "dead") endRematch(true);
      // some bosses set their own health as they wake
      else if (rematch === zb.def.id && zb.fighting && zb.max !== Math.round(rematchBase * REMATCH.hp)) zb.setMax(Math.round(rematchBase * REMATCH.hp));
      if (runs && inArena && (!worldFlags[zb.def.flag] || rematch === zb.def.id) && zb.st === "dormant") {
        zb.startIntro();
        // a new fight, sized for whoever is in the arena: the server picks the health
        if (online && !rematch) {
          bossSizer.start();
          sizeBoss(zb);
        }
      } else if (online && !online.realm.solo && runs && !rematch && !mpB() && zb.fighting) {
        // friends who came in a step behind the first: the realm counts again until the first blow lands
        const wants = bossHp(zb.def, env.players().filter(arena).length);
        if (bossSizer.due(dt * 1000, zb.st === "intro", wants, online.boss[zb.def.id]?.max ?? 0, zb.hp < zb.max)) sizeBoss(zb);
      }
      if (zb.st === "intro" && lastBossSt !== "intro") {
        introSeen = true;
        introCam = FREEZE ? 0 : INTRO_CAM; // a frozen view keeps its own camera
        introBoss = zb;
        audio.bell(0.2, 523);
        placeAt = performance.now();
        placeBoss = true;
        placeName = zb.def.name;
        placeSub = zb.def.title;
      }
      lastBossSt = zb.st;
      zb.update(dt, inArena);
      if (zb.st === "dead" && !bossFinished.has(zb.def.id) && bossDoneT < 0) {
        bossDoneT = 1.4;
        doneBoss = zb.def.id;
      }
    }
    {
      if (rewardWaiting && mode === "play" && !P.dead) {
        rewardWaiting = false;
        mode = "reward";
        push();
      } else if (endingDue && mode === "play" && !P.dead) {
        endingDue = false;
        mode = "end";
        audio.reward();
        push();
      }
      if (bossDoneT > 0) {
        bossDoneT -= dt;
        if (bossDoneT <= 0) {
          bossDoneT = -1;
          void finishBoss(doneBoss);
        }
      }
    }
    // ambience particles
    smokeT -= dt;
    if (smokeT <= 0 && (P.zone === "over" || zones.get(P.zone)?.smoke?.length)) {
      smokeT = 0.18;
      for (const s of P.zone === "over" ? world.smoke : zones.get(P.zone)?.smoke ?? []) {
        if (Math.abs(s.x - P.x) > 90 || Math.abs(s.z - P.z) > 90) continue;
        dust.emit({ x: s.x + (Math.random() - 0.5) * 0.3, y: s.y, z: s.z + (Math.random() - 0.5) * 0.3, vx: 0.3 + Math.random() * 0.2, vy: 1.0 + Math.random() * 0.4, vz: 0.15, life: 4.5, size: 0.9, grow: 3.2, color: smokeTone(ZONES[P.zone].indoor ? 0 : hearthLamps), a: 0.16, drag: 0.2, grav: -0.05, ...hearthPuff(s, hearthLamps, performance.now() / 1000) });
      }
    }
    ambT -= dt;
    if (ambT <= 0) {
      ambT = 0.08;
      const fires = zones.get(P.zone)?.fires ?? [];
      for (const f of fires) {
        if (Math.abs(f.x - P.x) > 40 || Math.abs(f.z - P.z) > 40) continue;
        if (Math.random() < 0.6) sparks.emit({ x: f.x + (Math.random() - 0.5) * 0.4, y: f.y - 0.1, z: f.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 0.5, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 0.5, life: 0.9, size: 0.12, color: 0xff9a40, grav: -0.3, drag: 0.5 });
      }
      const reg = region;
      const night = hour >= 20 || hour < 5.5;
      if (P.zone === "over" && (reg === "forest" || reg === "castle")) {
        const a = Math.random() * Math.PI * 2;
        const r = 3 + Math.random() * 14;
        const x = P.x + Math.cos(a) * r;
        const z = P.z + Math.sin(a) * r;
        const y = world.groundAt(x, z);
        if (night) sparks.emit({ x, y: y + 0.6 + Math.random() * 2, z, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.4, life: 3, size: 0.14, color: 0xc8e070, grav: 0, drag: 0 });
        else {
          if (Math.random() < 0.5) sparks.emit({ x, y: y + 1 + Math.random() * 4, z, vx: 0.1, vy: 0.05, vz: 0.05, life: 4, size: 0.07, color: 0xffd890, a: 0.6, grav: 0, drag: 0 });
          if (Math.random() < 0.25) dust.emit({ x, y: y + 8 + Math.random() * 6, z, vx: 0.6, vy: -0.6, vz: 0.3, life: 9, size: 0.16, color: Math.random() < 0.5 ? 0x8a8a40 : 0xb08a40, grav: 0.02, drag: 0 });
        }
      } else if (P.zone === "over" && night && reg === "hearthfen" && Math.random() < 0.3) {
        const x = P.x + (Math.random() - 0.5) * 24;
        const z = P.z + (Math.random() - 0.5) * 24;
        sparks.emit({ x, y: world.groundAt(x, z) + 0.6 + Math.random(), z, vx: (Math.random() - 0.5) * 0.4, vy: 0.1, vz: (Math.random() - 0.5) * 0.4, life: 3, size: 0.13, color: 0xc8e070, grav: 0, drag: 0 });
      } else if (P.zone !== "over" && P.zone !== "castle" && quality !== "low") {
        // each land has its own air: ash on the Wasteland, souls in the Citadel, rain on the Keep, spores in the Mire
        const n = quality === "high" ? 3 : 1;
        for (let k = 0; k < n; k++) {
          const x = P.x + (Math.random() - 0.5) * 34;
          const z = P.z + (Math.random() - 0.5) * 34;
          const y = groundAt(x, z);
          if (P.zone === "waste") dust.emit({ x, y: y + 5 + Math.random() * 7, z, vx: 0.7 + Math.random() * 0.5, vy: -0.55, vz: 0.25, life: 8, size: 0.09 + Math.random() * 0.07, color: Math.random() < 0.8 ? 0xcfc8c0 : 0x6a6460, a: 0.75, grav: 0.01, drag: 0 });
          else if (P.zone === "citadel") sparks.emit({ x, y: y + 0.3 + Math.random() * 3, z, vx: (Math.random() - 0.5) * 0.15, vy: 0.25 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.15, life: 5, size: 0.09, color: Math.random() < 0.7 ? 0x8fd8ff : 0x9affc0, a: 0.5, grav: 0, drag: 0 });
          else if (P.zone === "keep" && (zones.get("keep")?.ceiling?.(x, z) ?? 0) >= 10) {
            for (let j = 0; j < 3; j++) dust.emit({ x: x + j * 0.7, y: y + 9 + Math.random() * 3, z: z + j * 1.3, vx: 1.2, vy: -17, vz: 0.4, life: 0.6, size: 0.07, color: 0xaab8c8, a: 0.5, grav: 0, drag: 0 });
          } else if (P.zone === "mire") sparks.emit({ x, y: y + 0.4 + Math.random() * 2.5, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.08, vz: (Math.random() - 0.5) * 0.3, life: 5, size: 0.1, color: 0x9ad860, a: 0.45, grav: 0, drag: 0 });
          else if (P.zone === "hunt" && Math.random() < 0.5) dust.emit({ x, y: y + 0.3, z, vx: 0.25, vy: 0.04, vz: 0.1, life: 6, size: 1.6, grow: 1.2, color: 0xb8c4c0, a: 0.07, grav: 0, drag: 0 });
          else if (P.zone === "kingdom" && !night && Math.random() < 0.5) sparks.emit({ x, y: y + 1 + Math.random() * 4, z, vx: 0.15, vy: 0.04, vz: 0.08, life: 5, size: 0.06, color: 0xffe8b0, a: 0.5, grav: 0, drag: 0 });
        }
      } else if (P.zone === "castle" && P.z > DUN.galleryZ1 + 4 && Math.random() < 0.4) {
        sparks.emit({ x: P.x + (Math.random() - 0.5) * 20, y: 1 + Math.random() * 6, z: P.z + (Math.random() - 0.5) * 20, vy: -0.2, life: 4, size: 0.08, color: 0xffd8a0, a: 0.6, grav: 0, drag: 0 });
      }
    }
    // npcs
    const night = hour >= 21 || hour < 5.6;
    for (const n of npcs) {
      const vis = n.zone === P.zone && Math.hypot(n.x - camera.position.x, n.z - camera.position.z) < (quality === "low" && n.def.id === WIFE.id ? 26 : 70);
      n.update(dt, t, night, groundAt, (x, z) => world!.col.resolve(x, z, 0.38), P, vis);
    }
    for (const c of crowds.values()) c.update(dt, night, c.zone === P.zone, groundAt, (x, z) => world!.col.resolve(x, z, 0.38), P, camera.position, hour, c.zone === "over" ? world!.lamps : undefined);
    unloadIdleZones();
    void rdt;
  }

  function finishCookie() {
    if (online) return void finishBoss("cookie");
    flags.cookie = true;
    const g = grantUniques(items, ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"], uid);
    items = g.items;
    if (!seals.includes("seal_cookie")) seals = [...seals, "seal_cookie"];
    const blade = items.find((s) => s.def === "wpn_cookie_blade");
    if (blade) items = equip(items, blade.uid);
    syncGear();
    for (const m of mobs) if (m.kind === "soldier" && m.zone === "over" && m.alive) m.die();
    reward = ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"].map((id) => ({ id, name: item(id).name, desc: DESCRIPTIONS[id] ?? "" }));
    mode = "reward";
    audio.reward();
    push();
  }

  function cullGrass(dist: number, view?: typeof grassView) {
    if (!world) return;
    for (const s of world.grass) s.cull(camera.position.x, camera.position.z, dist, view);
    if (P.zone !== "over") {
      for (const s of zones.get(P.zone)?.grass ?? []) s.cull(camera.position.x, camera.position.z, dist, view);
    }
  }

  function cull() {
    if (!world) return;
    const d = VIEW_METRES[gfx.view];
    const gd = field.active ? 0 : GRASS_METRES[gfx.grass];
    world.cullStarterScatters(camera.position.x, camera.position.z, d, quality);
    cullGrass(gd);
    const zb = zones.get(P.zone);
    if (zb && P.zone !== "over") {
      for (const s of zb.scatters ?? []) s.cull(camera.position.x, camera.position.z, Math.min(s.maxDist, d));
    }
  }

  function frame(now: number) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const xbox = isXbox() && !BENCH;
    if (xbox && tv().cap && now - last < 1000 / tv().cap - 4) return;
    const real = Math.max(0.001, (now - last) / 1000);
    const held = HOLD && mode === "play" && stepLeft <= 0;
    // a frozen benchmark view stands entirely still in play (no render-step animation either), except for the frames
    // after `__veyr.arrive()` in which the camera eases to its place: how many frames ran before the reading must not show
    const still = BENCH && FREEZE && mode === "play" && (benchGate === Infinity || benchGate <= 0);
    const rdt = still ? 0 : FREEZE || FIXED ? 1 / 60 : Math.min(0.05, real);
    if (FIXED && !held) simMs += 1000 / 60;
    last = now;
    frames++;
    frameN++;
    perfHud.frame(real);
    fpsT += real;
    if (fpsT > 1) {
      fps = frames / fpsT;
      frames = 0;
      fpsT = 0;
    }
    // keep weak hardware smooth: step graphics down once or twice if the
    // frame rate stays under ~24 fps. This used to run in play only, so the
    // title screen — which renders the full Hearthfen scene — could saturate
    // a weak GPU with no way down (playtest blocker #11 / M2).
    if ((mode === "play" || mode === "title" || mode === "select" || mode === "create") && !document.hidden && fade === 0 && !BENCH && !PINNED) {
      // fewer pixels first, for as long as that helps; a whole preset only when it does not (or things are far too slow)
      // (it aims for 60: a frame held back to a steady 30 on purpose counts as one that was on time)
      if (gfx.adaptive && !FIXED) pace.frame(xbox && tv().cap ? (real * tv().cap) / 60 : real);
      autoT += real;
      if (autoT > 6) {
        autoFrames++;
        autoTime += real;
        if (autoTime > 5) {
          const f = autoFrames / autoTime;
          autoFrames = 0;
          autoTime = 0;
          const next = below(preset);
          if (f < 24 && next && autoDrops < 4 && (f < 15 || !gfx.adaptive || pace.atFloor)) {
            autoDrops++;
            autoT = 0;
            perfHud.downgrade(preset, next);
            api.setQuality(next);
            say("Graphics lowered to keep things smooth. Change it in the menu.");
          }
        }
      }
    } else autoT = 0;
    resize();
    let dt = rdt;
    if (held) dt = 0;
    else if (hitStop > 0) {
      hitStop -= rdt;
      dt = rdt * 0.08;
    } else if (slowT > 0) {
      slowT -= rdt;
      dt = rdt * 0.35;
    }
    {
      const zb = zoneBoss();
      if (zb && zb.st === "dying") dt *= 0.55;
    }
    if (FREEZE && mode === "play") dt = 0;
    if (stepLeft > 0 && mode === "play" && --stepLeft === 0) {
      // resolved after this frame has been simulated and drawn
      const done = stepDone;
      stepDone = null;
      if (done) requestAnimationFrame(() => done());
    }
    env.time += dt;
    if (fade === 1 && !fadeCb && fadeHold > 0 && (clockAsked || lightCut || (!ZONES[P.zone].indoor && skyEnv?.waiting))) {
      if (!still) fadeHold -= FREEZE || FIXED ? 1 / 60 : real;
      if (fadeHold <= 0) fadeHold = -1;
    } else if (fade !== fadeTarget || fadeCb) {
      // Transitions run on wall-clock time, not capped frame time: on slow
      // hardware a frame can take seconds, and advancing by rdt (capped at
      // 0.05s) would stretch a ~0.3s fade over tens of seconds, delaying
      // the callback (e.g. waking in Hearthfen) long past its banner.
      const fadeDt = still ? 0 : FREEZE || FIXED ? 1 / 60 : real;
      fade += Math.sign(fadeTarget - fade) * fadeDt * 3.2;
      if (fade >= 1) {
        fade = 1;
        fadeHold = 0;
        fadeCb?.();
        fadeCb = null;
        fadeTarget = 0;
      }
      if (fade <= 0 && fadeTarget === 0) fade = 0;
    }
    if (world) {
      // a shared world keeps running behind menus; your own single player world waits for you
      const shared = online && !online.realm.solo;
      const sim = shared ? mode !== "title" && mode !== "select" && mode !== "create" && mode !== "loading" : mode === "play" || mode === "dead";
      if (cold && mode === "play") {
        cold.t += dt;
        cold.mob.aggro = true;
        if (cold.t > 45 || Math.hypot(P.x - cold.x, P.z - cold.z) > 30 || P.zone !== "over") endCold();
      }
      if (sim) {
        hour = (hour + dt / 90) % 24;
        corrinStock.tick(hour); // a new morning fills Corrin's counter
        playTime += rdt;
        combatT = Math.max(0, combatT - dt);
      }
      const nanCheck = (tag: string) => {
        if (Number.isFinite(P.x) && Number.isFinite(P.z) && Number.isFinite(P.yaw) && Number.isFinite(camYaw) && Number.isFinite(P.kx) && Number.isFinite(P.vx)) {
          good.x = P.x;
          good.z = P.z;
          good.yaw = P.yaw;
          good.cam = camYaw;
          return;
        }
        if (!nanWarned) {
          nanWarned = true;
          console.warn("veyrmarch: recovered a non-finite player state at " + tag);
        }
        P.x = good.x;
        P.z = good.z;
        P.yaw = good.yaw;
        camYaw = good.cam;
        P.kx = P.kz = P.vx = P.vz = 0;
      };
      nanCheck("pre");
      // whatever is open in front of the player, nobody is holding a pick behind it
      if (mode !== "play" || P.dead || building) working = 0;
      playerUpdate(sim ? dt : 0.0001 + (mode === "create" || mode === "select" ? rdt : 0));
      if (!companionAttached && zones.get("over")) { zones.get("over")!.root.add(companion.animal.object); companionAttached = true; }
      if (sim && P.zone === "over") companion.update(dt, P);
      nanCheck("player");
      if (P.dead) P.deadT += rdt;
      reviveTick(rdt);
      if (sim) {
        const everyone = env.players();
        if (zoneUnloadEnabled && soloSession()) {
          for (const key of unloadedMobKeys) {
            const left = deadLeft.get(key);
            if (left === undefined || !Number.isFinite(left)) {
              unloadedMobKeys.delete(key);
              continue;
            }
            const next = left - dt;
            if (next <= 0) {
              deadLeft.delete(key);
              unloadedMobKeys.delete(key);
            } else deadLeft.set(key, next);
          }
        }
        // Low tier: an animated foe's own bounds cannot be trusted for culling (PERF-01), so every foe within 110 m was
        // drawn, even behind the camera. A sphere wider than any foe is safe, and Low casts no shadows to lose.
        const cull = lowTier();
        if (cull) mobView.setFromProjectionMatrix(mobViewM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const nearAny = (m: Mob) => everyone.some((q) => q.zone === m.zone && (ZONES[m.zone].indoor || Math.hypot(m.x - q.x, m.z - q.z) <= 110));
        for (const m of mobs) {
          const localNear = m.zone === P.zone && (ZONES[m.zone].indoor || Math.hypot(m.x - P.x, m.z - P.z) <= 110);
          // the runner simulates every foe near any player; a puppet only needs to look right here
          // each zone has its own runner: only foes in this client's zone are its business
          const relevant = m.zone === P.zone && (m.puppet ? localNear : online ? nearAny(m) : localNear);
          if (!relevant && m.state !== "dead") {
            if (!localNear) m.rig.group.visible = false;
            continue;
          }
          if (!localNear) m.rig.group.visible = false;
          else if (m.bodyShown) m.rig.group.visible = true;
          m.update(dt);
          if (cull && localNear && m.rig.group.visible) {
            mobBall.center.set(m.x, m.y + 1, m.z);
            if (!mobView.intersectsSphere(mobBall)) m.rig.group.visible = false; // shown again at the top of the next frame
          }
          if (!coach.done && m.state === "tell" && m.atk && Math.hypot(m.x - P.x, m.z - P.z) < m.atk.size + 1.5) coachNote("tell");
          const key = mobKey.get(m);
          if (m.alive && key) reloadedTimers.delete(key);
        }
        // keep mobs apart (PERF-01: squared distances with a cheap axis reject, no sqrt on the
        // reject path, and every other frame — separation is cosmetic at 30 Hz)
        if (frameN % 2 === 0) {
          for (let i = 0; i < mobs.length; i++)
            for (let j = i + 1; j < mobs.length; j++) {
              const a = mobs[i];
              const b = mobs[j];
              if (!a.alive || !b.alive || a.zone !== b.zone || a.puppet || b.puppet) continue;
              const dx = b.x - a.x;
              const dz = b.z - a.z;
              const min = a.cfg.radius + b.cfg.radius;
              if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue;
              const d2 = dx * dx + dz * dz;
              if (d2 >= min * min || d2 < 0.000001) continue;
              const d = Math.sqrt(d2);
              const push = (min - d) / 2;
              const kx = (dx / d) * push;
              const kz = (dz / d) * push;
              a.x -= kx;
              a.z -= kz;
              b.x += kx;
              b.z += kz;
            }
        }
        nanCheck("mobs");
        tendCarcasses();
        tendNight(dt);
        updateBolts(dt);
        updateArrows(dt);
        updateHazards(dt);
        if (bossLine && performance.now() - bossLine.at > 4200) bossLine = null;
        updateLockRing();
        terrainPickups.bind(online?.exchange ?? null, zones.get(P.zone)?.root ?? null, soloSession());
        void terrainPickups.poll(P.zone, (x, z, was) => {
          // a heap first seen from afar lies in the hole it came out of, not on the grass above
          const here = !!digging?.under(P) && Math.hypot(x - P.x, z - P.z) < 6;
          return was !== undefined || here ? excavatedFloor(x, z, was ?? P.y + 0.5) : digging?.field.sunk(x, z) ?? excavatedFloor(x, z, P.y + 0.5);
        }, performance.now(), !soloSession());
        nearestInteract();
        if (working && digPrompt && P.action === "none") swingPick();
        edgePortals();
        const reg: string = P.zone === "castle" ? (P.z > DUN.galleryZ1 + 4 ? "nursery" : "dungeon") : P.zone === "over" ? regionAt(P.x, P.z) : zones.get(P.zone)?.regionAt?.(P.x, P.z) ?? P.zone;
        if (reg !== region) {
          if (reg === "castle" && !revealed && !flags.cookie) {
            revealed = true;
            revealT = 3.2;
          }
          region = reg;
          const shown = placeShown.get(reg);
          if (shown === undefined || performance.now() - shown > PLACE_AGAIN_MS) {
            [placeName, placeSub] = regionTitle(reg);
            placeAt = performance.now();
            placeBoss = false;
          }
          placeShown.set(reg, performance.now());
          push();
        }
        if (P.zone === "over" && world && Math.hypot(P.x - GATE.x, P.z) < 15 && gateOpen(seals) && !flags.gate && !gateOpening) startGate();

      }
      worldUpdate(sim ? dt : rdt * 0.5, rdt);
      nanCheck("world");
      dust.update(rdt);
      sparks.update(rdt);
      updateTrail(rdt);
      flashes.update(dt);
      digging?.update(P, P.zone === "over", mode === "play" && !P.dead && !chestKey, !riding && !building, wallT(), rdt);
      lootPop.update(dt, P);
      updateCamera(dt, rdt);
      weather.update(rdt, camera.position, wallT(), { renderer, scene, camera, quality: preset, glow: boltGlow });
      updateBuild();
      nanCheck("camera");
      updateLighting(rdt);
      cullT -= rdt;
      if (cullT <= 0) {
        cullT = 0.25;
        cull();
      }
      const pr = renderer.getPixelRatio();
      pxScale.value = canvas.height / pr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * pr;
      // AUDIO-02: ears at the player's head, facing where the camera looks. The camera trails 5.6-12 m behind,
      // so hearing from it made a remote player at your side sound several metres away. Menus keep the camera.
      camera.getWorldDirection(camFwd);
      if (atEye || mode === "title" || mode === "select" || mode === "create") audio.setListener(camera.position, camFwd);
      else audio.setListener(earPos.set(P.x, P.y + 1.6, P.z), camFwd);
      audio.tick({
        day: (hour > 6 && hour < 20) ? 1 : 0,
        forest: region === "forest" || region === "castle" ? 1 : 0,
        water: world && P.zone === "over" ? Math.min(1, world.terrain.waterAt(P.x, P.z) * 2 + (Math.abs(P.x - 82) < 18 ? 0.6 : 0)) : 0,
        box: !flags.cookie && (P.zone === "castle" || P.zone === "over") ? (P.zone === "castle" ? (P.z > DUN.galleryZ1 - 10 ? 0.9 : 0.25) : Math.max(0, 1 - Math.hypot(P.x - 0, P.z - 170) / 40) * 0.5) : 0,
        boxRate: cookie ? cookie.boxRate : 1,
        indoor: ZONES[P.zone].indoor && !(P.zone === "castle" && P.z >= DUN.galleryZ1 + 4),
        sky: requestedWeather === "zone" ? undefined : { rain: wx.precip, wind: wx.wind },
        ...(music = musicNow()),
        scene: { mode, zone: P.zone, region: region ?? "", indoor: ZONES[P.zone].indoor, boss: music.boss ?? musicIntroBoss() }, // AUD
      });
      if (nowPlaying() !== playingWas) {
        playingWas = nowPlaying();
        push();
      }
      // network timers run on wall time, even when a slow frame stretches game time
      if (online) netFrame(Math.min(real, 1));
      // SNOW: whoever is on the ground presses prints into lying snow (engine/snowtracks.ts ignores the rest)
      if (mode === "play") {
        if (Math.abs(P.y - groundAt(P.x, P.z)) < 0.5) snowTracks.walk("me", P.x, P.z);
        if (online) for (const r of online.remotes.values()) if (r.live(now) && r.state.zone === P.zone && Math.abs(r.state.y - groundAt(r.state.x, r.state.z)) < 0.5) snowTracks.walk("remote:" + r.cid, r.state.x, r.state.z);
        for (const n of npcs) if (n.zone === P.zone) snowTracks.walk("npc:" + n.def.id, n.x, n.z);
      }
      // AUDIO-02: remote players and NPCs step from their own positions (never the local player: it is stepped above)
      if (online) for (const r of online.remotes.values()) {
        if (!r.live(now) || r.state.zone !== P.zone) continue;
        audio.stepFor("remote:" + r.cid, { position: r.state, grounded: Math.abs(r.state.y - groundAt(r.state.x, r.state.z)) < 0.5, surface: surfaceAt(P.zone, r.state.x, r.state.z) });
      }
      for (const n of npcs) {
        if (n.zone !== P.zone) continue;
        audio.stepFor("npc:" + n.def.id, { position: { x: n.x, y: n.y, z: n.z }, grounded: true, surface: surfaceAt(n.zone, n.x, n.z) });
      }
      // labels must use this frame's camera, not the last render's
      camera.updateMatrixWorld();
      updateOverlay(rdt);
      codexTick(rdt);
      updateFinds(rdt);
    }
    // a benchmark view draws nothing before the script has placed the camera (`__veyr.arrive()`), for the frames it
    // takes the camera and the distance cull (four times a second otherwise) to catch up, or while a model is still on
    // its way: whatever those frames happened to draw would stay on the GPU in one run and not in the next
    if (benchGate > 0 || (BENCH && FREEZE && modelsLoading() > 0)) {
      if (benchGate !== Infinity) {
        benchGate--;
        cull();
      }
    } else if (!BATCH_STEPS || (!held && stepLeft === 0)) {
      // on a console the scene gives way to the menu: none while it is covered (loading, and the title's painting), and a
      // slow one behind character select and create only now and then
      const menu = xbox && (mode === "loading" || mode === "title" || mode === "select" || mode === "create");
      if (drewLast) menuCost = real * 1000;
      drewLast = !menu || (mode !== "loading" && mode !== "title" && menuDrawDue(now - drewAt, menuCost));
      if (drewLast) {
        drewAt = now;
        updateFireFx(rdt);
        draw(rdt);
      }
    }
    hudT += rdt;
    if (hudT > 0.1) {
      hudT = 0;
      push();
    }
    saveT += rdt;
    if (saveT > 12 && mode === "play") {
      saveT = 0;
    }
  }

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const cap = PIXEL_CAP[preset] * Math.max(1, gfx.scale);
    const most = Math.min(window.devicePixelRatio || 1, cap);
    // a television is held to a number of pixels, whatever its own resolution
    const pr = (isXbox() && !BENCH ? tvRatio(most, w, h, safePixels(preset, soft, xboxPixels(tv().console, quality))) : most) * Math.min(1, gfx.scale) * (gfx.adaptive ? pace.share : 1);
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      post.setSize(w, h, pr);
      camera.aspect = w / h;
      camera.fov = atEye ? view.fov : w < h ? 70 : 60;
      camera.updateProjectionMatrix();
    }
  }

  // ------------------------------------------------------------ input
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(target?.tagName ?? "") ||
        isNativeControlKey(e.code, mode === "play", target, document.activeElement as HTMLElement | null)) return;
    if (mode === "map") {
      if (matches("map", e.code) || e.code === "Escape") press("close");
      return;
    }
    if (chestKey) {
      if (e.code === "Escape") build("closeChest");
      return;
    }
    if (mode === "play" && matches("perspective", e.code)) {
      setView({ first: !view.first });
      return;
    }
    if (matches("build", e.code) && mode === "play") { build("toggle"); return; }
    if (building) {
      if (matches("rotate", e.code)) { build("rotate"); return; }
      if (matches("salvage", e.code)) { build("removal"); return; }
      if (matches("place", e.code)) { build("place"); return; }
      if (matches("next", e.code)) { build("next"); return; }
      if (matches("previous", e.code)) { build("previous"); return; }
      if (e.code === "Escape") { build("toggle"); return; }
    }
    if (e.code.startsWith("Digit")) {
      // keys 1-9 pick slots 1-9; 0 picks the tenth
      const n = (Number(e.code.slice(5)) + 9) % 10;
      if (n < HOTBAR_SIZE) { hotbarSelect(n); return; }
    }
    // Menu screens (title / character create / boot): let the browser handle
    // Tab, Enter and Space natively so menu buttons can be focused and
    // activated with the keyboard. The game bindings below (Tab = bag,
    // Space = dodge, Enter = wake-on-death) only make sense in play, and
    // swallowing Tab here is what made every menu button unreachable by
    // keyboard (playtest blocker #11). Native activation needs a focused
    // button; the menu's first button is auto-focused in App.tsx.
    if (mode === "title" || mode === "select" || mode === "create" || mode === "loading") {
      if (e.code === "Tab" || e.code === "Enter" || e.code === "Space") return;
    }
    if (mode === "play") keys.add(e.code);
    if (!building && mode === "play" && matches("attack", e.code)) {
      releases.set(e.code, "attackUp");
      press("attackDown");
    }
    if (e.code === "Space" && mode === "dead") {
      e.preventDefault();
      if (P.deadT >= 0.45) press("wake");
      return;
    }
    if (matches("dodge", e.code)) press("dodge");
    if (e.code === "Enter" && mode === "dead") {
      e.preventDefault();
      press("wake");
      return;
    }
    if (!building && matches("interact", e.code)) {
      releases.set(e.code, "workUp");
      press(mode === "play" ? "workDown" : "interact");
    }
    if (!building && mode === "play") {
      for (const act of ["putBack", "nextEarth", "climbOut", "levelGround"] as const) if (matches(act, e.code)) {
        if (act === "putBack") releases.set(e.code, "putBackUp");
        press(act);
      }
    }
    if (!building && mode === "play" && matches("block", e.code)) {
      releases.set(e.code, "blockUp");
      press("blockDown");
    }
    if (!building && matches("ember", e.code)) press("ember");
    if (matches("bag", e.code) && (mode === "play" || (mode === "bag" && e.code !== "Tab"))) {
      e.preventDefault();
      press("bag");
    }
    if (matches("map", e.code)) {
      if (mode === "play") openMap(null);
    }
    if (matches("heal", e.code)) press("heal");
    if (matches("steed", e.code)) press("steed");
    if (!building && mode === "play") {
      if (e.code === "KeyR" && ff("cb16")) press("swap");
      else if (matches("lock", e.code) || e.code === "KeyR") press("lock");
      if (matches("lockLeft", e.code)) press("lockLeft");
      if (matches("lockRight", e.code)) press("lockRight");
    }
    if (e.code === "Escape") press(mode === "play" ? "pause" : "close");
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    const release = releases.get(e.code);
    releases.delete(e.code);
    if (release) press(release);
  };
  const onBlur = () => {
    keys.clear();
    releases.clear();
    stickX = stickY = 0;
    working = 0;
    sprintHeld = false;
    digging?.lay(false);
    P.blocking = false;
    P.holding = false;
    if (P.action === "charge") P.action = "none";
  };
  const onVis = () => {
    if (!document.hidden) online?.room.resume();
    if (document.hidden) {
      onBlur();
      if (mode === "play") {
        mode = "pause";
        push();
      }
    }
  };
  // CB-06: the wheel steps the lock left or right while a foe is held (it does nothing otherwise)
  const onWheel = (e: WheelEvent) => {
    if (!lockOn || mode !== "play" || Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    switchLock(e.deltaY > 0 ? "right" : "left");
  };
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  const offInput = onInputMethod(() => push());
  // Hotbar: the wheel cycles hotbar slots. Renamed (not onWheel) so it does not clash
  // with CB-06's canvas wheel handler, which steps the lock while a foe is held;
  // when locked on, the wheel belongs to the lock, not the hotbar.
  const onHotbarWheel = (e: WheelEvent) => {
    if (e.deltaY && mode === "play" && building && document.pointerLockElement) { build(e.deltaY > 0 ? "next" : "previous"); return; }
    if (!e.deltaY || mode !== "play" || building || chestKey || lockOn) return;
    hotbarCycle(e.deltaY > 0 ? 1 : -1);
  };
  window.addEventListener("wheel", onHotbarWheel, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  const onLost = (e: Event) => e.preventDefault();
  const onRestored = () => location.reload();
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  function press(p: Press) {
    audio.unlock();
    if (building && (p === "attackDown" || p === "attackUp" || p === "blockDown" || p === "ember" || p === "lock")) return;
    if (chestKey && p === "close") { build("closeChest"); return; }
    if (chestKey && p !== "title") return;
    switch (p) {
      case "attackDown":
        if (mode !== "play" || P.dead) return;
        if (riding) return dismount();
        // below ground there is nothing to fight and every blow is for the rock. So it is on the grass, with a pick over ground it can dig and no foe about
        if (deepDown() || digs()) {
          working |= 1;
          return press("interact");
        }
        if (P.action === "none" || P.action.startsWith("light")) {
          P.holding = true;
          P.holdT = 0;
          if (P.action.startsWith("light")) attack(false);
        }
        return;
      case "attackUp":
        working &= 2;
        if (!P.holding) return;
        P.holding = false;
        if (P.action === "charge") {
          P.action = "none";
          attack(true);
        } else if (P.action === "none") attack(false);
        return;
      case "dodge": {
        if (mode !== "play" || P.dead) return;
        if (riding) return dismount();
        if (P.action === "dodge" || P.action === "hurt" && P.at < 0.15) return;
        if (P.action !== "none" && P.action !== "charge" && P.action !== "gather" && !(P.hitDone && P.at > P.dur * 0.5)) return;
        // CB-16: a roll may cancel a swap from 0.15 s in, not before
        if (ff("cb16") && swapping(playTime - swapAt)) { if (!rollAllowed(playTime - swapAt)) return; swapAt = -1; }
        if (P.stam < 12) {
          say("Out of breath");
          return;
        }
        // CB-09: a dagger steps instead of rolling (veyrmarch.ff.cb09): shorter, cheaper, fewer invulnerable frames
        const qstep = mainWeapon().family === "dagger" && ff("cb09");
        P.stam = Math.max(0, P.stam - 20 * (qstep ? QUICKSTEP.staminaMul : 1) * tm.rollCost * (1 - marks.roll));
        P.stamT = 0.6;
        P.holding = false;
        let dx = P.vx;
        let dz = P.vz;
        const mag = Math.hypot(stickX, stickY) + (keys.size ? 1 : 0);
        if (mag < 0.2 || Math.hypot(dx, dz) < 0.3) {
          dx = -Math.sin(P.yaw);
          dz = -Math.cos(P.yaw);
          if (mag > 0.2) {
            dx = Math.sin(P.yaw);
            dz = Math.cos(P.yaw);
          }
        }
        const l = Math.hypot(dx, dz) || 1;
        P.dodgeX = dx / l;
        P.dodgeZ = dz / l;
        if (mag > 0.2) P.yaw = Math.atan2(P.dodgeX, P.dodgeZ);
        // CB-12: with veyrmarch.ff.cb12 on, body armour sets the roll's time and i-frames (a dagger's step keeps its own)
        const load = !qstep && ff("cb12") ? rollFor(equippedDefs()) : null;
        rollMul = load ? rollSpeedMul(load.dur) : 1;
        startAction("dodge", qstep ? QUICKSTEP.duration : load ? load.dur : 0.46, 9);
        P.iframe = qstep ? QUICKSTEP.iframe : load ? load.iframe : 0.32;
        audio.dodge();
        dust.burst(6, P.x, P.y + 0.1, P.z, 1.5, 0x9a8a70, 0.6, 0.35, { up: 0.5, grav: 0, a: 0.4 });
        return;
      }
      case "workDown":
        // holding the key keeps the pick swinging; a lamp, a heap or anything else offered is one press, as before
        working &= 1;
        if (mode === "play" && !P.dead) {
          nearestInteract();
          if (digPrompt) working |= 2;
        }
        return press("interact");
      case "workUp":
        working &= 1;
        return;
      case "putBack":
        if (mode !== "play" || P.dead || riding || P.zone !== "over" || P.action !== "none" && P.action !== "gather" || !digging?.active) return;
        nearestInteract();
        digging.lay(true, P);
        push();
        return;
      case "putBackUp":
        digging?.lay(false);
        return;
      case "nextEarth":
      case "levelGround":
        if (mode === "play" && P.zone === "over" && !riding && digging) p === "nextEarth" ? digging.cycle() : digging.flatten(P);
        push();
        return;
      case "climbOut":
        if (mode !== "play" || P.dead || P.action !== "none" || P.zone !== "over" || !digging?.climb(P)) return;
        P.vx = P.vz = P.kx = P.kz = 0;
        snapCam();
        void heartbeat();
        push();
        return;
      case "interact":
        if (mode === "talk") return advanceTalk();
        if (mode === "dead") return wake();
        if (mode !== "play" || P.dead) return;
        nearestInteract();
        if (riding && promptAct) dismount();
        if (promptAct) promptAct();
        push();
        return;
      case "talk":
        return advanceTalk();
      case "swap":
        return swapWeapon();
      case "blockDown":
        if (mode !== "play") return;
        if (ff("cb16") && swapping(playTime - swapAt)) return;
        if (riding) return dismount();
        P.blocking = true;
        P.blockT = 0;
        return;
      case "blockUp":
        P.blocking = false;
        return;
      case "ember":
        if (riding && mode === "play") return dismount();
        return castEmber();
      case "steed":
        return whistle();
      case "lock":
        toggleLock();
        break;
      case "lockLeft":
      case "lockRight":
        switchLock(p === "lockLeft" ? "left" : "right");
        return;
      case "heal":
        if (mode === "play" || mode === "bag") quickHeal();
        return;
      case "bag":
        if (mode === "play") openBag();
        else if (mode === "bag") {
          mode = "play";
          push();
        }
        return;
      case "close":
        if (mode === "bag" || mode === "pause" || mode === "shop" || mode === "journal" || mode === "map") mode = "play";
        else if (mode === "talk") {
          talkQueue = [];
          advanceTalk();
        }
        push();
        return;
      case "pause":
        if (mode === "play") {
          mode = "pause";
          audio.ui();
          push();
        }
        return;
      case "resume":
        if (mode === "pause") mode = "play";
        push();
        return;
      case "wake":
        return wake();
      case "rewardClose":
        reward = null;
        mode = "play";
        say(rewardBoss === "cookie" ? "The toys go still. Cookie's Core ticks against your ribs." : rewardBoss === "boe" ? "Boe's collar is light in your hand. Elspeth is in Harrenvale." : "The Keep is quiet.");
        push();
        return;
      case "endClose":
        mode = "play";
        push();
        return;
      case "title":
        api.toTitle();
        return;
    }
  }

  // ------------------------------------------------------------ online play
  //
  // The server (web/server/schema.sql) owns characters, inventories, loot, world progress and
  // Cookie's health. One client, the "runner", simulates the enemies and Cookie and broadcasts
  // snapshots; the others draw puppets. Every client checks only its own dodge, block and parry:
  // the runner decides an attack reached you, your client decides whether it hurt.

  function livePeers(): PlayerState[] {
    if (!online) return [];
    const now = performance.now();
    const out: PlayerState[] = [];
    for (const r of online.remotes.values()) if (r.live(now)) out.push(r.state);
    return out;
  }

  function netHurt(q: PlayerState, dmg: number, sx: number, sz: number, o: HurtOpts = {}) {
    if (!online || !q.cid) return false;
    online.room.event({ k: "hurt", to: q.cid, d: dmg, sx: r2(sx), sz: r2(sz), kn: o.knock ?? 1, pa: o.parryable ? 1 : 0, ub: o.unblockable ? 1 : 0, src: o.src ?? "" }, true);
    if (o.parryable) online.sa?.sentHurt(q.cid, o.src ?? "", Date.now());
    return true;
  }

  /** MP-14: tell the realm you fell; a lone player (why "solo") dies exactly as before */
  function goDown() {
    const o = online;
    downed = false;
    if (!o || !mpB() || o.realm.solo) return;
    void rpc<{ ok?: boolean; why?: string }>("vm_down", { p_x: Math.round(P.x * 100) / 100, p_z: Math.round(P.z * 100) / 100 })
      .then((a) => {
        if (a?.ok && P.dead) {
          downed = true;
          downWatch.answer(null);
        }
      })
      .catch(() => {});
  }

  /** MP-14: per frame, the fallen one asks the realm (about once a second) and the rescuer's channel runs */
  function reviveTick(dt: number) {
    if (downed && !P.dead) downed = false;
    if (downed && P.dead && !waking && downWatch.due(dt * 1000)) {
      void rpc<DownAnswer>("vm_down_status", {})
        .then((a) => {
          const r = downWatch.answer(a);
          if (r === "gone") downed = false;
          if (r === "stand" && P.dead && !waking && a) {
            downed = false;
            P.dead = false;
            P.hp = standHp(P.maxHp, a.hp_frac);
            P.action = "none";
            P.iframe = a.iframe ?? 2;
            mode = "play";
            sparks.burst(24, P.x, P.y + 1, P.z, 3, 0xffd28a, 1, 0.2, { up: 2, grav: -0.5 });
            audio.bell(0.12, 523);
            say("Someone pulls you to your feet.");
            push();
          }
        })
        .catch(() => downWatch.failed());
    }
    if (!revChan.active || !online) return;
    const r = [...online.remotes.values()].find((x) => x.charId === revChan.target);
    const st = revChan.tick(dt, P.x, P.z, !!r && r.state.dead && Math.hypot(r.state.x - P.x, r.state.z - P.z) <= REVIVE.range + REVIVE.slack);
    if (st === "cancel") cancelRevive("moved");
    else if (st === "done") finishRevive(r?.name ?? "them");
  }

  function beginRevive(target: string, who: string) {
    if (reviveBusy || P.dead) return;
    reviveBusy = true;
    void rpc<{ ok?: boolean; why?: string; need?: number }>("vm_revive_start", { p_target: target })
      .then((a) => {
        reviveBusy = false;
        if (!a?.ok) {
          say(a?.why === "cooldown" ? "You have only just pulled " + who + " up." : a?.why === "pool" ? "No more can be pulled up in this fight." : a?.why === "far" ? "Get closer to " + who + "." : "You cannot reach " + who + " now.");
          return;
        }
        if (P.dead || P.action !== "none") return;
        const need = a.need ?? REVIVE.channelS;
        revChan.begin(target, need, P.x, P.z);
        startAction("gather", need + 0.3, need + 0.3); // a hold, not a swing: no hit window
        say("Pulling " + who + " up. Hold still.");
      })
      .catch(() => {
        reviveBusy = false;
      });
  }

  function cancelRevive(why: string) {
    if (!revChan.active) return;
    const target = revChan.target!;
    revChan.end();
    if (P.action === "gather") P.action = "none";
    if (why !== "died") say(why === "hit" ? "Your hands are knocked from them." : "You let go.");
    void rpc("vm_revive_cancel", { p_target: target }).catch(() => {});
  }

  function finishRevive(who: string) {
    const target = revChan.target!;
    revChan.end();
    if (P.action === "gather") P.action = "none";
    void rpc<{ ok?: boolean; why?: string }>("vm_revive_finish", { p_target: target })
      .then((a) => {
        if (a?.ok) {
          const r = online?.remotes.get([...(online?.remotes.keys() ?? [])].find((k) => online?.remotes.get(k)?.charId === target) ?? "");
          if (r) sparks.burst(24, r.state.x, r.state.y + 1, r.state.z, 3, 0xffd28a, 1, 0.2, { up: 2, grav: -0.5 });
          audio.bell(0.12, 523);
          say("You pull " + who + " to their feet.");
        } else say("It did not take. " + who + " is still down.");
      })
      .catch(() => {});
  }

  /** A realm call for this character (and this world unless `world` is false). */
  function rpc<T>(fn: string, args: Record<string, unknown> = {}, world = true): Promise<T> {
    const o = online;
    if (!o) return Promise.reject(new Error("offline"));
    return o.realm.call<T>(fn, { ...(world ? { p_world: o.worldId } : {}), p_char: o.charId, ...args });
  }

  function forgetEngage(key: string | undefined) {
    if (key) online?.eng?.forget(key);
  }

  /** MP-11: send the engagements that are due (at most four a second); a failed call is not retried until the TTL.
   *  MP-12: and, a few times a second, report the foes this client runs that have died, claim a share for the
   *  foes it fought that have died, and send what is due. */
  let claimScanT = 0;
  function flushEngage() {
    const o = online;
    if (!o?.eng) return;
    const q = o.eng;
    const now = performance.now();
    for (const key of q.take(now)) {
      rpc<{ ok?: boolean; dead?: boolean; limited?: boolean }>("vm_mob_engage", { p_mob: key, p_x: r2(P.x), p_z: r2(P.z) })
        .then((r) => q.result(key, r, performance.now()), () => q.result(key, null, performance.now()));
    }
    const cl = o.claims;
    if (!cl) return;
    if (now - claimScanT > 250) {
      claimScanT = now;
      for (const [key, m] of mobByKey) {
        if (m.alive) {
          if (o.reported.delete(key)) cl.reset(key);
        } else {
          o.reported.add(key);
          if (!m.puppet && o.room.isRunner) cl.report(key, now);
        }
      }
      // foes this client fought that have died here (a puppet's fall arrives in the runner's snapshot)
      for (const key of q.keys()) {
        const m = mobByKey.get(key);
        if (m && !m.alive) {
          cl.claim(key, now);
          q.forget(key);
        }
      }
    }
    for (const t of cl.take(now)) {
      const m = mobByKey.get(t.key);
      if (t.op === "killed") {
        rpc<{ ok?: boolean; why?: string }>("vm_mob_killed", { p_mob: t.key, p_x: r2(m ? m.x : P.x), p_z: r2(m ? m.z : P.z) })
          .then((r) => cl.result(t, r, performance.now()), () => cl.result(t, null, performance.now()));
      } else {
        rpc<LootJson & { ok?: boolean; why?: string }>("vm_mob_reward", { p_mob: t.key })
          .then((r) => {
            if (cl.result(t, r, performance.now()) && r.ok) applyLoot(r, t.key, mobByKey.get(t.key));
          }, () => cl.result(t, null, performance.now()));
      }
    }
  }

  function netError(e: unknown) {
    const msg = String((e as Error)?.message ?? e);
    // a toast is not drawn while a talk or a menu is open: keep the reason in the console too
    console.warn("[realm]", msg);
    if (/Failed to fetch|NetworkError|not running|did not answer|Load failed/i.test(msg)) say("The realm is not answering. Your last change may not have saved.");
    else if (msg === "materials") say("Missing materials.");
    else if (msg === "station") say("Stand at the bench or the forge for that.");
    else if (msg.length < 90) say(msg);
    else say("The realm refused that.");
    audio.deny();
  }

  /** The server's inventory replaces ours. */
  function setItems(list: StackJson[]) {
    items = list.map((s) => ({ uid: s.uid, def: s.def, count: s.count, equipped: s.equipped, mod: s.mod ?? null }));
    syncGear();
    push();
  }

  /** Healing items that did not fit under the limit stay where they were. */
  function healLeft(n: number | undefined) {
    if (n && n > 0) say(`${HEAL_FULL}. ${n} left behind.`);
  }
  /** A cache is opened once, so it stays shut (and says why) until all of its healing items fit. */
  function cacheFull(list: readonly [string, number][] | undefined) {
    const n = (list ?? []).filter(([id]) => isHeal(id)).reduce((a, [, k]) => a + k, 0);
    return n > 0 && healFull("cons_bandage", n);
  }
  /** Before paying for something: true (and says so) when it is a healing item that will not fit. */
  function healFull(def: string, n: number, spend: readonly { id: string; n: number }[] = []) {
    // what is handed over first makes room: a draught brewed from a draught fits
    let after: Stack[] = items;
    for (const g of spend) after = consume(after, g.id, g.n) ?? after;
    if (roomFor(after, def) >= n) return false;
    say(HEAL_FULL + ".");
    audio.deny();
    return true;
  }
  function lootDrops(drops: { item: string; n: number }[], from?: Mob) {
    if (from && from.zone === P.zone && !P.dead && from.distTo(P.x, P.z) < 30) {
      // out of the body, onto the ground, then to you; each is named as you take it
      lootPop.burst(from.x, from.y, from.z, drops.map((d) => {
        const it = item(d.item);
        return { color: it.rarity === "common" ? 0xa88452 : new THREE.Color(RARITY_COLOR[it.rarity]).getHex(), land: () => floater(`+${d.n} ${it.name}`, P.x, P.y + 2.1, P.z, "heal") };
      }), groundAt);
      return;
    }
    drops.forEach((d, i) => floater(`+${d.n} ${item(d.item).name}`, P.x, P.y + 2.1 + i * 0.32, P.z, "heal"));
  }

  function charFlag(f: string) {
    if (online) rpc("vm_char_flag", { p_flag: f }, false).catch(netError);
  }

  function memberFlag(f: string) {
    rpc<{ items: StackJson[]; drops: { item: string; n: number }[]; full?: number }>("vm_member_flag", { p_flag: f })
      .then((r) => {
        setItems(r.items);
        lootDrops(r.drops);
        healLeft(r.full);
      })
      .catch(netError);
  }

  function worldFlag(f: string) {
    const o = online;
    return rpc<Record<string, boolean>>("vm_world_flag", { p_flag: f }).then((flagsNow) => {
      if (o && online === o) {
        if (o.room.sessionBound && flagsNow[f] === true) applyWorldFlag(f);
        o.room.event({ k: "flag", f }, true);
      }
      return flagsNow;
    });
  }

  /** World progress made by anyone (a legacy peer event or an authoritative realm response). */
  function applyWorldFlag(f: string) {
    worldFlags[f] = true;
    if (f === "slab" && !flags.slab) {
      flags.slab = true;
      weightX = 9;
    } else if (f === "nursery" && !flags.nursery) {
      flags.nursery = true;
      audio.thud();
    } else if (f === "gate" && !flags.gate && !gateOpening) startGate(false);
    else if (f === "cookie" && !flags.cookie) {
      flags.cookie = true;
      if (!seals.includes("seal_cookie")) seals = [...seals, "seal_cookie"];
    }
    const bdef = Object.values(BOSSES).find((b) => b.flag === f);
    const b = bdef && bosses.get(bdef.id);
    if (b) {
      // a fight in progress finishes on screen: the runner plays the fall (its snapshot brings it to everyone);
      // a boss nobody here is watching, or an idle one, just lies still
      if (b.st !== "dying" && b.st !== "dead") {
        if (b.fighting && !b.puppet) b.hp = 0;
        else if (!b.fighting || P.zone !== b.def.zone) b.setDead();
      } else if (b.st === "dying" && b.puppet && P.zone !== b.def.zone) b.setDead();
    }
  }

  /** This client struck the killing blow: ask the server for the loot (once per foe per spawn). */
  function claimKill(key: string, m?: Mob) {
    kills++;
    killHeal();
    if (m) noteKill(m.kind);
    else checkDeeds();
    if (m?.kind === "horse") {
      say("The rocking horse is still. The painted door is free.");
      audio.quest();
      deadLeft.set("dh", Infinity);
    }
    if (!online || !mobByKey.has(key)) return;
    // WILDLIFE-01: a wild animal's kill is claimed when its carcass is dressed (or spoils): see dressCarcass
    const wkind = m?.kind ?? MOB_SPAWNS.find((x) => x[0] === key)?.[1] ?? "";
    if (isWild(wkind) && (m ? !!m.wild : true)) {
      carcasses.fall(key, wkind, env.time, true);
      carcasses.claimHunter(key);
      return;
    }
    if (online.claims) {
      // MP-12: the realm splits the foe's reward among those who fought it; this client asks for its own share
      online.claims.claim(key, performance.now());
      return;
    }
    rpc<LootJson>("vm_loot", { p_mob: key })
      .then((r) => applyLoot(r, key, m))
      .catch(netError);
  }

  /** WILDLIFE-01: claims a carcass from the realm (vm_loot, once per life per world) and applies it like any kill. */
  function claimLoot(key: string, m?: Mob): Promise<LootJson> {
    return rpc<LootJson>("vm_loot", { p_mob: key }).then((r) => {
      applyLoot(r, key, m);
      return r;
    });
  }

  // ------------------------------------------------------------ wildlife: carcasses (WILDLIFE-01)
  /**
   * Dresses a carcass: the realm pays meat, hide and bone once per animal (vm_loot answers `dup` to any
   * later claim, from anyone), then every client lets the carcass sink. "spoil": its hunter walked
   * off; their claim is settled for them so kill credit is never lost.
   */
  function dressCarcass(m: Mob, how: "dress" | "spoil") {
    const key = m.key || mobKey.get(m) || "";
    const sp = m.species;
    if (!key || !sp || !carcasses.begin(key, env.time, how === "spoil")) return;
    const done = (stacks: WildStack[], dup: boolean) => {
      carcasses.settle(key, true);
      m.strip();
      online?.room.event({ k: "harv", m: key }, true);
      if (dup) {
        if (how === "dress") say("Someone has already dressed this one.");
        return;
      }
      if (how === "spoil") say(`You dress the ${sp} you left behind before it spoils.`);
      emitHarvest({ key, species: sp, stacks, how });
    };
    if (!online) {
      const stacks = roll(m.cfg.loot, rng);
      if (stacks.length) loot(stacks.map((x) => [x.id, x.n]));
      audio.gather("mat_fibre");
      done(stacks, false);
      return;
    }
    if (how === "dress") audio.gather("mat_fibre");
    claimLoot(key, m)
      .then((r) => done(r.dup ? [] : r.drops.map((d) => ({ id: d.item, n: d.n })), r.dup))
      .catch((e) => {
        carcasses.settle(key, false);
        // a spoil claim from too far away is simply lost; a knelt-for harvest says why it failed
        if (how === "spoil") {
          carcasses.forfeit(key);
          m.strip();
        } else netError(e);
      });
  }

  /** Once a frame: notes new carcasses, forgets old ones whose animal lives again, lets stale ones spoil. */
  function tendCarcasses() {
    for (const m of mobs) {
      if (!m.wild) continue;
      const key = m.key || mobKey.get(m);
      if (!key) continue;
      if (m.alive) {
        if (lying.delete(key)) carcasses.clear(key);
        continue;
      }
      lying.add(key);
      if (!m.stripped && carcasses.state(key) === null) carcasses.fall(key, m.wild.species, env.time, false);
      if (!m.stripped && carcasses.done(key)) m.strip();
    }
    for (const key of carcasses.spoil(env.time)) {
      const m = mobByKey.get(key);
      if (m && m.zone === P.zone && !P.dead && m.distTo(P.x, P.z) < 60) dressCarcass(m, "spoil");
      else {
        carcasses.forfeit(key);
        m?.strip();
      }
    }
  }

  type LootJson = { items: StackJson[]; drops: { item: string; n: number }[]; full?: number; dup: boolean; xp_gained?: number; level?: number; xp?: number; shared?: number };

  function applyLoot(r: LootJson, key: string, m?: Mob) {
    setItems(r.items);
    if (key === "wgc") openSoloBoneGate();
    if (r.dup) return;
    if (r.shared) questHint();
    lootDrops(r.drops, m);
    healLeft(r.full);
    const kind = m?.kind ?? MOB_SPAWNS.find((x) => x[0] === key)?.[1];
    if (kind) killCounts[kind] = (killCounts[kind] ?? 0) + 1;
    if (r.xp_gained) {
      if (m) floater(`+${r.xp_gained} XP`, m.x, m.y + m.cfg.height + 1.2, m.z, "info");
      // the server's total wins over our running sum (another tab, a quest, a boss)
      applyProgress({ xp: r.xp ?? xp + r.xp_gained, level: r.level });
    }
  }

  function openSoloBoneGate() {
    if (online?.realm.solo && !worldFlags.citadel_gate) {
      void worldFlag("citadel_gate").then(() => applyWorldFlag("citadel_gate")).catch(() => {});
    }
  }

  /** A blow on a boss: the server prices it against the shared health pool. Returns a local estimate for the number. */
  function bossHit(c: Boss, dmg: number, heavy: boolean, fire: boolean) {
    if (!online || !c.canTakeHit()) return 0;
    const f = c.hitFlags(P.x, P.z);
    let est = fire ? Math.round(dmg * 1.5) : dmg;
    if (f.perched && !fire) est = Math.max(1, Math.round(est * 0.5));
    if (heavy && f.behind && !fire) {
      est = Math.round(est * 1.3);
      floater("Back-stitch!", c.x, c.y + 3.6, c.z, "crit");
    }
    if (f.dizzy) est = Math.round(est * 1.3);
    const x = P.x;
    const z = P.z;
    const id = c.def.id;
    if (rematch === id) {
      c.netHit(Math.max(0, c.hp - est), x, z, heavy, fire);
      return est;
    }
    rpc<{ hp: number; max: number; dead: boolean; dealt: number }>("vm_boss_hit", { p_boss: id, p_heavy: heavy, p_fire: fire, p_behind: heavy && f.behind, p_perched: f.perched, p_dizzy: f.dizzy })
      .then((r) => {
        if (!r.dealt && !r.dead) return;
        if (r.max && r.max !== c.max) c.setMax(r.max);
        c.netHit(r.hp, x, z, heavy, fire);
        online?.room.event({ k: "bhp", b: id, hp: r.hp, x: r2(x), z: r2(z), hv: heavy ? 1 : 0, f: fire ? 1 : 0 }, true);
        if (r.dead) applyWorldFlag(c.def.flag);
      })
      .catch(netError);
    return est;
  }

  /** A boss fell in a shared world: the server already paid every fighter once. Show what we got. */
  async function finishBoss(id: string) {
    const def = BOSSES[id];
    if (!def || bossFinished.has(id)) return;
    bossFinished.add(id);
    noteKill("boss_" + id);
    syncRack();
    worldFlags[def.flag] = true;
    if (id === "cookie") {
      flags.cookie = true;
      if (!seals.includes("seal_cookie")) seals = [...seals, "seal_cookie"];
      for (const m of mobs) if (m.kind === "soldier" && m.zone === "over" && m.alive && !m.puppet) m.die();
    }
    const o = online;
    if (!o) return;
    // decided at entry, not now: a refresh during the fall may already carry the prize
    const due = rewardDue[id];
    const first = def.rewards[0][0];
    try {
      const c = await o.realm.character(o.charId);
      if (online !== o) return;
      setItems(c.items);
      applyChar(c);
      const prize = c.items.find((s) => s.def === first);
      if (due && prize) {
        rewardDue[id] = false;
        if (ITEMS[first]?.slot === "main" && ITEMS[first].family !== "pick") {
          items = equip(items, prize.uid);
          syncGear();
          rpc<{ items: StackJson[] }>("vm_equip", { p_uid: prize.uid }, false).then((r) => setItems(r.items)).catch(() => {});
        }
        reward = def.rewards.map(([rid]) => ({ id: rid, name: item(rid).name, desc: DESCRIPTIONS[rid] ?? "" }));
        rewardBoss = id;
        // a talk is never cut short: its end may take a quest (talkTo), so the prize waits for it
        if (mode === "play" || (MENU_MODES.includes(mode) && mode !== "talk")) mode = "reward";
        else rewardWaiting = true;
        audio.reward();
      } else say(prize ? `${def.name} falls again in this world.` : `${def.name} is defeated.`);
    } catch (e) {
      netError(e);
    }
    push();
  }

  function netState(): NetPlayer {
    return {
      x: r2(P.x), z: r2(P.z), y: r2(P.y), yw: r2(P.yaw), a: P.action, at: r2(P.action === "dead" ? P.at : P.at / P.dur), du: r2(P.dur), ac: actionCount,
      mv: r2(P.speed), sp: P.sprint ? 1 : 0, b: P.blocking ? 1 : 0, d: P.dead ? 1 : 0, zn: P.zone, cm: P.calm ? 1 : 0, cr: codex.crafts, tr: mode === "shop" || (mode === "talk" && talk?.trades.length) ? 1 : 0,
      hp: Math.ceil(P.hp), mh: P.maxHp, w: mainWeapon().id, sh: P.shield ? shieldCode(items.find((s) => s.equipped && ITEMS[s.def]?.moveset === "shield")?.def) : 0, ar: wornCode, kt: P.kit,
    };
  }

  type WorldSnap = { m: MobSnap[]; b: unknown; bi?: string };
  function worldSnap(): WorldSnap {
    const ps = env.players();
    // this client runs only its own zone: snapshot that zone's foes (and its boss)
    const near = (m: Mob) => ps.some((q) => q.zone === m.zone && Math.hypot(q.x - m.x, q.z - m.z) < 120);
    return {
      m: mobs.filter((m) => m.zone === P.zone && (near(m) || (m.state !== "idle" && m.state !== "dead"))).map((m) => m.snap()),
      b: zoneBoss()?.snap() ?? null,
      bi: zoneBoss()?.def.id ?? "",
    };
  }

  function onBundle(b: Bundle) {
    const o = online;
    if (!o) return;
    const now = performance.now();
    if (b.s) {
      const r = o.remotes.get(b.c);
      if (r) {
        const wasDead = r.state.dead;
        r.apply(b.s as NetPlayer, now);
        if (o.sa) {
          const t = Date.now();
          o.sa.sawState(b.c, (b.s as NetPlayer).a, (b.s as NetPlayer).ac, t);
          for (const ev of o.sa.retry(b.c, t)) onEvent(ev as Ev, b.c, true);
        }
        if (r.state.dead && !wasDead && r.state.zone === P.zone && Math.hypot(r.state.x - P.x, r.state.z - P.z) < 40) say(r.name + " is down. Reach them to pull them up.");
      }
    }
    if (b.w && b.wz === P.zone && !o.room.isRunner) {
      const w = b.w as WorldSnap;
      for (const sn of w.m) {
        const m = mobByKey.get(sn[0]) ?? nightPuppet(sn);
        if (m && m.puppet) {
          m.applySnap(sn);
          if (nightMobs.has(sn[0])) nightSeen.set(sn[0], performance.now());
        }
      }
      const zb = zoneBoss();
      if (w.b && zb && zb.puppet && (w.bi ?? "cookie") === zb.def.id && !(worldFlags[zb.def.flag] && zb.st === "dead")) zb.applySnap(w.b);
    }
    if (b.ev) for (const ev of b.ev) onEvent(ev, b.c);
  }

  function onEvent(ev: Ev, from: string, again = false) {
    const o = online;
    if (!o) return;
    const me = o.room.cid;
    if (o.sa && !o.sa.allow(ev, from, Date.now(), {
      self: { x: P.x, z: P.z, zone: P.zone },
      at: (cid) => o.remotes.get(cid)?.state ?? null,
      foe: (key) => { const m = findMob(key); return m ? { x: m.x, z: m.z, r: m.cfg.radius } : null; },
      beat: () => void heartbeat(),
    }, again)) return;
    const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
    switch (ev.k) {
      case "hurt": {
        if (ev.to !== me) return;
        const src = String(ev.src ?? "");
        env.hurtPlayer(Math.min(60, num(ev.d)), num(ev.sx, P.x), num(ev.sz, P.z), {
          knock: num(ev.kn, 1), unblockable: !!ev.ub, parryable: !!ev.pa, src,
          source: ev.pa ? { stagger: (t: number) => o.room.event({ k: "parry", src, t }, true) } : undefined,
        });
        return;
      }
      case "parry": {
        if (!o.room.isRunner) return;
        const t = Math.min(2, num(ev.t, 1));
        const pb = bosses.get(String(ev.src));
        if (pb && mpB() && !o.realm.solo) {
          // MP-32: the realm says whether this parry may stagger the boss (window, arena, one per 8 s)
          const id = pb.def.id;
          const by = from === me ? o.charId : o.remotes.get(from)?.charId;
          const now = Date.now();
          if (!by || !parryGate.ask(id, now)) return;
          void rpc<{ granted?: boolean }>("vm_parry", { p_boss: id, p_by: by, p_age: o.sa?.parryAge(from, id, now) ?? 0 })
            .then((a) => {
              if (!a?.granted) return;
              parryGate.granted(id, Date.now());
              pb.parry(t);
            })
            .catch(() => {});
          return;
        }
        if (pb) pb.parry(t);
        else findMob(ev.src)?.stagger(t);
        return;
      }
      case "hit": {
        const m = findMob(ev.m);
        if (!m || !m.alive) return;
        // only the client that runs the world applies blows (a hidden tab that used to run it must not)
        if (!m.puppet && o.room.isRunner) {
          m.takeHit(Math.min(80, Math.max(0, num(ev.d))), num(ev.x, m.x), num(ev.z, m.z), !!ev.hv, !!ev.f, o.remotes.get(from)?.state);
          if (!m.alive) o.room.event({ k: "kill", m: m.key, to: from }, true);
        } else m.showBlow(num(ev.x, m.x), num(ev.z, m.z), !!ev.hv, !!ev.f);
        return;
      }
      case "hx": {
        const m = findMob(ev.m);
        // (a client from before CB-02 sends no place: the foe is lit and leans from where it faces)
        if (m && m.puppet && m.alive) m.showBlow(num(ev.x, m.x + Math.sin(m.yaw)), num(ev.z, m.z + Math.cos(m.yaw)), !!ev.hv, !!ev.f);
        return;
      }
      case "kill":
        if (ev.to === me) claimKill(String(ev.m), findMob(ev.m));
        return;
      case "harv": {
        // another player dressed this carcass (the realm paid them; this only lets it sink here)
        const key = String(ev.m ?? "");
        const m = findMob(key);
        carcasses.taken(key);
        if (m && !m.alive) m.strip();
        return;
      }
      case "bhp": {
        // applied even after the world flag: the runner needs the killing blow to finish the fight
        const b = bosses.get(String(ev.b ?? "cookie"));
        if (b && b.st !== "dead") {
          b.netHit(num(ev.hp, b.hp), num(ev.x), num(ev.z), !!ev.hv, !!ev.f);
          if (num(ev.hp, 1) <= 0) applyWorldFlag(b.def.flag);
        }
        return;
      }
      case "breset": {
        const b = bosses.get(String(ev.b ?? "cookie"));
        if (b && !worldFlags[b.def.flag] && b.st !== "dying") b.reset();
        if (b) parryGate.reset(b.def.id);
        return;
      }
      case "bmax": {
        const b = bosses.get(String(ev.b));
        if (b) b.setMax(num(ev.m, b.max));
        return;
      }
      case "qs":
        // a party mission moved for someone: only a hint, the realm says what this character has
        questSync();
        return;
      case "hz":
        if (ev.to === me) localHazard({ kind: "rite", x: num(ev.x, P.x), z: num(ev.z, P.z), r: Math.min(4, num(ev.r, 2)), t: Math.min(8, num(ev.t, 5)), dmg: Math.min(80, num(ev.d, 30)), text: typeof ev.tx === "string" ? ev.tx : undefined });
        return;
      case "say":
        if (typeof ev.t === "string") speak(ev.t.slice(0, 120), false);
        return;
      case "flag":
        applyWorldFlag(String(ev.f));
        return;
      case "node": {
        const id = String(ev.id);
        const n = world?.nodes.find((x) => x.id === id);
        if (n) {
          nodeState.set(id, { left: num(ev.l), regrow: num(ev.rg, 75) });
          // AUDIO-02: another player gathering, heard from the node. Our own echo and replayed events stay silent;
          // nodes are overworld, so a player in a dungeon does not hear them through the walls.
          if (from !== me && !again && P.zone === "over") {
            const key = "node:" + from + ":" + id + ":" + num(ev.l);
            audio.gather(n.item, nodeAt(n, key));
            if (num(ev.l) <= 0) audio.spent(n.item, nodeAt(n, key + ":spent"));
            if (answers(n.kind, false) && Math.hypot(n.x - P.x, n.z - P.z) < 25) secondBell?.struck(n.x, n.z);
          }
        }
        return;
      }
      case "yd":
        if (from !== me && !again) world?.yard.receive(ev, me);
        return;
      case "wx":
        weightX = Math.max(weightX, Math.min(9, num(ev.v)));
        return;
      case "skim": {
        const s = o.remotes.get(from)?.state;
        const x = num(ev.x, NaN), z = num(ev.z, NaN), yaw = num(ev.yaw, NaN);
        // from somebody standing there, in the zone we are in
        if (P.zone !== "over" || !s || s.zone !== "over" || !(Math.hypot(s.x - x, s.z - z) < 6) || Number.isNaN(yaw)) return;
        world?.riverLife.skim({ x, y: groundAt(x, z), z, yaw, seed: num(ev.seed) });
        return;
      }
      case "bell":
        ringT = 3;
        if (P.zone === "over") audio.bell(0.22, 330);
        return;
      case "revive":
        if (mpB() && !online?.realm.solo) return; // MP-14: with the realm in charge, a peer's word cannot stand anyone up
        if (ev.to === me && P.dead && !waking) {
          P.dead = false;
          P.hp = Math.round(P.maxHp * 0.4);
          setHunger(Math.max(hunger, HUNGER_RESPAWN), true);
          P.action = "none";
          P.iframe = 1.2;
          mode = "play";
          sparks.burst(24, P.x, P.y + 1, P.z, 3, 0xffd28a, 1, 0.2, { up: 2, grav: -0.5 });
          audio.bell(0.12, 523);
          say(String(ev.by ?? "Someone") + " pulls you to your feet.");
          push();
        }
        return;
    }
  }

  /** Presence changed: add avatars for newcomers, drop the ones who left. */
  function syncPeers() {
    const o = online;
    if (!o || !world) return;
    for (const [cid, meta] of o.room.peers) {
      if (o.remotes.has(cid)) continue;
      // the same character reconnecting replaces its old avatar
      for (const [old, r] of o.remotes)
        if (r.charId === meta.ch) {
          r.remove();
          o.remotes.delete(old);
          audio.forgetSteps("remote:" + old);
        }
      o.remotes.set(cid, new RemotePlayer(cid, meta.ch, meta.name, lookToHuman(meta.look as Look), (meta.look as Look).body, (z) => zones.get(z)?.root ?? null, overlay));
      if (!o.names.has(meta.ch)) say(meta.name + " joined the world.");
      o.names.add(meta.ch);
    }
    for (const [cid, r] of o.remotes)
      if (!o.room.peers.has(cid)) {
        r.remove();
        o.remotes.delete(cid);
        audio.forgetSteps("remote:" + cid);
        o.sa?.gone(cid, Date.now());
        if (![...o.remotes.values()].some((x) => x.charId === r.charId)) {
          o.names.delete(r.charId);
          say(r.name + " left the world.");
        }
      }
    push();
  }

  /** Every few seconds (and before position-checked actions): save where we are, read the shared clock and progress. */
  function heartbeat(): Promise<void> {
    const o = online;
    if (!o) return Promise.resolve();
    o.beatT = 5;
    o.lastBeat = performance.now();
    const play = Math.floor(o.playAcc);
    o.playAcc -= play;
    const sent = Date.now();
    const asked = ++clockSeq;
    return rpc<HeartbeatJson>("vm_heartbeat", { p_x: r2(P.x), p_z: r2(P.z), p_yaw: r2(P.yaw), p_dungeon: P.zone === "castle", p_zone: P.zone, p_hp: Math.max(1, Math.round(P.hp)), p_play: play })
      .then((h) => {
        if (online !== o) return;
        // PROG-01: the realm now holds this position, so it can record the zone as walked
        if (realmMarks && zoneToNote(h, P.zone, realmZones)) markNote("zone");
        // asked before the eyes opened, answered after: the hour in it is the night just slept through
        if (asked > sleptSeq) {
          let dh = h.hour - hour;
          if (dh > 12) dh -= 24;
          if (dh < -12) dh += 24;
          if (Math.abs(dh) > 0.08) hour = h.hour;
          o.day = h.day;
        }
        for (const [f, on] of Object.entries(h.flags ?? {})) if (on) applyWorldFlag(f);
        for (const [id, st] of Object.entries(h.boss ?? {})) {
          if (!st) continue;
          o.boss[id] = st;
          const b = bosses.get(id);
          if (!b) continue;
          if (st.max > 0 && st.max !== b.max && !st.dead) b.setMax(st.max);
          // the server's pool is the truth: a lost "bhp" message cannot leave the runner's boss healthier
          if (!b.puppet && b.fighting && st.hp < b.hp) b.hp = st.hp;
        }
        o.room.aloneHint = h.online <= 1;
        o.sa?.heard(h.lease, h.zone ?? P.zone, Date.now(), sent);
        o.room.refreshSessions();
      })
      .catch(() => {
        /* a missed beat: the next one retries */
      });
  }

  /** Ask the realm to size this boss for the fighters it counts in the arena, and tell everyone the answer. */
  function sizeBoss(b: Boss) {
    const o = online!, id = b.def.id;
    rpc<Record<string, BossJson>>("vm_boss_reset", { p_boss: id })
      .then((all) => {
        const st = all?.[id];
        if (online !== o || !st) return;
        o.boss[id] = st;
        parryGate.reset(id);
        b.setMax(st.max);
        o.room.event({ k: "bmax", b: id, m: st.max }, true);
      })
      .catch(() => {})
      .finally(() => bossSizer.done());
  }

  /** The runner resets an abandoned fight so the next attempt starts fresh, for everyone. */
  function runnerDuties(dt: number) {
    const o = online!;
    const b = zoneBoss();
    if (!b || worldFlags[b.def.flag] || !b.fighting || b.st === "intro") {
      o.arenaEmptyT = 0;
      return;
    }
    const A = arenaOf(b.def);
    const anyone = env.players().some((q) => q.zone === b.def.zone && !q.dead && Math.hypot(q.x - A.x, q.z - A.z) < A.r + 4);
    o.arenaEmptyT = anyone ? 0 : o.arenaEmptyT + dt;
    if (o.arenaEmptyT > 6) {
      o.arenaEmptyT = 0;
      b.reset();
      parryGate.reset(b.def.id);
      rpc("vm_boss_reset", { p_boss: b.def.id }).catch(() => {});
      o.room.event({ k: "breset", b: b.def.id }, true);
    }
  }

  /** Start or stop simulating enemies and Cookie (called the moment the role changes). */
  function applyRole(force = false) {
    const o = online;
    if (!o) return;
    const runner = o.room.isRunner;
    if (runner === o.runner && !force) return;
    o.runner = runner;
    for (const m of mobs) {
      const key = mobKey.get(m);
      const respawnT = zoneUnloadEnabled && soloSession() && key && reloadedTimers.has(key) && !m.alive && Number.isFinite(m.respawnT) ? m.respawnT : undefined;
      m.setPuppet(!runner);
      if (respawnT !== undefined) m.respawnT = respawnT;
      if (m.alive && key) reloadedTimers.delete(key);
    }
    for (const b of bosses.values()) b.setPuppet(!runner);
  }

  function netFrame(rdt: number) {
    const o = online!;
    const now = performance.now();
    // a long gap between frames means the page slept (a locked phone): listen before taking over
    if (rdt >= 1) o.room.resume();
    o.sa?.frame(Date.now());
    o.room.elect();
    applyRole();
    const runner = o.room.isRunner;
    for (const r of o.remotes.values()) r.update(rdt, now, env.time, P.zone);
    o.tickT -= rdt;
    if (o.tickT <= 0) {
      o.tickT = 1 / o.room.rate;
      o.room.tick(netState(), runner ? worldSnap() : undefined);
    }
    if (weightX > o.wxSent + 0.3) {
      o.wxSent = weightX;
      o.room.event({ k: "wx", v: r2(weightX) });
    }
    o.playAcc += rdt;
    o.beatT -= rdt;
    flushEngage();
    if (o.beatT <= 0) void heartbeat();
    if (runner) runnerDuties(rdt);
    questT -= rdt;
    if (questT <= 0) {
      questT = 1;
      questTick();
    }
    if (banner && performance.now() - banner.at > 5200) {
      banner = null;
      push();
    }
  }

  // ------------------------------------------------------------ progression, quests and shops
  const questContent = () => soloSession() ? 2 : online?.content ?? 1;

  function questCtx(): QuestCtx {
    return {
      level, content: questContent(), zone: P.zone, x: P.x, z: P.z,
      act1Missions: online?.act1Missions ?? false,
      entered: flags.entered,
      hostedQuestIds: online?.hostedQuestIds,
      count: (id) => countOf(items, id),
      charFlag: (f) => (f === "talked" ? flags.talked : f === "ember" ? flags.ember : false),
      worldFlag: (f) => !!worldFlags[f] || !!(flags as Record<string, boolean>)[f],
      kills: (k) => killCounts[k] ?? 0,
      boss: (id) => !!worldFlags[BOSSES[id]?.flag ?? id],
    };
  }

  function showBanner(title: string, sub: string) {
    banner = { title, sub, at: performance.now() };
    push();
  }

  // ------------------------------------------------------------ bestiary, deeds, hints, minimap
  const ELITES = new Set(["kennelmaster", "horse", "standard_bearer", "grave_confessor", "witch"]);
  let deedQueue: string[] = [];
  let deedT = 0;
  let markQueue: [string, string][] = [];
  let techQueue: string[] = [];
  /** false while a character is still loading: its level is not known yet, so focus must not be judged */
  let techReady = false;
  function checkDeeds() {
    const ctx = { c: codex, level, shrines: discovered.size, deaths, kills };
    for (const d of DEEDS) {
      if (codex.d.includes(d.id) || !d.ok(ctx)) continue;
      codex.d.push(d.id);
      deedQueue.push(d.name);
    }
    checkMarks(ctx.deaths);
    saveCodex(codexId, codex);
  }
  /** Re-reads what the character has earned; a newly reached rank is announced once. */
  function foundPlace(id: string) {
    if (codex.f.includes(id)) return;
    codex.f.push(id);
    saveCodex(codexId, codex);
    if (RUMOURS[id]) showBanner("HIDDEN PLACE FOUND", RUMOURS[id].name);
  }
  function checkMarks(fallen: number, quiet = false) {
    const x = { c: markCodex(), deaths: fallen };
    marks = markBonuses(x);
    refreshMods();
    for (const m of MARKS) {
      const r = markRank(m, m.count(x));
      if (r <= (codex.m[m.id] ?? 0)) continue;
      codex.m[m.id] = r;
      if (!quiet) markQueue.push([`${m.name} ${RANK_NAMES[r]}`, markBoon(m, r)]);
    }
    syncBelt();
    checkTechniques(x, quiet);
  }
  /** DISC-01: a Technique whose level and Mark are both met is announced once; focus never holds one that is not open. */
  function checkTechniques(x: { c: Codex; deaths: number }, quiet: boolean) {
    if (!techReady) return;
    const seen = (codex.tk ??= []);
    for (const id of openTechniques(level, x)) {
      if (seen.includes(id)) continue;
      seen.push(id);
      if (!quiet) techQueue.push(id);
    }
    const kept = cleanFocus(focus, level, x);
    if (kept.length !== focus.length) {
      focus = kept;
      codex.fo = focus;
    }
    tech.setFocus(focus);
  }
  function noteKill(kind: string) {
    if (!BEASTS[kind]) return noteBounty(kind);
    codex.k[kind] = (codex.k[kind] ?? 0) + 1;
    if (realmMarks) realmMarks.k[kind] = (realmMarks.k[kind] ?? 0) + 1;
    noteBounty(kind);
    checkDeeds();
  }
  function noteZone(z: string) {
    if (realmMarks && !realmMarks.z.includes(z)) realmMarks.z.push(z);
    if (codex.z.includes(z)) return;
    codex.z.push(z);
    checkDeeds();
  }
  function surveyHere() {
    if (cold || (fadeTarget === 1 && fade < 1) || P.dead || !online) return;
    if (revealSurvey(codex.survey ??= {}, P.zone, P.x, P.z)) saveCodex(codexId, codex);
  }
  function showTip(id: string) {
    if (mode !== "play" || !TIPS[id] || codex.t.includes(id)) return;
    if (tipBlocked()) pendingTips.add(id);
    else if (!tip && !pausedTip) {
      pendingTips.add(id);
      flushTips();
    }
  }
  function tipBlocked() {
    return compactTouch.matches && !!prompt && !(P.zone === "over" && (building || chestKey));
  }
  function flushTips() {
    const blocked = tipBlocked();
    if (blocked && tip) {
      pausedTip = tip;
      tip = null;
      push();
    }
    if (tip) return;
    if (pausedTip) {
      if (blocked) return;
      tip = { ...pausedTip, at: performance.now() };
      pausedTip = null;
      push();
      return;
    }
    const id = nextTip(pendingTips, codex.t, blocked);
    if (!id) return;
    codex.t.push(id);
    saveCodex(codexId, codex);
    tip = { text: TIPS[id], at: performance.now() };
    push();
  }
  /** A few times a second: deeds waiting to be announced, and hints for what is in front of the player. */
  function codexTick(dt: number) {
    if (mode !== "play") return;
    if (tip && performance.now() - tip.at > 9000) tip = null;
    flushTips();
    deedT -= dt;
    // a boss reveal has the middle of the screen to itself
    if (introCam > 0 || performance.now() - placeAt < 4200) {
      /* wait */
    } else if (deedQueue.length && deedT <= 0 && (!banner || performance.now() - banner.at > 4000)) {
      showBanner("DEED DONE", deedQueue.shift()!);
      audio.quest();
      deedT = 4.5;
    } else if (markQueue.length && deedT <= 0 && (!banner || performance.now() - banner.at > 4000)) {
      const [name, boon] = markQueue.shift()!;
      showBanner("THE MARCH MARKS YOU", `${name} · ${boon}`);
      audio.quest();
      deedT = 5.5;
    } else if (techQueue.length && deedT <= 0 && (!banner || performance.now() - banner.at > 4000)) {
      const id = techQueue.shift()!;
      const t = TECHNIQUES.find((q) => q.id === id);
      if (t) showBanner("A TECHNIQUE OPENS", `${t.name} · take it into focus in the journal`);
      else showBanner("TECHNIQUES OPEN", `The March has opened ${codex.tk?.length ?? 0} to you · choose your focus in the journal`);
      sparks.burst(30, P.x, P.y + 1.2, P.z, 3, 0xfff0c0, 1.0, 0.2, { up: 3, grav: -0.5 });
      audio.reward();
      deedT = 5.5;
    }
    tipT -= dt;
    if (tipT > 0) return;
    tipT = 0.5;
    surveyHere();
    noteZone(P.zone);
    if (deepDown()) return; // what is on the grass overhead is no news down here
    let seen = false;
    for (const m of mobs) {
      if (!m.alive || m.zone !== P.zone || m.cfg.flees) continue;
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (d > 14) continue;
      if (!codex.s.includes(m.kind)) {
        codex.s.push(m.kind);
        seen = true;
      }
      if (ELITES.has(m.kind)) showTip("elite");
      else if (d < 9) showTip(codex.t.includes("fight") && P.shield ? "block" : "fight");
    }
    if (seen) saveCodex(codexId, codex);
    if (P.hp / P.maxHp < 0.35 && !P.dead) showTip("hurt");
    if (stationNear !== "hand") showTip("station");
    for (const sh of SHRINES) if (sh.zone === P.zone && Math.hypot(toWorld(sh.zone, sh.x, sh.z).x - P.x, sh.z - P.z) < 7) showTip("shrine");
    if (level >= 2) showTip("level");
    if (talentFree(level, talents) > 0 && codex.t.includes("level")) showTip("talent");
    if (focusFree() > 0) showTip("technique");
    if (kills >= 3) showTip("back");
    if (!sharedNow()) for (const f of FINDS) {
      const m = findMeshes.get(f.id);
      if (m && f.zone === P.zone && !found(f.id) && Math.hypot(m.x - P.x, m.z - P.z) < 16) showTip("find");
    }
    if (playTime > 45) showTip("radar");
  }
  function codexView(): NonNullable<Hud["codex"]> {
    const mv = marksView({ c: markCodex(), deaths });
    const places = placesView(codex.r, placeFound);
    return {
      beasts: Object.entries(BEASTS).map(([id, b]) => {
        const kills = codex.k[id] ?? 0;
        const seen = kills > 0 || codex.s.includes(id);
        const rank = studyRank(kills, seen, !!b.boss);
        const d = (MOBS as Record<string, (typeof MOBS)[MobKind] | undefined>)[id];
        const facts = d && { hp: d.hp, fireWeak: d.fireWeak, loot: [...new Set(d.loot.map((l) => item(l[0])?.name ?? l[0]))], attacks: d.attacks.map((a) => ({ name: a.name, tell: a.tell })) };
        return { id, name: b.name, where: b.where, lore: b.lore, kills, seen, boss: !!b.boss, rank, notes: studyNotes(rank, facts), next: studyNext(rank, kills) };
      }),
      deeds: DEEDS.map((d) => ({ id: d.id, name: d.name, text: d.text, done: codex.d.includes(d.id) })),
      bounties: sharedNow() ? [] : (() => {
        const b = bountyBook();
        return b.ids.map((id, i) => {
          const d = BOUNTIES.find((x) => x.id === id)!;
          return { id, name: d.name, text: d.text, n: Math.min(b.n[i], d.n), of: d.n, paid: b.paid[i], reward: `${d.crowns} crowns` + (d.item ? ` · ${d.item[1]} ${item(d.item[0]).name}` : "") };
        }).filter((x) => x.name);
      })(),
      story: storyView(codex.sb, cookieDown() || !!codex.k.boss_cookie || isDone(quests, "q_cookie")),
      finds: { caches: FINDS.filter((f) => f.kind === "cache" && found(f.id)).length, stones: FINDS.filter((f) => f.kind === "stone" && found(f.id)).length },
      talents: {
        free: talentFree(level, talents),
        trees: (Object.keys(TREES) as (keyof typeof TREES)[]).map((t) => ({
          id: t, name: TREES[t].name, sub: TREES[t].sub,
          list: TALENTS.filter((d) => d.tree === t).map((d) => ({ id: d.id, name: d.name, rank: talents[d.id] ?? 0, max: d.max, text: d.text(Math.max(1, talents[d.id] ?? 0)), next: (talents[d.id] ?? 0) > 0 && (talents[d.id] ?? 0) < d.max ? d.text((talents[d.id] ?? 0) + 1) : "" })),
        })),
      },
      disciplines: disciplinesView(level, { c: markCodex(), deaths }, focus),
      marks: mv,
      places,
      card: cardView(mv, {
        level,
        kills: Object.values(codex.k).reduce((n, v) => n + v, 0),
        deaths: Math.max(deaths, codex.falls),
        bosses: Object.keys(codex.k).filter((k) => k.startsWith("boss_")).length,
        lands: codex.z.filter((z) => !isCave(z)).length,
        places: places.filter((p) => p.found).length,
        placesOf: places.length,
        dodges: codex.dodges,
        parries: codex.parries,
      }),
    };
  }
  const RADAR_R = 46;
  function radar(): NonNullable<Hud["radar"]> {
    const pts: [number, number, string][] = [];
    const add = (x: number, z: number, k: string, clamp = false) => {
      const dx = x - P.x;
      const dz = z - P.z;
      let d = Math.hypot(dx, dz);
      if (d > RADAR_R) {
        if (!clamp) return;
        d = RADAR_R;
      }
      const rel = Math.atan2(dx, dz) - camYaw;
      pts.push([Math.round(Math.sin(rel) * d * 10) / 10, Math.round(Math.cos(rel) * d * 10) / 10, k]);
    };
    for (const sh of SHRINES) if (sh.zone === P.zone) add(toWorld(sh.zone, sh.x, sh.z).x, sh.z, "s");
    for (const p of PORTALS) if (p.from === P.zone) add(toWorld(p.from, p.x, p.z).x, p.z, "p");
    for (const n of npcs) if (n.zone === P.zone) add(n.x, n.z, "n");
    for (const m of mobs) if (m.alive && m.zone === P.zone) add(m.x, m.z, m.cfg.flees ? "a" : ELITES.has(m.kind) ? "e" : "m");
    const zb = zoneBoss();
    if (zb && zb.st !== "dead" && zb.st !== "dying") add(zb.x, zb.z, "b");
    if (online) for (const r of online.remotes.values()) if (r.state.zone === P.zone && r.live(performance.now())) add(r.state.x, r.state.z, "f");
    // DISC-01 Seeker's Eye: what is still hidden nearby shows as a glint
    const glint = tech.glintRange();
    if (glint > 0 && !sharedNow())
      for (const f of FINDS) {
        const m = findMeshes.get(f.id);
        if (m && f.zone === P.zone && !found(f.id) && Math.hypot(m.x - P.x, m.z - P.z) < glint) add(m.x, m.z, "g");
      }
    const obj = objective();
    if (obj.at && zoneAt(obj.at.x) === P.zone) add(obj.at.x, obj.at.z, "o", true);
    return { r: RADAR_R, pts };
  }

  /** Mirrors the server's view of this character's experience, level, health and quests. */
  function applyProgress(p: { xp?: number; level?: number; xp_lo?: number; xp_hi?: number; max_hp?: number; quests?: QuestBook; kill_counts?: Record<string, number> }, announce = true) {
    const before = level;
    if (p.xp !== undefined) xp = p.xp;
    level = p.level ?? levelOf(xp);
    xpLo = p.xp_lo ?? LEVEL_XP[level - 1] ?? 0;
    xpHi = p.xp_hi ?? LEVEL_XP[level] ?? xpLo;
    const st = statsFor(level);
    baseMaxHp = p.max_hp ?? st.maxHp;
    baseMaxStam = st.maxStam;
    baseMana = st.mana;
    P.maxHp = baseMaxHp;
    P.maxStam = baseMaxStam;
    if (P.maxMana > 0) P.maxMana = st.mana;
    applyTalents();
    if (level !== before) checkTechniques({ c: markCodex(), deaths }, !announce);
    if (p.quests) quests = p.quests;
    if (p.kill_counts) Object.assign(killCounts, p.kill_counts);
    if (announce && level > before) {
      P.hp = P.maxHp;
      P.stam = P.maxStam;
      sparks.burst(40, P.x, P.y + 1.2, P.z, 3, 0xffd86a, 1.2, 0.22, { up: 3, grav: -0.5 });
      audio.reward();
      showBanner("Level " + level, `Health ${P.maxHp} · Stamina ${P.maxStam}` + (talentFree(level, talents) > 0 ? " · A talent point to spend in the journal" : ""));
    }
    push();
  }

  function applyChar(c: CharacterJson, announce = true) {
    bookQuietUntil = performance.now() + 5000;
    noteRealmCrafts(c.crafts);
    noteRealmMarks(c.marks);
    applyProgress({ xp: c.xp, level: c.level, xp_lo: c.xp_lo, xp_hi: c.xp_hi, max_hp: c.max_hp, quests: c.quests, kill_counts: c.kill_counts }, announce);
  }

  let questSyncAt = 0;
  let questSyncing = false;
  /**
   * Party missions (data/quests.ts `shared`): asks the realm what this character now holds. Run on
   * a hint from a party member and every 20 s in company, so a late joiner or a missed hint catches up.
   */
  function questSync() {
    const o = online;
    if (!o || questSyncing) return;
    questSyncing = true;
    questSyncAt = performance.now() + 20000;
    rpc<{ got: string[]; character: CharacterJson; items?: StackJson[] }>("vm_quest_sync", {})
      .then((r) => {
        if (online !== o || !r?.character) return;
        const was = quests;
        applyChar(r.character);
        let paid = false;
        for (const [id, st] of Object.entries(quests)) {
          const def = QUEST_BY_ID[id];
          if (!def?.shared || !questOpen(def, questContent())) continue;
          const old = was[id];
          if (!old) {
            audio.quest();
            say("Party mission: " + (def.steps[st.s]?.text ?? def.name));
          } else if (st.done && !old.done) {
            paid = true;
            audio.reward();
            showBanner(def.name, "Party mission complete");
          } else if (st.s > old.s) {
            say(def.steps[st.s]?.text ?? def.name);
          }
        }
        // only a payment changes what is carried
        if (paid && r.items) setItems(r.items);
        push();
      })
      // a realm without the function (older SQL) has no party missions: nothing to do
      .catch(() => { questSyncAt = performance.now() + 120000; })
      .finally(() => { questSyncing = false; });
  }
  const questHint = () => online?.room.event({ k: "qs" }, true);

  /** A quest just taken from its giver whose opening is "find me and talk": the talk reopens by itself once the realm has moved the quest to that step (systems/quests.ts carriesOn). */
  let carryOn: { npc: Npc; quest: string; step: number; until: number } | null = null;

  function questTick() {
    if (!online || mode === "title" || mode === "select" || mode === "create" || mode === "loading") return;
    if (online.remotes.size > 0 && performance.now() > questSyncAt) questSync();
    const ctx = questCtx();
    for (const id of autoStarts(quests, level, ctx.content)) questCall(id, "start");
    if (carryOn) {
      const c = carryOn;
      // a prize screen that waited for the talk does not run the clock down
      if (mode === "reward") c.until = performance.now() + 8000;
      const st = quests[c.quest];
      if (performance.now() > c.until || !st || st.done || st.s > c.step || c.npc.zone !== P.zone || Math.hypot(c.npc.x - P.x, c.npc.z - P.z) > 6) carryOn = null;
      else if (st.s === c.step && mode === "play") {
        carryOn = null;
        talkTo(c.npc);
      }
    }
    for (const id of readyToStep(quests, ctx)) {
      const step = QUEST_BY_ID[id].steps[quests[id].s];
      // a "reach" is checked against the saved position: save it first
      questCall(id, "step", step?.k === "reach");
    }
  }

  function questCall(id: string, op: "start" | "step", beatFirst = false, then?: (r: QuestJson) => void) {
    const o = online;
    if (!o || !questOpen(QUEST_BY_ID[id], questContent())) return;
    const now = performance.now();
    if ((questWait.get(id) ?? 0) > now) return;
    questWait.set(id, now + 60000);
    (beatFirst ? heartbeat() : Promise.resolve())
      .then(() => rpc<QuestJson>("vm_quest", { p_quest: id, p_op: op }))
      .then((r) => {
        if (online !== o) return;
        questWait.set(id, 0);
        questResult(id, op, r);
        if ((r as QuestJson & { party?: number }).party) questHint();
        then?.(r);
      })
      .catch((e: Error) => {
        const step = QUEST_BY_ID[id]?.steps[quests[id]?.s ?? 0];
        questWait.set(id, performance.now() + (/not yet/i.test(e?.message ?? "") ? (step?.k === "boss" ? 30000 : 4000) : 15000));
      });
  }

  function questResult(id: string, op: "start" | "step", r: QuestJson) {
    const q = QUEST_BY_ID[id];
    const wasDone = !!quests[id]?.done;
    quests = r.quests ?? quests;
    if (r.items) setItems(r.items);
    applyProgress({ xp: r.xp, level: r.level });
    if (!q) return;
    if (op === "start") {
      audio.quest();
      const on = carriesOn(q, giverAt(q.giver)?.zone ?? null);
      say((q.main ? "" : "New quest: ") + (on !== null ? q.name : (q.steps[0]?.text ?? q.name)));
      return;
    }
    if (r.done && !wasDone) {
      audio.reward();
      const gifts = [q.rewards.xp ? q.rewards.xp + " XP" : "", q.rewards.crowns ? q.rewards.crowns + " crowns" : "", ...q.rewards.items.map(([it, n]) => (n > 1 ? n + " " : "") + item(it).name)].filter(Boolean).join(" · ");
      if (id === "q_gate") showBanner("KINGDOM UNLOCKED", "Harrenvale opens its gates: smiths, armourers, a tavern, the Castellan's work.");
      else showBanner(q.name, "Quest complete · " + gifts);
      // the last road of this chapter ends here
      if (id === "q_wasteland" || (id === "q_keep" && questContent() < 2)) {
        ending = id === "q_wasteland" ? "graveking" : "finlay";
        setTimeout(() => {
          if (mode === "play" || mode === "reward") {
            mode = "end";
            audio.reward();
            push();
          } else endingDue = true;
        }, 5600);
      }
      return;
    }
    const next = q.steps[r.step];
    if (next) {
      audio.quest();
      say(next.text);
    }
  }

  function shopView(id: string): Hud["shop"] {
    const sh = SHOPS.find((x) => x.id === id);
    if (!sh) return null;
    const crowns = countOf(items, "coin_crown");
    return {
      id: sh.id, name: sh.name + (sh.id === "hf_corrin" ? corrinStock.sign() : ""), buys: sh.buys,
      stock: sh.stock.map(([it, price]) => {
        const p = price ?? ITEMS[it]?.value ?? 1;
        return { id: it, name: item(it).name + (sh.id === "hf_corrin" ? corrinStock.tail(it) : ""), price: p, ok: crowns >= p && (sh.id !== "hf_corrin" || corrinStock.has(it, hour)) };
      }),
      sell: sh.buys
        ? items
            .filter((s) => {
              const d = ITEMS[s.def];
              return d && !d.soulbound && d.kind !== "key" && d.kind !== "coin" && !s.equipped && Math.floor(d.value * SELL_RATE) >= 1;
            })
            .map((s) => ({ uid: s.uid, id: s.def, name: item(s.def).name, count: s.count, price: Math.floor(item(s.def).value * SELL_RATE) }))
        : [],
    };
  }

  function openShop(id: string) {
    if (!SHOPS.some((x) => x.id === id)) return;
    shopId = id;
    talk = null;
    talkQueue = [];
    mode = "shop";
    audio.ui();
    // the server checks the counter from the saved position
    void heartbeat();
    push();
  }

  function buy(itemId: string, n: number) {
    if (!shopId || healFull(itemId, n)) return;
    // Corrin sells only what is on the counter (hearthfen-stock.ts)
    const corrin = shopId === "hf_corrin", answered = corrin ? corrinStock.hold(itemId, n, hour) : undefined;
    if (answered === null) return say("Corrin: “Sold out. There’s more at dawn.”");
    rpc<{ items: StackJson[]; crowns: number }>("vm_buy", { p_shop: shopId, p_item: itemId, p_n: n })
      .then((r) => {
        setItems(r.items);
        audio.pickup();
        if (corrin) corrinStock.sold(itemId, n, hour);
        say(`Bought ${n > 1 ? n + " " : ""}${item(itemId).name}`);
      })
      .catch(netError)
      .finally(() => answered?.());
  }

  function sell(uid: string, n: number) {
    if (!shopId) return;
    const s = items.find((x) => x.uid === uid), corrin = shopId === "hf_corrin";
    rpc<{ items: StackJson[]; crowns: number }>("vm_sell", { p_shop: shopId, p_uid: uid, p_n: n })
      .then((r) => {
        setItems(r.items);
        audio.pickup();
        if (s && corrin) corrinStock.bought(s.def, n, hour); // back out on his counter
        if (s) say(`Sold ${n > 1 ? n + " " : ""}${item(s.def).name}`);
      })
      .catch(netError);
  }

  function onlineHud(): OnlineHud {
    const o = online!;
    const now = performance.now();
    const zone = (zn: ZoneId, x: number, z: number) => (zn === "over" ? REGION_TITLE[regionAt(x, z)][0] : ZONES[zn]?.name ?? zn);
    const players: OnlineHud["players"] = [{ name, hp: Math.ceil(P.hp), max: P.maxHp, dead: P.dead, me: true, away: false, zone: zone(P.zone, P.x, P.z) }];
    for (const r of o.remotes.values())
      players.push({ name: r.name, hp: r.state.hp, max: r.state.maxHp, dead: r.state.dead, me: false, away: !r.live(now), zone: zone(r.state.zone, r.state.x, r.state.z) });
    return { solo: o.realm.solo, code: o.code, world: o.worldName, day: o.day, status: o.room.status, runner: o.room.isRunner, players };
  }

  function leaveOnline() {
    working = 0;
    digSwing = false;
    void digging?.open(null);
    earthBusy = workOpen = false;
    selected = null;
    pendingExcavation = null;
    const excavation = world?.terrain.excavation;
    if (excavation?.stats().addedTriangles) {
      excavation.field.restore(undefined);
      excavation.rebuild();
      field.changed();
    }
    homestead = emptyHomestead();
    homeReady = building = removing = homeBusy = false;
    chestKey = null;
    homeView?.refresh(homestead, false);
    field.changed();
    const o = online;
    if (!o) return;
    void rpc("vm_heartbeat", { p_x: r2(P.x), p_z: r2(P.z), p_yaw: r2(P.yaw), p_dungeon: P.zone === "castle", p_zone: P.zone, p_hp: Math.max(1, Math.round(P.hp)), p_play: Math.floor(o.playAcc) })
      .catch(() => {})
      .finally(() => o.realm.call("vm_leave", { p_world: o.worldId, p_char: o.charId }).catch(() => {}));
    o.room.leave();
    for (const r of o.remotes.values()) r.remove();
    o.remotes.clear();
    online = null;
    terrainPickups.bind(null, null);
    realmCrafts = null;
    realmMarks = null;
    realmZones.clear();
    realmTalents = false;
    seamState.clear();
    strikeIds.clear();
    miningBusy = false;
    for (const m of mobs) m.setPuppet(false);
    for (const b of bosses.values()) b.setPuppet(false);
    pendingRevive = null;
  }

  // ------------------------------------------------------------ public api
  function savedZone(id: string, shared: boolean): ZoneId | null {
    if (!Object.hasOwn(ZONES, id)) return null;
    const target = id as ZoneId;
    if (target !== "castle" && !zones.has(target) && !ZONE_BUILDERS[target]) return null;
    // A legacy solo save can already be inside Burger Land without having opened the Green Gate.
    if (target === "burger") return shared ? null : target;
    const reachable = new Set<ZoneId>(["over"]);
    for (const zone of reachable) {
      if (zone === target) return zone;
      for (const p of PORTALS) {
        if (p.from !== zone || !portalOpen(p, shared)) continue;
        if (p.id === "over_castle" && !flags.entered && !hasEdge()) continue;
        reachable.add(p.to);
      }
    }
    return null;
  }

  function beginPlay() {
    buildInteracts();
    syncGear();
    region = null;
    mode = "play";
    lookT = 10;
    camYaw = P.yaw;
    thirdPitch = 0.3;
    camPitch = view.first ? eyePitch : thirdPitch;
    snapCam();
    for (const b of bosses.values()) {
      b.setPuppet(false);
      if (worldFlags[b.def.flag]) b.setDead();
      else b.reset();
      if (online) b.setPuppet(!online.room.isRunner);
    }
    if (online) online.runner = online.room.isRunner;
    spawnMobs();
    setZone(P.zone);
    if (P.zone === "castle" && P.z > DUN.galleryZ1 && !flags.nursery && !flags.cookie && dun) {
      P.x = dun.anchors.nurseryDoor.x;
      P.z = dun.anchors.nurseryDoor.z - 2;
    }
    push();
  }

  const api: GameApi = {
    piecesNear: (kind, radius) => P.zone === "over" ? piecesNear(homestead, kind, P, radius) : [],
    earthCommand,
    build,
    hotbarSelect,
    hotbarCycle,
    hotbarAssign,
    hotbarClear,
    aimBuild(x, y) {
      if (!building) return;
      const rect = canvas.getBoundingClientRect();
      buildReach = 0;
      buildAim ??= new THREE.Vector2();
      buildAim.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
      updateBuild();
    },
    chest(type, id) {
      if (chestKey) void changePlot({ type, key: chestKey, id });
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      hands?.dispose();
      reducedMotion.removeEventListener("change", applyMotionBlur);
      perfHud.dispose();
      steed?.dispose();
      companion.dispose();
      leaveOnline();
      terrainPickups.dispose();
      digging?.dispose();
      homeView?.dispose();
      field.dispose();
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("wheel", onHotbarWheel);
      offInput();
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
      skyEnv?.dispose();
      renderer.dispose();
      delete window.__veyr;
    },
    subscribe(fn) {
      subs.add(fn);
      const s = snapshot();
      if (stowedWeaponId(hotbar, mainWeapon().id) !== stowedId) syncStowed();
      fn(s);
      return () => subs.delete(fn);
    },
    create(l) {
      if (mode === "loading") return;
      look = l;
      previewSpin = 0;
      mode = "create";
      P.x = -3.4;
      P.z = -1.2;
      P.yaw = 2.35;
      setZone("over");
      buildPlayer();
      P.y = world ? world.groundAt(P.x, P.z) : 0;
      push();
    },
    preview(l) {
      look = l;
      buildPlayer();
    },
    previewCharacter(l, list) {
      // Selection screen: the character stands on the title scene in their own
      // gear, idle-animating. This only swaps the in-memory rig and items —
      // nothing here writes a save; entering a world reloads everything from
      // the realm (startOnline), so previewing one character can never leak
      // items or progress into another's save.
      if (mode === "loading" || mode === "play") return;
      look = l;
      mode = "select";
      P.x = -3.4;
      P.z = -1.2;
      P.yaw = 2.35;
      setZone("over");
      items = list.map((s) => ({ uid: s.uid, def: s.def, count: s.count, equipped: s.equipped, mod: s.mod ?? null }));
      buildPlayer();
      P.y = world ? world.groundAt(P.x, P.z) : 0;
      push();
    },
    spinPreview(dx) {
      if (mode !== "select") return;
      previewSpin = (previewSpin + dx) % (Math.PI * 2);
    },
    toTitle() {
      leaveOnline();
      previewSpin = 0;
      mode = "title";
      talk = null;
      reward = null;
      setZone("over");
      titleCam();
      push();
    },
    cancelMouse(attack, block) {
      if (attack) {
        P.holding = false;
        working &= 2;
        if (P.action === "charge") P.action = "none";
      }
      if (block) P.blocking = false;
    },
    setStick(x, y) {
      stickX = x;
      stickY = y;
    },
    setSprint(on) {
      sprintHeld = on;
    },
    turn(yaw, pitch) {
      if (mode !== "play" || chestKey) return;
      if (building) buildAim = null;
      const scale = view.first ? view.sensitivity / 100 : 1;
      camYaw -= yaw * scale;
      camPitch = pitchLimit(camPitch + pitch * scale, view.first || !!digging?.snug);
      lookT = 0;
    },
    foeOffset() {
      const ref = lockCandidates()[0];
      if (!ref) return null;
      const q = "mob" in ref ? ref.mob : ref.boss;
      const a = camYaw - Math.atan2(q.x - P.x, q.z - P.z);
      return Math.atan2(Math.sin(a), Math.cos(a));
    },
    setKeys(codes) {
      keys.clear();
      for (const c of codes) keys.add(c);
    },
    look(dx, dy) {
      if (mode !== "play" || chestKey) return;
      if (building && view.first) buildAim = null; // turning the head aims the piece
      const scale = view.first ? view.sensitivity / 100 : 1;
      camYaw -= dx * (view.first ? 0.0045 : 0.0065) * scale;
      camPitch = pitchLimit(camPitch + dy * 0.004 * scale, view.first || !!digging?.snug);
      lookT = 0;
    },
    press,
    companion: (action) => {
      if (action === "feed") companion.feed();
      else if (action === "follow" || action === "stay") companion.command(action);
      else if (action) void companion.action(action);
      saveCompanion();
      push();
      return { state: companion.state, mode: companion.save.mode, trust: companion.save.trust };
    },
    equip(id) {
      items = equip(items, id);
      if (online) rpc<{ items: StackJson[] }>("vm_equip", { p_uid: id }, false).then((r) => setItems(r.items)).catch(netError);
      syncGear();
      audio.ui();
      push();
    },
    use: useItem,
    recall: recallHome,
    craft: doCraft,
    upgradeStation(key) {
      void changePlot({ type: "upgrade", key }, "Station upgraded to tier 2.");
    },
    enchant(uid: string, mod: string) {
      if (!online || stationNear !== "enchanter") return;
      const o = online;
      void heartbeat()
        .then(() => rpc<{ items: StackJson[] }>("vm_enchant", { p_uid: uid, p_mod: mod }))
        .then((r) => {
          if (online !== o) return;
          setItems(r.items);
          audio.craft();
          const s = items.find((x) => x.uid === uid);
          if (s) say(moddedName(item(s.def).name, s.mod) + ".");
        })
        .catch(netError);
    },
    trade: doTrade,
    choose: chooseReply,
    openShop,
    buy,
    sell,
    travel: fastTravel,
    claimBounty,
    learn(id) {
      const was = talents;
      const next = learnTalent(talents, id, level);
      if (next === talents) return;
      talents = next;
      codex.tal = talents;
      saveCodex(codexId, codex);
      applyTalents();
      audio.reward();
      push();
      // PROG-01: the realm spends the point; if it refuses, the rank shown a moment ago is taken back
      const o = online;
      if (!o || !realmTalents) return;
      rpc<{ talents?: unknown }>("vm_talent", { p_id: id }, false)
        .then((r) => {
          if (online !== o) return;
          noteRealmTalents(r?.talents);
          saveCodex(codexId, codex);
          push();
        })
        .catch((e) => {
          if (online !== o) return;
          talents = was;
          codex.tal = talents;
          saveCodex(codexId, codex);
          applyTalents();
          push();
          netError(e);
        });
    },
    focus(id) {
      if (combatT > 0) return say("Not in the middle of a fight.");
      const x = { c: markCodex(), deaths };
      const next = toggleFocus(focus, id, level, x);
      if (next === focus) {
        audio.deny();
        const t = TECHNIQUES.find((q) => q.id === id);
        if (t && openTechniques(level, x).includes(t.id)) say("Every focus slot is full. Take one out first.");
        return;
      }
      focus = [...next];
      codex.fo = focus;
      tech.setFocus(focus);
      saveCodex(codexId, codex);
      audio.reward();
      push();
    },
    map() {
      if (mode === "play") openMap(null);
    },
    follow(id) {
      if (!online || !followed(quests, questContent(), id)) return;
      followQuest = tracked(quests, questContent(), followQuest)?.id === id ? null : id;
      try {
        if (followQuest) localStorage.setItem(followKey(hotbarCharId), followQuest);
        else localStorage.removeItem(followKey(hotbarCharId));
      } catch { /* storage is optional */ }
      audio.ui();
      push();
    },
    journal() {
      if (mode === "play" || mode === "pause") {
        mode = "journal";
        audio.ui();
        push();
      }
    },
    setPerfHud(on) {
      perfHud.set(on);
      passCounter.set(BENCH || on);
      push();
    },
    perfLog: (seconds) => void perfHud.log(seconds),
    setView,
    setMotionBlur(on) {
      motionBlurOn = on;
      localStorage.setItem("veyrmarch.motionblur", on ? "on" : "off");
      applyMotionBlur();
      push();
    },
    setQuality(q) {
      preset = q;
      pace.reset();
      api.setGfx({}); // a preset is picked whole: the player's own changes to the last one go
    },
    setGfx(own) {
      const picked = Object.keys(own).length > 0;
      quality = tierOf(preset);
      gfx = resolveGfx(preset, picked ? { ...gfx, ...own } : {});
      storeQuality(localStorage, preset, ownChanges(preset, gfx));
      shadowCache.invalidate();
      post.enabled = quality !== "low";
      post.setLite(quality !== "high");
      post.setParts(gfx);
      post.setSize(canvas.clientWidth || 1, canvas.clientHeight || 1, renderer.getPixelRatio());
      retierSurfaces();
      void setGroundSurfaces(gfx.surfaces, { renderer, scene, camera });
      dressScans(renderer, quality, gfx.surfaces);
      renderer.shadowMap.enabled = gfx.shadows > 0;
      reshadow();
      canvas.width = 0;
      cull();
      push();
    },
    setVolume(kind, v) {
      audio.setVolume(kind, v);
      localStorage.setItem("veyrmarch.vol." + kind, String(audio.volume[kind]));
      push();
    },
    setMuted(m) {
      audio.setMuted(m);
      localStorage.setItem("veyrmarch.muted", m ? "1" : "0");
      push();
    },
    // AUD: music alone, kept beside the existing sound keys
    setMusicMuted(m) {
      audio.setMusicMuted(m);
      localStorage.setItem("veyrmarch.muted.music", m ? "1" : "0");
      push();
    },
    async startOnline(realm, e, isCurrent) {
      if (disposed || !isCurrent()) return;
      audio.unlock();
      leaveOnline();
      const c = e.character;
      const w = e.world;
      const mem = e.member;
      const excavation = world?.terrain.excavation;
      if (realm.solo && excavation) {
        const edits = await (realm.backend as SoloBackend).loadExcavation(w.id);
        const savedEarth = await (realm.backend as SoloBackend).loadEarth(w.id, c.id);
        if (disposed || !isCurrent()) return;
        earth = savedEarth;
        excavation.field.restore(edits);
        if (excavation.field.snapshot().length) excavation.rebuild();
        field.changed();
      }
      if (realm.solo && digging) {
        const solo = realm.backend as SoloBackend;
        await digging.open({ load: () => solo.loadGround(w.id), change: (change) => solo.changeGround(c.id, w.id, change) }, w.id);
        if (disposed || !isCurrent()) return;
      }
      name = c.name;
      look = c.look as Look;
      items = c.items.map((x) => ({ uid: x.uid, def: x.def, count: x.count, equipped: x.equipped }));
      flags = {
        ...freshFlags(),
        talked: !!c.flags.talked, ember: !!c.flags.ember, voss: !!c.flags.voss, ended: !!c.flags.ended,
        chest: !!mem.flags.chest, hollow: !!mem.flags.hollow, shrine: !!mem.flags.shrine, entered: !!mem.flags.entered,
        slab: !!w.flags.slab, nursery: !!w.flags.nursery, cookie: !!w.flags.cookie, gate: !!w.flags.gate,
      };
      seals = flags.cookie ? ["seal_cookie"] : [];
      const nowS = Date.parse(w.now);
      nodeState.clear();
      for (const [id, st] of Object.entries(w.nodes ?? {})) {
        const rg = (Date.parse(st.regrow_at) - nowS) / 1000;
        if (rg > 0) nodeState.set(id, { left: st.left, regrow: rg });
      }
      deadMobs.clear();
      deadLeft.clear();
      reloadedTimers.clear();
      for (const [k, v] of Object.entries(w.dead_mobs ?? {})) {
        if (v === null) deadLeft.set(k, Infinity);
        else {
          const left = (Date.parse(v) - nowS) / 1000;
          if (left > 0) deadLeft.set(k, left);
        }
      }
      hour = w.hour;
      playTime = c.play_seconds;
      deaths = c.deaths;
      kills = c.kills;
      weightX = flags.slab ? 9 : 0;
      respawnShrine = flags.shrine;
      bossDoneT = -1;
      bossFinished.clear();
      for (const d of Object.values(BOSSES)) {
        if (w.flags?.[d.flag]) bossFinished.add(d.id);
        rewardDue[d.id] = !c.items.some((s) => s.def === d.rewards[0][0]);
      }
      rewardWaiting = false;
      endingDue = false;
      gateOpening = false;
      P.maxHp = c.max_hp;
      P.hp = c.hp > 0 ? Math.min(c.hp, c.max_hp) : c.max_hp;
      P.maxMana = c.mana_max;
      P.mana = P.maxMana;
      for (const k of Object.keys(killCounts)) delete killCounts[k];
      codexId = c.id;
      ropeSeen = false;
      loadHotbar(c.id);
      try {
        const saved = localStorage.getItem("veyrmarch.companion." + codexId);
        if (saved) Object.assign(companion.save, readCompanion(JSON.parse(saved)));
      } catch { /* storage is optional */ }
      codex = loadCodex(codexId);
      // GP-maker: a shared realm that keeps a craft count heals by it; single player and older realms keep the codex
      realmCrafts = !realm.solo && typeof c.crafts === "number" && Number.isFinite(c.crafts) ? Math.max(0, Math.floor(c.crafts)) : null;
      hunger = readHunger(codex.hu);
      hungerSeen = hungerState(hunger);
      hungerSaveT = 0;
      talents = cleanTalents(codex.tal, c.level);
      focus = (codex.fo ?? []) as TechniqueId[];
      techQueue = [];
      techReady = false;
      tech.reset();
      baseMaxHp = c.max_hp;
      applyTalents();
      // PROG-01: a realm that keeps Talents and Mark evidence answers with them. The first time, it is handed what
      // this device recorded before it kept them (once per character; the realm ignores a second hand-over).
      realmMarks = null;
      realmZones.clear();
      realmTalents = false;
      level = c.level ?? 1;
      noteRealmMarks(c.marks);
      if (c.talents !== undefined) {
        if (c.prog_synced) noteRealmTalents(c.talents);
        else {
          realmTalents = true;
          realm.call<CharacterJson>("vm_progress_sync", { p_char: c.id, p_payload: progressPayload(codex, c.deaths) })
            .then((r) => {
              // (online is not set yet while a world is being entered: the character is the guard)
              if (disposed || codexId !== c.id || !r) return;
              noteRealmMarks(r.marks);
              noteRealmTalents(r.talents);
              saveCodex(codexId, codex);
              checkMarks(deaths, true);
              push();
            })
            .catch(() => { if (codexId === c.id) realmTalents = false; });
        }
      }
      P.hp = c.hp > 0 ? Math.min(c.hp, P.maxHp) : P.maxHp;
      P.mana = P.maxMana;
      deedQueue = [];
      markQueue = [];
      // marks already earned by an older save are granted without a parade of banners
      checkMarks(deaths, !("m" in (JSON.parse(localStorage.getItem("veyrmarch.codex." + codexId) ?? "{}") as object)));
      tip = null;
      pausedTip = null;
      pendingTips.clear();
      quests = {};
      questWait.clear();
      banner = null;
      level = c.level ?? 1;
      applyChar(c, false);
      // DISC-01: with the level known, settle which Techniques are open. A save from before Techniques hears of them once, together.
      {
        const before = codex.tk === undefined;
        techReady = true;
        checkTechniques({ c: markCodex(), deaths }, true);
        if (before && codex.tk?.length) techQueue.push("*");
      }
      cacheFlags.clear();
      for (const [f, on] of Object.entries(mem.flags ?? {})) if (on) cacheFlags.add(f);
      discovered.clear();
      discovered.add("hearthfen");
      for (const f of cacheFlags) if (f.startsWith("sh_")) discovered.add(f.slice(3));
      if (cacheFlags.has("shrine")) discovered.add("forest");
      lastShrine = null;
      for (const k of Object.keys(worldFlags)) delete worldFlags[k];
      for (const [f, on] of Object.entries(w.flags ?? {})) if (on) worldFlags[f] = true;
      coldDue = false;
      if (mem.x !== null && mem.z !== null) {
        const zone = savedZone(mem.zone ?? (mem.dungeon ? "castle" : "over"), !realm.solo);
        if (zone && !zones.has(zone)) {
          const ready = await ensureZone(zone);
          if (disposed || !isCurrent()) return;
          if (!ready) throw new Error(`Couldn't load ${ZONES[zone].name}. Try entering the world again.`);
        }
        P.zone = zone ?? "over";
        P.x = zone ? mem.x : SPAWN.x;
        P.z = zone ? mem.z : SPAWN.z;
        P.yaw = zone ? mem.yaw : SPAWN.yaw;
      } else {
        // first time in this world: wake by the bell, a step apart from whoever is already here
        coldDue = !BENCH && realm.solo && c.level <= 1 && !flags.talked && codex.falls === 0 && Object.keys(codex.k).length === 0;
        const others = w.members.filter((m) => m.online && m.character_id !== c.id).length;
        const a = others * 2.1 + 0.6;
        P.x = SPAWN.x + (others ? Math.cos(a) * 2.2 : 0);
        P.z = SPAWN.z + (others ? Math.sin(a) * 2.2 : 0);
        P.yaw = SPAWN.yaw;
        P.zone = "over";
        if (world) {
          const r = world.col.resolve(P.x, P.z, 0.5);
          P.x = r.x;
          P.z = r.z;
        }
      }
      P.y = excavatedFloor(P.x, P.z, Infinity);
      if (P.zone === "over") digging?.ashore(P);
      Object.assign(P, { dead: false, action: "none", kx: 0, kz: 0, vx: 0, vz: 0, stam: P.maxStam });
      const room = new Room(realm.backend, w.id, { id: c.id, name: c.name, look: c.look }, P.zone, e.session
        ? { cid: e.session, read: () => realm.call<PeerSession[]>("vm_peer_sessions", { p_world: w.id, p_char: c.id }) } : undefined);
      online = {
        realm, exchange: new Exchange(realm, w.id, c.id), room, worldId: w.id, code: w.code, worldName: w.name, charId: c.id, day: w.day, remotes: new Map(), tickT: 0, beatT: 5, playAcc: 0,
        boss: Object.fromEntries(Object.entries(w.boss ?? {}).filter(([, v]) => !!v)) as Record<string, BossJson>, arenaEmptyT: 0, wxSent: weightX, runner: false, lastBeat: 0, sa: room.stageA ? new StageA(room, rpc, P.zone) : null, eng: mpB() && !realm.solo ? new EngageQueue() : null, claims: mpB() && !realm.solo && room.stageA ? new ClaimQueue() : null, reported: new Set<string>(),
        names: new Set(w.members.filter((m) => m.online && m.character_id !== c.id).map((m) => m.character_id)),
        act1Missions: realm.solo,
        content: realm.solo ? 2 : 1,
        mining: null,
      };
      const session = online;
      // MP-13 (veyrmarch.ff.mpB): ask for the strict boss reward rule (present for half the fight and contributing); the old rule otherwise
      if (mpB() && !realm.solo) void rpc("vm_boss_rules", {}).catch(() => {});
      // MP-10: a realm that carries Chapter II says so; until then (or on older SQL) its roads stay shut online
      if (!realm.solo) void realm.backend.rpc<number>("vm_content", {}).then((content) => {
        if (online === session && typeof content === "number" && content > session.content) {
          session.content = content;
          push();
        }
      }).catch(() => {});
      // The hosted migration adds this capability probe. A local realm can
      // only answer functions in REALM_API. Keep its existing false default
      // when the probe is absent, without sending an unsupported request.
      const canProbeMissions = realm.backend.kind === "supabase" ||
        (realm.backend.kind === "local" && REALM_API.includes("vm_act1_missions"));
      if (canProbeMissions) void realm.backend.rpc<boolean>("vm_act1_missions", {}).then((available) => {
        if (online === session && available === true) {
          session.act1Missions = true;
          push();
        }
      }).catch(() => {});
      if (realm.backend.kind === "supabase") {
        const session = online;
        session.hostedQuestIds = new Set();
        void hostedQuestCatalogue(realm.backend.kind, rpc).then((ids) => {
          if (online !== session) return;
          session.hostedQuestIds = ids;
          push();
        });
      }
      room.aloneHint = !w.members.some((m) => m.online && m.character_id !== c.id);
      if (realm.solo) (realm.backend as SoloBackend).loadHomestead(c.id).then((plot) => {
        if (online?.room !== room) return;
        homestead = plot;
        homeReady = true;
        homeView?.refresh(plot, true);
        digging?.built();
        field.changed();
        push();
      }).catch(netError);
      room.onBundle = onBundle;
      room.onPeers = syncPeers;
      room.onStatus = () => push();
      room.onRole = () => applyRole();
      buildPlayer();
      loadMining();
      const enter = () =>
        fadeThen(() => {
          beginPlay();
          if (coldDue) startCold();
          surveyHere();
          placeAt = performance.now();
          placeBoss = false;
          setTimeout(() => say(`${w.name} · Day ${w.day}. Code ${w.code}.`), 1200);
        });
      enter();
    },
  };

  // test hooks for the browser harness (not used by the game)
  window.__veyr = {
    /** test hooks: fix the gameplay random stream, and read back every player strike since load */
    seed: (n: number | null) => seedRng(n),
    /** WEATHER-01: "live" = the world's own changing sky, "zone" = each zone's fixed air (scripted runs), or hold one sky */
    setWeather: (kind: WeatherLabel | "zone" | "live") => { requestedWeather = kind; },
    /** the sky as drawn now: each part 0..1, its one-word label, and how many drops are on screen */
    weather: () => ({ mode: requestedWeather, label: wxLabel, hour, sky: env.sky, ...wx, drawn: weather.drawn(), wind: shared.wind.value, windK: wx.wind, bolt: boltGlow }),
    combatLog: () => combatLog.slice(),
    /** ARCHERY-02: arrows now in the air or stuck where they struck */
    arrows: () => arrows.filter((a) => a.mesh.visible).map((a) => ({ x: a.mesh.position.x, z: a.mesh.position.z, flying: a.left > 0 })),
    river: () => world && { offer: { water: world.riverLife.canSkim(P.x, P.z, camYaw), fight: combatT > 0, speed: P.speed, face: world.stream.faceAt(P.x, P.z) }, ...world.riverLife.shown(), rings: world.stream.live(), heard: { ...audio.riverHeard } },
    fixed: () => ({ fixed: FIXED, hold: HOLD, simMs }),
    /** with ?fixed=1&hold=1: run exactly n simulation frames, then stand still again */
    step: (n: number) => new Promise<void>((res) => (HOLD ? ((stepLeft = Math.max(1, Math.floor(n))), (stepDone = res)) : res())),
    sceneTextures: () => ({ ktx2: ktx2Stats(), ...sceneTextureStats(renderer, scene) }), // GX-B02
    stowInfo: () => {
      const socket = stowSocket();
      if (!socket) return null;
      socket.updateWorldMatrix(true, false);
      return { position: socket.getWorldPosition(new THREE.Vector3()).toArray(), scale: socket.getWorldScale(new THREE.Vector3()).toArray(), children: socket.children.map((o) => o.name) };
    },
    state: () => ({ x: P.x, z: P.z, y: P.y, hp: P.hp, action: P.action, block: P.blocking, hold: P.holding, holdT: P.holdT, time: env.time, frameN, mode, region, dungeon: P.zone === "castle", zone: P.zone, flags: { ...flags }, items: items.map((s) => s.def + ":" + s.count), seals: [...seals], cookie: cookie ? { hp: cookie.hp, st: cookie.st, phase: cookie.phaseN } : null, fps, notice: { name: placeName, boss: placeBoss, age: placeAt ? performance.now() - placeAt : null, shownAgo: Object.fromEntries([...placeShown].map(([r, t]) => [r, Math.round(performance.now() - t)])) } }),
    teleport: (x: number, z: number, where?: boolean | ZoneId) => {
      const zn: ZoneId = where === undefined ? zoneAt(x) : typeof where === "boolean" ? (where ? "castle" : "over") : where;
      if (zn !== P.zone) setZone(zn);
      P.x = x;
      P.z = z;
      P.y = excavatedFloor(x, z, Infinity);
      snapCam();
      nearestInteract();
    },
    /** Stands another player's avatar beside this one, to look at without a second client. */
    ghost: (lk: Look, ar: string, w: string, a: HumanAction = "none") => {
      const r = new RemotePlayer("ghost", "ghost", "Ghost", lookToHuman(lk), lk.body, (z) => zones.get(z)?.root ?? null, overlay);
      const x = P.x + Math.sin(P.yaw) * 2;
      const z = P.z + Math.cos(P.yaw) * 2;
      let last = performance.now();
      const tick = () => {
        if (!playerRig) return r.remove();
        const now = performance.now();
        r.apply({ x, z, y: groundAt(x, z), yw: P.yaw + Math.PI, a, at: 0.5, du: 1e6, ac: 1, mv: 0, sp: 0, b: 0, d: 0, zn: P.zone, hp: 100, mh: 100, w, sh: 1, ar }, now);
        r.update((now - last) / 1000, now + 500, env.time, P.zone);
        last = now;
        requestAnimationFrame(tick);
      };
      tick();
    },
    give: async (id: string, n: number) => {
      items = addItem(items, id, n, uid);
      push();
      // The realm is the source of truth for items: a local-only hand-out is
      // wiped by the next realm round-trip (vm_equip on select, heartbeat),
      // which is what made the live Digit/wheel check see an empty hotbar
      // after Digit2. In solo, mirror the hand-out into this device's own
      // realm through its own vm_put_item (uid sequencing, stack merging,
      // soulbound and room limits all handled there), so handed items survive
      // round-trips exactly like earned items. Elsewhere the hook stays
      // local-only, as before.
      const o = online;
      if (o?.realm.solo) {
        await (o.realm.backend as SoloBackend).exec("select vm_put_item($1, $2, $3)", [o.charId, id, n]);
      }
    },
    /** Solo only: the character's bag as this device's realm database holds it (null elsewhere), to tell a reward
     *  that was never written from one that was written and not yet shown. */
    realmBag: async () => {
      const o = online;
      if (!o?.realm.solo) return null;
      const rows = (await (o.realm.backend as SoloBackend).exec("select def, count from vm_items where character_id = $1", [o.charId])) as { def: string; count: number }[];
      return rows.map((r) => r.def + ":" + r.count);
    },
    wield: (def: string) => {
      items = addItem(items, def, 1, uid);
      const it = items.find((i) => i.def === def);
      if (it) items = equip(items, it.uid);
      syncGear();
      push();
    },
    /** test hook: use a door or road as the player standing in it would; says whether it is open */
    travel: (id: string) => {
      const p = PORTALS.find((x) => x.id === id);
      if (!p) return null;
      const open = portalOpen(p);
      travel(p);
      return { open, shut: open ? null : shutText(p) };
    },
    /** build a zone now (as walking toward it would) */
    loadZone: (z: ZoneId) => ensureZone(z),
    /** test hook (S6): zone builds still pending, each with the step it waits on, and the zone a travel waits for */
    zoneLoads: () => ({ pending: Object.fromEntries(zoneLoadStage), travelWaits: loadingZone, built: [...zones.keys()] }),
    /** test hook: lands a blow on the nearest living foe of a kind in this zone */
    hitMob: (kind: string, dmg = 1) => {
      const m = mobs.filter((x) => x.alive && x.zone === P.zone && x.kind === kind).sort((p, q) => Math.hypot(p.x - P.x, p.z - P.z) - Math.hypot(q.x - P.x, q.z - P.z))[0];
      // Stage A: a runner takes a blow only from a player it has seen swing, so the hook swings (without a second blow)
      if (m && m.puppet && online?.sa && P.action === "none") {
        startAction("light1", 0.4, 0.4);
        P.hitDone = true;
      }
      return m ? { dealt: onMobHit(m, dmg, false), alive: m.alive, kind: m.kind } : null;
    },
    ground: (x: number, z: number) => ({ y: groundAt(x, z), blocked: blockedAt(x, z) }),
    /** test hook: what stands at a world point: ground height, whether a body of radius r is pushed out by any collider, and water depth */
    site: (x: number, z: number, r = 0.45) => {
      const s = world!.col.resolve(x, z, r);
      const z0 = zoneAt(x);
      return { y: groundAt(x, z), hit: Math.hypot(s.x - x, s.z - z) > 1e-3, wet: z0 === "over" ? world!.terrain.waterAt(x, z) : (zones.get(z0)?.waterAt?.(x, z) ?? 0) };
    },
    /** test hook: where The Second Bell stands (world/second-bell.ts) */
    secondBell: () => secondBell?.state() ?? null,
    yard: () => world?.yard.tumble.bodies.map((b) => [...b.p, ...b.q].map((v) => Math.round(v * 1000) / 1000)) ?? null,
    veins: () => VEINS.map((v) => ({ id: v.id, zone: v.zone, tier: v.tier, broken: broken(codex.mg, v.id), at: findMeshes.get(v.id) ? { x: findMeshes.get(v.id)!.x, z: findMeshes.get(v.id)!.z } : null })),
    graves: () => GRAVES.map((g) => ({ id: g.id, name: g.name, laid: laid(codex.nd, g.id), carried: carried === g.id, shown: !!findMeshes.get(g.id)?.root.visible, at: findMeshes.get(g.id) ? { x: findMeshes.get(g.id)!.x, z: findMeshes.get(g.id)!.z } : null })),
    finds: () => FINDS.map((f) => ({ id: f.id, zone: f.zone, kind: f.kind, got: found(f.id), at: findMeshes.get(f.id) ? { x: findMeshes.get(f.id)!.x, z: findMeshes.get(f.id)!.z } : null })),
    setLevel: (n: number) => applyProgress({ xp: LEVEL_XP[n - 1] ?? 0, level: n }),
    perspective: () => ({ ...view, atEye, pitch: camPitch, eye: camera.position.toArray(), fovNow: camera.fov,
      visible: playerRig?.group.visible, prompt, weapon: mainWeapon().id }),
    lock: () => ({ at: lockPos(), camYaw, yaw: P.yaw }),
    press: (p: Press) => press(p),
    lockList: () => lockCandidates().length,
    /** the heaviest visible meshes, for finding what a view spends its triangles on */
    heavy: (n = 12) => {
      const out: { name: string; tris: number; inst: number; shadow: boolean; cat: string | null; owner: string | null }[] = [];
      scene.traverseVisible((o) => {
        const m = o as THREE.InstancedMesh;
        if (!m.isMesh || !m.geometry) return;
        const g = m.geometry;
        const per = Math.min((g.index ? g.index.count : g.attributes.position?.count ?? 0) - g.drawRange.start, g.drawRange.count) / 3;
        const inst = m.isInstancedMesh ? m.count : 1;
        let name = o.name;
        for (let q = o.parent; !name && q; q = q.parent) name = q.name && q.name + ">";
        out.push({ name: name || g.type, tris: Math.round(per * inst), inst, shadow: m.castShadow, ...tagOf(o) });
      });
      return out.sort((x, y) => y.tris - x.tris).slice(0, n);
    },
    /** single player only: tell the device's own world where a debug teleport put us, so position-checked actions (boss blows) work */
    /** test hook: show an ending screen */
    ending: (which: "finlay" | "graveking") => {
      ending = which;
      mode = "end";
      push();
    },
    soloPlace: async () => {
      const be = online?.realm.backend as { exec?: (sql: string, params?: unknown[]) => Promise<unknown[]> } | undefined;
      if (!online?.realm.solo || !be?.exec) return false;
      await be.exec("update vm_members set x = $2, z = $3, zone = $4, pos_at = now(), last_seen = now() where character_id = $1::uuid and left_at is null", [online.charId, P.x, P.z, P.zone]);
      return true;
    },
    /** single player only: write experience into the device's own world, so it survives a reload */
    soloXp: async (n: number) => {
      const be = online?.realm.backend as { exec?: (sql: string, params?: unknown[]) => Promise<unknown[]> } | undefined;
      if (!online?.realm.solo || !be?.exec) return false;
      await be.exec("update vm_characters set xp = $2 where id = $1::uuid", [online.charId, LEVEL_XP[n - 1] ?? 0]);
      applyProgress({ xp: LEVEL_XP[n - 1] ?? 0, level: n });
      return true;
    },
    talents: () => ({ ...talents, free: talentFree(level, talents), maxHp: P.maxHp, maxStam: P.maxStam }),
    /** DISC-01: what is open, what is in focus, and what the focused Techniques would do right now */
    techniques: () => ({ open: openTechniques(level, { c: markCodex(), deaths }), focus: [...focus], slots: focusSlots(level), rush: tech.rush(playTime), kindled: tech.kindled(playTime), speedMul: tech.speedMul(playTime), standWait: tech.standWait(playTime), shock: tech.shockRadius(), glint: tech.glintRange(), queued: techQueue.length, ready: techReady, banner: banner?.title ?? "" }),
    /** test hook: counts toward a codex tally a Mark reads (parries, dodges, falls, em, ga, crafts), then re-reads Marks and Techniques */
    tally: (k: "parries" | "dodges" | "falls" | "em" | "ga" | "crafts", n: number) => {
      codex[k] = (codex[k] ?? 0) + n;
      // PROG-01: where a realm keeps the evidence, its count is the one a Mark is judged on
      if (realmMarks && (k === "parries" || k === "dodges" || k === "falls")) realmMarks = { ...realmMarks, [k]: realmMarks[k] + n };
      if (realmMarks && k === "em" && realmMarks.burns !== undefined) realmMarks = { ...realmMarks, burns: realmMarks.burns + n };
      if (realmMarks && k === "ga" && realmMarks.gathers !== undefined) realmMarks = { ...realmMarks, gathers: realmMarks.gathers + n };
      checkDeeds();
      return codex[k];
    },
    bounties: () => bountyBook(),
    noteKill: (k: string) => noteKill(k),
    /** a world flag as this client sees it; `set` asks the server like a lever would */
    setWorldFlag: (f: string) => worldFlag(f).then(() => !!worldFlags[f]).catch((e: Error) => "refused: " + (e?.message ?? e)),
    /** test hook: treats a boss as already beaten here and calls it back */
    rematch: (id: string) => {
      const b = bosses.get(id);
      if (!b) return false;
      worldFlags[b.def.flag] = true;
      bossFinished.add(id);
      b.setDead();
      startRematch(b);
      return true;
    },
    strike: (id: string, dmg: number) => {
      const b = bosses.get(id);
      return b ? bossHit(b, dmg, true, false) : 0;
    },
    bossState: (id: string) => {
      const b = bosses.get(id);
      return b ? { x: b.x, y: b.y, z: b.z, yaw: b.yaw, hp: b.hp, max: b.max, st: b.st, phase: b.phaseN, puppet: b.puppet, adds: b.adds.filter((m) => m.alive).length } : null;
    },
    hazards: () => hazards.map((h) => ({ x: h.h.x, z: h.h.z, r: h.h.r, left: h.left })),
    theme: () => audio.theme,
    music: () => audio.soundtrackState, // AUD
    sfx: () => audio.samplesState, // AUD recorded effects
    zoneMobs: (z: ZoneId) => mobs.filter((m) => m.zone === z).map((m) => ({ key: mobKey.get(m) ?? m.key, k: m.kind, x: m.x, z: m.z, hp: m.hp, alive: m.alive, st: m.state })),
    // WILDLIFE-01: wild animals in a land, their calm-side state and whether a carcass waits to be dressed
    wild: (z: ZoneId = P.zone) => mobs.filter((m) => m.wild && m.zone === z).map((m) => ({
      key: mobKey.get(m) ?? m.key, k: m.kind, x: m.x, z: m.z, hp: m.hp, alive: m.alive, st: m.state, ws: m.wild!.state, why: m.wild!.why,
      carcass: m.carcass, claim: carcasses.state(mobKey.get(m) ?? m.key), shown: m.rig.group.visible,
    })),
    // LIVING-01: makes a wolf hungry now, so a check need not wait minutes for it to hunt
    hungry: (key: string) => {
      const m = mobs.find((x) => (mobKey.get(x) ?? x.key) === key);
      if (m?.wild) m.wild.hunger = 0;
      return !!m?.wild;
    },
    face: (yaw: number, pitch?: number, body?: number) => {
      P.yaw = body ?? yaw;
      camYaw = yaw;
      if (pitch !== undefined) camPitch = pitch;
    },
    camDistance: (d: number | null) => { camHold = d === null ? null : Math.max(1.2, Math.min(12, d)); if (camHold !== null) camDist = camHold; else camSnap = true; }, // GX-A01 close camera (dev hook)
    aim: (x: number, z: number) => {
      P.yaw = Math.atan2(x - P.x, z - P.z);
      camYaw = P.yaw;
      nearestInteract();
    },
    setHour: (h: number) => (hour = h),
    mobs: () => mobs.filter((m) => m.alive && m.zone === P.zone).map((m) => ({ k: m.kind, x: m.x, z: m.z, hp: m.hp, body: !!m.actor })), // body: it wears its real model, not the stand-in
    /** NPC-03: talk to an NPC of this zone by id, wherever they stand; then talkView() and choose(i) */
    talkNpc: (id: string) => {
      const n = npcs.find((q) => q.def.id === id && q.zone === P.zone);
      if (!n) return false;
      talkTo(n);
      return true;
    },
    talkView: () => (talk ? { mode, name: talk.name, text: talk.text, more: talk.more, choices: talk.choices ?? [] } : null),
    talkNext: () => advanceTalk(),
    choose: (i: number) => chooseReply(i),
    /** NIGHT-01: the night director's foes standing now, with their state and distance from the player */
    night: () => [...nightMobs].map(([key, m]) => ({ key, kind: m.kind, state: m.state, alive: m.alive, puppet: m.puppet, d: Math.round(Math.hypot(m.x - P.x, m.z - P.z)) })),
    toys: () => (cookie ? cookie.toys.filter((m) => m.alive).map((m) => ({ k: m.kind, x: m.x, z: m.z, hp: m.hp, st: m.state })) : []),
    heal: () => {
      P.hp = P.maxHp;
      P.stam = P.maxStam;
      P.mana = P.maxMana;
    },
    god: (on: boolean) => {
      (P as { god?: boolean }).god = on;
    },
    /** the steed: whether it is ridden or coming; `throw` lands a light blow to test being thrown */
    steed: (act?: "throw") => {
      if (act === "throw") hurtPlayer(1, P.x + 1, P.z);
      return { riding, calling: steedCallT > 0, speed: P.speed, seat: steed?.seat ?? 0, ready: !!steed?.ready };
    },
    prompt: () => prompt,
    /** read-only, for the campaign bot's report */
    progress: () => ({ level, xp, deaths, marks: marksView({ c: markCodex(), deaths }).map((m) => ({ id: m.id, rank: m.rank, have: m.have })) }),
    objective: () => {
      const s = snapshot();
      const at = objective().at;
      return { text: s.objective, sub: s.objectiveSub, bearing: s.bearing, dist: s.dist, quests: { ...quests }, level, at: at ? { x: at.x, z: at.z } : null };
    },
    breakdown: () => {
      const out: Record<string, number> = {};
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh && !(o as THREE.Points).isPoints) return;
        if (m.frustumCulled && m.geometry) {
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          const bs = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).boundingSphere : m.geometry.boundingSphere;
          if (bs) {
            const sph = bs.clone().applyMatrix4(m.matrixWorld);
            if (!frustum.intersectsSphere(sph)) return;
          }
        }
        let k = (m as THREE.InstancedMesh).isInstancedMesh ? "instanced" : (m as THREE.SkinnedMesh).isSkinnedMesh ? "skinned" : (o as THREE.Points).isPoints ? "points" : "mesh";
        let par = o.parent;
        while (par && !par.name) par = par.parent;
        k += ":" + (par?.name || "?") + (m.name ? "/" + m.name : "");
        out[k] = (out[k] ?? 0) + 1;
      });
      return out;
    },
    /** calibration only: scale the Medium/High sky environment light (1 = as shipped) */
    setEnvGain: (g: number) => { envGain = g; },
    lights: () => ({ intro: introCam, sun: sun.intensity, hemi: hemi.intensity, exp: renderer.toneMappingExposure, fog: (scene.fog as THREE.FogExp2).density, fogC: (scene.fog as THREE.FogExp2).color.getHexString(), lantern: lantern.intensity, env: scene.environment?.name ?? null, envI: scene.environmentIntensity, skyMean: skyEnv?.current?.meanLum ?? null, envHour: skyEnv?.current?.hour ?? null, hdrMean: (hdrEnv?.userData.meanLum as number | undefined) ?? null }),
    perf: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, progs: renderer.info.programs?.length ?? 0, fps }),
    cookiePos: () => (cookie ? { x: cookie.x, z: cookie.z, yaw: cookie.yaw, st: cookie.st } : null),
    npc: (id: string) => {
      const n = npcs.find((x) => x.def.id === id);
      return n ? { x: n.x, z: n.z } : null;
    },
    /** background villagers of this zone: who, where, doing what */
    villagers: () => crowds.get(P.zone)?.roll() ?? [],
    /** let the villagers live `seconds` of the day at once, clock and all, against the real walls */
    villagePass: (seconds: number) => {
      for (let t = 0; t < seconds; t += 0.05) {
        hour = (hour + 0.05 / 90) % 24;
        crowds.get("over")?.update(0.05, hour >= 21 || hour < 5.6, P.zone === "over", groundAt, (x, z) => world!.col.resolve(x, z, 0.38), P, camera.position, hour, world!.lamps);
      }
    },
    /** where a lantern is burning in the overworld */
    lampsLit: () => world?.lamps.map((l) => [l.x, l.z]) ?? [],
    /** true where a person cannot stand in Hearthfen (a wall, a post, a fence) */
    solid: (x: number, z: number) => world?.col.hit(x, z, 0.3) ?? false,
    nodes: (kind: string) => (world ? world.nodes.filter((n) => !n.seam && n.kind === kind).map((n) => ({ id: n.id, x: n.x, z: n.z, left: nodeLeft(n) })) : []),
    anchors: () => (world ? { ...Object.fromEntries(Object.entries(world.anchors).map(([k, v]) => [k, { x: v.x, z: v.z }])), dun: dun ? Object.fromEntries(Object.entries(dun.anchors).map(([k, v]) => [k, { x: v.x, z: v.z }])) : null } : null),
    swing: (heavy: boolean) => {
      P.action = "none";
      attack(heavy);
    },
    ember: () => castEmber(),
    online: () =>
      online
        ? {
            cid: online.room.cid, runner: online.room.isRunner, code: online.code, status: online.room.status,
            peers: [...online.remotes.values()].map((r) => ({ name: r.name, x: r.state.x, z: r.state.z, live: r.live(performance.now()), dead: r.state.dead, dn: r.state.zone === "castle", zone: r.state.zone, visible: r.rig.group.visible })),
            mobs: mobs.filter((m) => m.alive).map((m) => ({ key: m.key, k: m.kind, x: m.x, z: m.z, hp: m.hp, puppet: m.puppet, st: m.state, lit: m.look?.gain ?? 0 })),
            boss: cookie ? { hp: cookie.hp, st: cookie.st, puppet: cookie.puppet, toys: cookie.toys.length } : null,
            kills,
          }
        : null,
    refresh: () => {
      // test hook: take the saved character as it now stands (bag, level, quest book)
      if (online)
        void online.realm.character(online.charId).then((c) => {
          setItems(c.items);
          applyChar(c, false);
        });
    },
    perfLog: (seconds = 60, download = true) => perfHud.log(seconds, download),
    perfSample: () => ({ ...perfHud.sample(), downgrades: perfHud.downgrades() }),
    beat: () => heartbeat(),
    /** test hook: the local player takes a blow, stamped as coming from `src` */
    takeBlow: (dmg: number, src?: string) => {
      const before = P.hp;
      hurtPlayer(dmg, P.x, P.z + 1, { unblockable: true, src });
      return { lost: before - P.hp, dead: P.dead };
    },
    rack: () => trophies(codex.k),
    interact: () => {
      if (mode === "play") nearestInteract();
      press("interact");
    },
    // ---- MP-T0 multiplayer test hooks (web/scripts/mp/driver.mjs); read-only apart from forge()
    /** room status, runner, peers. `lease`, `q`, `stale` and `snapAge` are null: today's protocol has no lease, sequence numbers or stale-drop counter. Message counters are taken by the driver from the socket. */
    net: () => {
      const o = online;
      if (!o) return null;
      const now = Date.now();
      return {
        cid: o.room.cid, status: o.room.status, zone: o.room.zone, runner: o.room.runner, isRunner: o.room.isRunner, runnerSince: o.room.runnerSince, rate: o.room.rate, lease: o.sa?.lease.view(now) ?? null, stale: o.sa ? o.room.seq.stale : null, dup: o.sa ? o.room.seq.dup : null, refused: o.sa ? { ...o.sa.refused } : null, snapAge: null,
        peers: [...o.room.peers.values()].map((p) => ({ cid: p.cid, ch: p.ch, name: p.name, look: p.look, zone: p.z, seenAgo: now - p.seen, q: o.sa ? o.room.seq.q(p.cid) : null })),
        sessionDrops: o.room.sessionDrops,
        world: o.worldId, char: o.charId, code: o.code, dead: P.dead, hp: P.hp, maxHp: P.maxHp, iframe: P.iframe, flags: { ...worldFlags }, content: o.content,
      };
    },
    /** the server's boss JSON as last heard (enter, heartbeat), beside this client's own boss. `n_locked` and `revive` are null: the server keeps neither today. */
    encounter: (id: string) => {
      const b = bosses.get(id);
      return online ? { server: online.boss[id] ?? null, damage: bossLog.slice(-60), n_locked: online.boss[id]?.n_locked ?? null, revive: null, local: b ? { hp: b.hp, max: b.max, st: b.st, puppet: b.puppet, fighting: b.fighting } : null } : null;
    },
    /** render-light mode for several software-rendered clients on one machine: draws one frame in `every`; simulation and networking still run every frame */
    renderMin: (every = 12) => {
      const r = renderer as unknown as { render: (...a: unknown[]) => void; __min?: number };
      if (r.__min === undefined) {
        const draw = r.render.bind(renderer);
        r.render = (...a: unknown[]) => void (frameN % (r.__min || 1) === 0 && draw(...a));
      }
      r.__min = Math.max(1, every);
    },
    // test builds only (`vite` dev, or a build with VITE_MP_TEST=1): the production bundle must not carry it (web/scripts/mp/forge.test.mjs)
    ...(import.meta.env.DEV || import.meta.env.VITE_MP_TEST === "1"
      ? {
          /** SURVIVAL-01: read this character's hunger, or set it (for the hunger harness) */
          hungerTest: (v?: number) => {
            if (typeof v === "number") setHunger(v, true);
            return { hunger, state: hungerState(hunger), hp: P.hp, maxHp: P.maxHp };
          },
          homesteadTestFund: async (materials: [string, number][]) => {
            const o = online;
            if (!o?.realm.solo || P.zone !== "over") throw new Error("Solo homestead required");
            const backend = o.realm.backend as SoloBackend;
            for (const [id, n] of materials) await backend.exec("select vm_add_item($1, $2, $3)", [o.charId, id, n]);
            setItems((await o.realm.character(o.charId)).items);
          },
          signs: (x: number, z: number) => digging?.strewn(x, z, 8) ?? [],
          /** Opens blocks unpaid and unsaved, and stands the player below: to look at what lies deep without an hour's digging. `fair`: only what a player may dig. */
          delve: (cells: [number, number, number][], stand?: [number, number, number], fair = false) => {
            for (const c of cells) if (!(fair && digging?.["refusal"](c)) && digging?.field.dig(c)) digging.redraw(c);
            if (stand) { [P.x, P.y, P.z] = stand; snapCam(); }
          },
          /** the last blows that connected, as `HitEvent`s (CB-00) */
          hits: () => hitEvents.map((e) => ({ ...e, at: { ...e.at } })),
          mining: () => ({
            available: online?.mining === true,
            nodes: (zones.get(P.zone)?.nodes ?? []).filter((n): n is SeamNode => !!n.seam)
              .map((n) => ({ id: n.id, ore: n.kind, x: n.x, z: n.z, left: nodeLeft(n), hits: n.max })),
          }),
          /** injects a raw event, or with `{ raw: bundle }` a raw bundle, as this client: for the security scenarios */
          forge: (ev: Ev | { raw: Record<string, unknown> }) => {
            if (!online) return "mp-forge: offline";
            const raw = (ev as { raw?: Record<string, unknown> }).raw;
            if (raw) (online.room as unknown as { send: (b: unknown) => void }).send({ c: online.room.cid, z: online.room.zone, ...raw });
            else online.room.event(ev as Ev, true);
            return "mp-forge: sent";
          },
        }
      : {}),
  };
  // ---- benchmark hooks: only with ?bench=1; none of them touches the realm (Docs/perf/README.md §3 and §4)
  if (BENCH) {
    // device path (Docs/perf/README.md §6): /?bench=1&view=<id>&tier=<t>&seconds=60 stands at the view once play starts,
    // warms up for 10 s, captures `seconds` with perfLog and downloads the JSON. The view list loads only here.
    const viewId = Number(QS.get("view"));
    if (viewId) {
      void import("../../scripts/bench/views.json?raw").then((raw) => {
        const spec = JSON.parse(raw.default) as { pitch: number; views: { id: number; zone: ZoneId; x: number; z: number; yaw: number; hour: number; spawnTest?: [MobKind, number]; fakePeers?: number }[] };
        const v = spec.views.find((w) => w.id === viewId);
        if (!v) return;
        const wait = setInterval(() => {
          if (disposed) return clearInterval(wait);
          if (mode !== "play") return;
          clearInterval(wait);
          const g = window.__veyr as unknown as Record<string, (...a: unknown[]) => unknown>;
          void ensureZone(v.zone).then(() => {
            g.setHour(v.hour);
            g.teleport(ZONES[v.zone].ox + v.x, v.z, v.zone);
            g.face(v.yaw, spec.pitch);
            if (v.spawnTest) g.spawnTest(...v.spawnTest);
            if (v.fakePeers) g.fakePeers(v.fakePeers);
            setTimeout(() => void perfHud.log(Number(QS.get("seconds")) || 60, true), 10000);
          });
        }, 500);
      });
    }
    const hash = (k: string) => {
      let h = 0x811c9dc5;
      for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 0x01000193);
      return (h >>> 0).toString(16).padStart(8, "0");
    };
    const testMobs: Mob[] = [];
    Object.assign(window.__veyr!, {
      /** look development: the live scene, for scripts that weigh one light against another */
      gl: () => ({ renderer, scene, camera, sun, hemi, api }),
      geometriesDrawn: () => passCounter.geometriesDrawn(),
      arrive: () => void (benchGate = BENCH && FREEZE ? 40 : 0),
      /** capture hooks: the names of drawn instanced meshes, and a way to hide those matching a pattern */
      instancedNames: () => { const n = new Map<string, number>(); scene.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.visible) n.set((o.name || m.geometry.name || o.parent?.name || "?") + "#" + m.count, (n.get(o.name) ?? 0) + 1); }); return [...n.keys()]; },
      hideInstanced: (minCount: number) => { let k = 0; scene.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.count >= minCount && o.name !== "crowd") { m.layers.set(5); k++; } }); return k; },
      bench: () => ({ bench: BENCH, freeze: FREEZE, tier: quality, preset, gfx, frame: frameN, mode, simNow: simNow(), testMobs: testMobs.length, peers: fakePeers.length, loading: modelsLoading() + groundLoading() + (benchGate > 0 ? 1 : 0) }),
      unloadWhy: () => {
        const now = simNow();
        return Object.fromEntries([...zones.keys()].map((z) => [z, unloadBlocker(z, now)]));
      },
      /** geometries and textures in the scene by the owner of the mesh that uses them (README §5: shared, a zone, or untagged) */
      resources: () => {
        const geos = new Map<unknown, string>();
        const texs = new Map<unknown, string>();
        const skeletons = new Set<THREE.Skeleton>();
        const actorSkeletons = new Map<THREE.Object3D, Set<THREE.Skeleton>>();
        scene.traverse((o) => {
          const sm = o as THREE.SkinnedMesh;
          if (sm.isSkinnedMesh) {
            skeletons.add(sm.skeleton);
            let actor = sm.parent;
            while (actor && actor.userData.cat !== "actor") actor = actor.parent;
            if (actor) {
              const used = actorSkeletons.get(actor) ?? new Set<THREE.Skeleton>();
              used.add(sm.skeleton);
              actorSkeletons.set(actor, used);
            }
          }
          const m = o as THREE.Mesh;
          if (!m.geometry) return;
          const w = tagOf(o).owner ?? "untagged";
          // a resource used by two owners is shared between them
          const put = (map: Map<unknown, string>, k: unknown) => map.set(k, map.has(k) && map.get(k) !== w ? "shared" : w);
          put(geos, m.geometry);
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
            for (const v of Object.values(mat ?? {})) if ((v as THREE.Texture)?.isTexture) put(texs, v);
          }
        });
        const count = (map: Map<unknown, string>) => {
          const by: Record<string, number> = {};
          for (const w of map.values()) by[w] = (by[w] ?? 0) + 1;
          return by;
        };
        const maxPerActor = [...actorSkeletons.values()].reduce((max, used) => Math.max(max, used.size), 0);
        return {
          zone: P.zone, loaded: [...zones.keys()], geometries: count(geos), textures: count(texs),
          skeletons: { total: skeletons.size, maxPerActor },
        };
      },
      /** the last finished frame, as the benchmark files it */
      benchFrame: () => {
        const heap = (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
        return {
          frame: frameN, tier: quality, passes: passCounter.passes(), programs: renderer.info.programs?.length ?? 0,
          programKeys: (renderer.info.programs ?? []).map((p) => hash(p.cacheKey)).sort(),
          textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, jsHeapUsed: heap ?? null,
        };
      },
      excavation: () => {
        const excavation = world?.terrain.excavation;
        return {
          edits: excavation?.field.snapshot() ?? [],
          ...excavation?.stats(),
          passes: passCounter.passes(),
        };
      },
      dug: () => ({
        blocks: digging?.field.cells().map(([k, v]) => [...digging!.field.cellOf(k), v]) ?? [], target: digging?.target ?? null, snug: !!digging?.snug,
        under: !!digging?.under(P), hud: digging?.hud(P, true) ?? null, ...digging?.view.stats(), passes: passCounter.passes(),
      }),
      /** What fills a block, for tests: "" is open. */
      groundIs: (i: number, j: number, l: number) => (digging?.field.solid(i, j, l) ? digging.field.matter(i, j, l) : ""),
      homesteadPieces: () => homestead.pieces.map((p) => ({ ...p })),
      homesteadScreen: (x: number, z: number) => {
        const v = new THREE.Vector3(x, groundAt(x, z), z).project(camera);
        const box = canvas.getBoundingClientRect();
        return { x: box.left + (v.x + 1) * box.width / 2, y: box.top + (1 - v.y) * box.height / 2 };
      },
      homesteadReload: async (pieces?: Piece[]) => {
        const o = online;
        if (!o?.realm.solo) return;
        const backend = o.realm.backend as SoloBackend;
        if (import.meta.env.DEV && pieces) {
          for (const id of ["mat_wood", "mat_stone", "mat_iron", "mat_fibre", "mat_copper"])
            await backend.exec("select vm_add_item($1, $2, 40)", [o.charId, id]);
          await backend.exec("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v",
            ["homestead." + o.charId, JSON.stringify({ pieces, chests: {}, bed: null })]);
        }
        homestead = await backend.loadHomestead(o.charId);
        homeView?.refresh(homestead, true);
        field.changed();
        const c = await o.realm.call<CharacterJson>("vm_character", { p_char: o.charId });
        setItems(c.items);
      },
      /** the last frame's draws summed by category, by owner and by pass, the share tagged, and the heaviest `n` */
      attribution: (n = 20) => {
        const rows = passCounter.draws();
        const top = new Map<string, { name: string; cat: string | null; owner: string | null; pass: string; calls: number; tris: number; inst: number }>();
        for (const r of rows) {
          const k = `${r.pass}|${r.cat}|${r.owner}|${r.name}`;
          const e = top.get(k);
          if (e) (e.calls += r.calls), (e.tris += r.tris), (e.inst += r.inst);
          else top.set(k, { name: r.name, cat: r.cat, owner: r.owner, pass: r.pass, calls: r.calls, tris: r.tris, inst: r.inst });
        }
        const world = rows.filter((r) => r.pass === "main" || r.pass === "shadow");
        const a = attribute(world, (r) => r.cat ?? "untagged");
        const sorted = [...top.values()].sort((x, y) => y.tris - x.tris || y.calls - x.calls || (x.name < y.name ? -1 : 1));
        return {
          calls: a.calls, tris: a.tris, attributedCalls: a.attributedCalls, attributedTris: a.attributedTris,
          byCat: a.by, byOwner: attribute(world, (r) => r.owner ?? "untagged").by, byPass: attribute(rows, (r) => r.pass).by,
          byCatOwner: attribute(world, (r) => `${r.cat ?? "untagged"}/${r.owner ?? "untagged"}`).by,
          heaviest: sorted.slice(0, n), untagged: sorted.filter((r) => !r.cat || !r.owner).slice(0, n),
        };
      },
      /** every compiled program: its hashed cache key, shader type, and the materials (constructor and name) drawn with it */
      programs: () => {
        const users = new Map<unknown, Map<string, number>>();
        const props = renderer.properties as { get(m: THREE.Material): { currentProgram?: unknown; programs?: Map<string, unknown> } };
        scene.traverse((o) => {
          const m = (o as THREE.Mesh).material;
          for (const mat of m ? (Array.isArray(m) ? m : [m]) : []) {
            const pr = props.get(mat);
            for (const prog of pr.programs ? pr.programs.values() : pr.currentProgram ? [pr.currentProgram] : []) {
              const u = users.get(prog) ?? new Map<string, number>();
              // the patch function that built the material shows in its own cache key (`windy…`, `paint…`): that is the constructor
              const made = mat.customProgramCacheKey();
              const k = mat.type + (mat.name ? ":" + mat.name : "") + (made ? " <" + made + ">" : "");
              u.set(k, (u.get(k) ?? 0) + 1);
              users.set(prog, u);
            }
          }
        });
        return (renderer.info.programs ?? [])
          .map((p) => ({ key: hash(p.cacheKey), type: (p as unknown as { type: string }).type, name: p.name, usedTimes: p.usedTimes, materials: Object.fromEntries([...(users.get(p) ?? [])].sort()) }))
          .sort((x, y) => (x.key < y.key ? -1 : 1));
      },
      /** `n` foes of `kind` in a ring about the player; local only, never reported to the realm */
      spawnTest: (kind: MobKind, n: number) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const m = new Mob(kind, P.x + Math.sin(a) * 7, P.z + Math.cos(a) * 7, P.zone, env, !ZONES[P.zone].indoor);
          m.key = `bench-${testMobs.length}`;
          m.respawns = false;
          m.state = "chase";
          own(tag(m.rig.group, "actor"), P.zone);
          testMobs.push(m);
          mobs.push(m);
        }
        return testMobs.length;
      },
      /** `n` synthetic remote players standing about the player; no room, no network */
      fakePeers: (n: number) => {
        const lk = look;
        for (let i = 0; i < n; i++) {
          const k = fakePeers.length;
          const r = new RemotePlayer(`bench-${k}`, `bench-${k}`, `Peer ${k + 1}`, lookToHuman(lk), lk.body, (z) => zones.get(z)?.root ?? null, overlay);
          const a = P.yaw + Math.PI + (k - 1) * 0.7;
          const x = P.x + Math.sin(a) * 2.5;
          const z = P.z + Math.cos(a) * 2.5;
          const now = performance.now();
          r.apply({ x, z, y: groundAt(x, z), yw: a + Math.PI, a: "none", at: 0.5, du: 1e6, ac: 1, mv: 0, sp: 0, b: 0, d: 0, zn: P.zone, hp: 100, mh: 100, w: "", sh: 0, ar: "" }, now);
          r.update(0, now + 500, env.time, P.zone);
          fakePeers.push(r);
        }
        return fakePeers.length;
      },
      /**
       * The method-validation scene (README §3): everything in the scene hidden but the sun, ten shadow-casting
       * meshes in view, one frame drawn through the same `draw` as the game, the counts by pass returned.
       */
      validation: () => {
        const hidden = scene.children.filter((c) => c.visible && c !== sun && c !== sun.target);
        for (const c of hidden) c.visible = false;
        const g = new THREE.Group();
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const mat = new THREE.MeshStandardMaterial({ color: 0x8899aa });
        camera.updateMatrixWorld();
        for (let i = 0; i < 10; i++) {
          const m = new THREE.Mesh(geo, mat);
          m.castShadow = m.receiveShadow = true;
          m.position.set(((i % 5) - 2) * 1.6, i < 5 ? -0.8 : 0.8, -9).applyMatrix4(camera.matrixWorld);
          g.add(m);
        }
        scene.add(tag(g, "prop", "shared"));
        draw(1 / 60);
        const out = { tier: quality, passes: passCounter.passes(), draws: passCounter.draws().length, trisPerMesh: 12 };
        scene.remove(g);
        geo.dispose();
        mat.dispose();
        for (const c of hidden) c.visible = true;
        return out;
      },
    });
  }
  const origHurt = hurtPlayer;
  env.hurtPlayer = (d, sx, sz, o) => ((P as { god?: boolean }).god ? false : origHurt(d, sx, sz, o));

  resize();
  raf = requestAnimationFrame(frame);
  init().catch((e) => { console.error(e); if (!disposed) failed(e); });
  return api;
}

declare global {
  interface Window {
    __veyr?: Record<string, (...args: never[]) => unknown>;
  }
}
