import * as THREE from "three";
import { CAVE_SKETCHES, CUT_LANTERNS, CUT_LIFT, CUT_RING, CUT_SIGNS, CUT_TALLY, CUT_WAY_LENGTH, cutWayAt, cutWayPoint, inSight } from "../data/caveSketch";
import type { CaveLayout } from "../data/caves";
import type { Audio } from "../engine/audio";
import { painted, WATER } from "../engine/kit";
import { loadModel } from "../engine/models";
import { surface } from "../engine/surface";
import { tag } from "../engine/tag";
import { selfLit, type CaveLight, type CaveShell } from "./cave";
import { Dressing, pieces } from "./caveKit";
import { ANSWER, answerAt, cageLight, CUT_BOX, CUT_CHAIN, CUT_LAMPS, CUT_LAST, CUT_PRINTS, CUT_RAIL, CUT_REACH, CUT_TINS, UNDERFOOT, CUT_TOP, chillAt, heardKnocks, hopAt, hushAt, lidAt, noteClear, noteKnocks, noteTins, PULL, sentTins, stoodClear, TRIP, tripAt, whose } from "./cut-lamps";
import { cutRide, ENDS, LENGTH, LENGTHS, type Rider } from "./cut-ride";
import type { Colliders } from "./collide";
import type { Glow } from "./props";
import type { ZoneInteract } from "./zone";

/**
 * The old haulage in the Smugglers' Cut (data/caveSketch.ts says where it all stands). A cable hung with lanterns runs in from the
 * mouth to a pit head in the Cart Gallery, and something is still winding it: every few seconds a pull runs down the
 * cable, and at the far end the lift cage knocks. Come close and the cage shows what the Shift Below will do with it
 * (play/bosses/shift-below.ts): three knocks, a ring that fills, and the drop. Once you have read the board you can knock back,
 * which calls it down on the ring you are standing in: get out, or be struck.
 * The first time you get clear, the lanterns on the floor (cut-lamps.ts) light one after another from the ring to the mouth, and
 * the board says where to go next: out, and east to the Lanternvein. From then on the cage waits on the floor, at whichever end
 * you are, and carries you between the landing and the mouth (cut-ride.ts). Once you have heard the other cage knock, the chain at the
 * mouth sends this one down with nobody in it, and it comes back with nineteen lunch tins: count them, and send them on.
 * After that the far end answers every pull: three knocks, a hush, and one more, which strikes the cage from beneath and runs back up the
 * cable to the mouth. At the landing you can knock on the rail yourself and have it answer you.
 * The small lamp by the way out has a wage box beside it, a cache like any other but for its lid: that is shut until the lamp catches.
 */
const KIT = { landing: "/models/shared_prop_cutlift_a.glb", cage: "/models/shared_shift_cage_a.glb", bell: "/models/shared_shift_story_a.glb" } as const;
const LAMP = 0xffa55a, PALE = 0xffd2a0, IRON = new THREE.Color(0x4a4442), ROPE = new THREE.Color(0x8a6c48);
/** How fast a pull runs down the cable, and how near you have to be to hear it. */
const RUN = PULL.run, EAR = 17;
/** The cage: how high it hangs and how low it drops, and the beats of a drop. The ring takes as long to fill as the boss's own. */
const HANG = 1.75, DOWN = 0.2, KNOCKS = 1.1, HOIST = 1.3, FALL = 0.2, REST = 2.2, WIND = 4;
/** How near sets it off, and how far off you go before it will do it again. */
const NEAR = 6.6, AWAY = 13;
/** The lamps on the floor: how fast they light, how often a brighter beat runs out along them, and how fast. */
const LIGHTING = 11, BEAT = 5, BEAT_RUN = 16;
/** The nineteenth lamp waits past the end of the others for somebody to come up to it, and the beat never reaches it. */
const HELD = 800, LAST = 900;
/** What a drop costs whoever is still in the ring: less than half the boss's, and never the last of their health. */
const BLOW = 12;

export function cutLift(ox: number, L: CaveLayout, low: boolean, col: Colliders, audio: Audio, say: (text: string) => void, shake: (k: number) => void, hurt: (dmg: number, sx: number, sz: number) => void) {
  const sketch = CAVE_SKETCHES.find((s) => s.id === "farlanding")!, P = CUT_LIFT, floor = L.floor(P.x, P.z);
  const lights: CaveLight[] = [];
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const T = CUT_TOP, floors = [floor, L.floor(T.x, T.z)] as const, ride = cutRide(floors);
  for (const e of ENDS) col.circle(ox + e.x, e.z, CUT_RING.pit, () => !ride.aboard());
  /** the shaft that slides by, the dark over and under it, the two pit heads it hides, and the dark between the ends */
  let shaft: THREE.Mesh | null = null, black: THREE.Mesh | null = null, heads: THREE.Mesh[] = [], blind: THREE.Mesh | null = null, hid: THREE.Object3D[] = [], wantsOn = false, high = 1, creak = 0;
  let wall: THREE.Mesh | null = null;
  const uLamp = { value: 0 }, uPass = { value: 0 }, uBlind = { value: 0 }, uReach = { value: 1 }, uCold = { value: 0 }, uSeen = { value: new THREE.Vector3() }, uShift = { value: new THREE.Vector2() };
  /** the lantern in the cage, about the cage's own middle; seconds since the change of ends, and how many knocks have come back since */
  const flame = new THREE.Vector3(), eye = new THREE.Vector3();
  let since = 9, drawn = 0, held: THREE.Mesh | null = null, answered = 3, heard = heardKnocks(), chalked = false;
  /** the cage's trip with nobody in it: seconds into it, or -1; the tins in it, counted or not, and whether they have been sent on */
  let trip = -1, laden = false, counted = false, sent = sentTins(), tins: THREE.Mesh | null = null, pullFrom = 0;
  /** the answer to this pull: knocked at the far end, gone by you, told of; and when you last pulled the chain to hear it */
  let replied = false, returned = false, toldBack = false, listening = false, toldHere = false, toldUnder = false, atRail = false, asked = -99;
  for (const s of [-0.5, 0, 0.5]) col.circle(ox + CUT_TALLY.x + fz * s, CUT_TALLY.z - fx * s, 0.3);
  for (const s of CUT_SIGNS) col.circle(ox + s.x, s.z, 0.18);
  col.circle(ox + CUT_CHAIN.x, CUT_CHAIN.z, 0.25);
  /** the wage box: the game sets it down with the other caches after the cave is built, and only where there are caches. The hand on its lid keeps to your side of it */
  let caves: THREE.Object3D | null = null, box: THREE.Object3D | null = null;
  const lid = { x: ox + CUT_BOX.x, z: CUT_BOX.z };
  let atBox = false;
  col.circle(ox + CUT_BOX.x, CUT_BOX.z, CUT_BOX.r, () => !!box?.visible);
  /** the cable keeps to one side of the way until it swings in over the pit */
  const hang = (s: number): [number, number] => {
    const [x, z] = cutWayPoint(s), [a, b] = cutWayPoint(Math.max(0, s - 0.8)), [c, d] = cutWayPoint(Math.min(CUT_WAY_LENGTH, s + 0.8));
    const len = Math.hypot(c - a, d - b) || 1;
    let off = 1.1 * Math.min(1, (CUT_WAY_LENGTH - s) / 6);
    while (off > 0.1 && !L.inside(x + (d - b) / len * (off + 0.5), z - (c - a) / len * (off + 0.5))) off -= 0.1;
    return [x + (d - b) / len * off, z - (c - a) / len * off];
  };
  // the light has to be in the rock before the rock is built: the roof is not known yet, but the headroom is
  for (const s of CUT_LANTERNS) {
    const [x, z] = hang(s), y = L.floor(x, z) + Math.min(2.7, L.headroom(x, z) - 0.9);
    lights.push({ x: ox + x, y, z, color: LAMP, reach: 6.5, power: 0.95 });
  }
  lights.push({ x: ox + P.x + fx * 1.2, y: floor + 2.6, z: P.z + fz * 1.2, color: PALE, reach: 8, power: 1.05 });

  const uPull = { value: -99 }, uBack = { value: 999 }, uFill = { value: 0 }, uHot = { value: 0 }, uDust = { value: 9 }, uStruck = { value: 99 };
  /** the floor lamps: how many metres out from the lift they burn, and where the beat is */
  let onward = stoodClear(), owner = whose(), called = false, deep = false, last19 = onward, lettered: ReturnType<typeof lettering> | null = null, trail: THREE.Object3D | null = null;
  const uLit = { value: onward ? 999 : 0 }, uBeat = { value: -99 };
  let falling: THREE.Mesh | null = null, risen: THREE.Mesh | null = null, cage: THREE.Mesh | null = null, drum: THREE.Mesh | null = null, spin = 0;
  const axle = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  let seen = false, last = 0, beat = -1, ready = true, passed = 0, knocked = 0, drop = -1, landed = false, read = false, inRing = false, under = 0;
  const begin = () => { drop = 0; ready = false; landed = false; inRing = false; called = false; knocked = 0; };

  const near = (x: number, z: number) => Math.max(0, 1 - Math.hypot(x - P.x, z - P.z) / EAR);
  /** the first time back at the mouth, one more lamp than there were men; true if this was it */
  const nineteenth = () => {
    if (last19) return false;
    last19 = true;
    uLit.value = LAST;
    audio.tone(660, 1.4, "sine", 0.05, { attack: 0.004 });
    audio.tone(990, 1.8, "sine", 0.02, { attack: 0.02 });
    // and the lid of the box beside it lets go
    audio.tone(1450, 0.12, "triangle", 0.06, { delay: 0.55, to: 900, attack: 0.002 }); audio.tone(210, 0.25, "triangle", 0.12, { delay: 0.62, to: 130, attack: 0.002 });
    return true;
  };
  const knock = (k: number) => {
    if (k <= 0) return;
    audio.tone(196, 0.16, "triangle", 0.2 * k, { to: 120 });
    audio.tone(1240, 0.3, "sine", 0.035 * k, { attack: 0.002 });
    audio.hiss(0.04, 1500, 0.12 * k, { q: 1.2 });
  };

  /** a pull on the chain at the mouth, and the cage goes down without you */
  const pull = () => { trip = 0; audio.hiss(0.25, 2400, 0.05, { to: 1500 }); audio.tone(880, 1.3, "sine", 0.07, { attack: 0.002 }); knock(0.8); };
  /** the same chain once the tins have gone: only the cable moves, and you wait for what comes back */
  const listen = () => { asked = pullFrom = last; beat = -1; listening = true; audio.hiss(0.25, 2400, 0.05, { to: 1500 }); knock(0.5); };
  /** or at the landing: your three knocks are the ones it answers, so the pull is already at the far end */
  const rap = () => { asked = last; pullFrom = last - CUT_WAY_LENGTH / RUN; beat = 0; passed = 1; knocked = 0; replied = returned = false; listening = true; };
  /** the cage stands on the floor at that end, open */
  const waits = (end: 0 | 1) => onward && drop < 0 && trip < 0 && !!cage && !ride.aboard() && ride.end() === end && high < 0.05;

  return {
    sketch, lights,
    // what else the room holds stands clear of the pit, of the view of it from the way in, and of the lens as you step off (the pit prop by the east wall)
    spots: [[CUT_LAST.x, CUT_LAST.z], [CUT_BOX.x, CUT_BOX.z], [CUT_CHAIN.x, CUT_CHAIN.z], [P.x, P.z], [P.x + 1.8, P.z + 0.6], [P.x + 1.6, P.z - 0.9], [P.x - 1.4, P.z - 1.8], [-1.0, 68], [-1.6, 70], [-2.4, 72], [-3.4, 73.6], [CUT_TALLY.x, CUT_TALLY.z], [-0.4, 77.4], [T.x, T.z], [T.x + 1.4, T.z], [T.x, T.z + 1.3], [T.x, T.z - 1.3], ...CUT_SIGNS.map((s) => [s.x, s.z])] as [number, number][],
    inSight: (x: number, z: number) => inSight(sketch, x, z),
    interacts: [{
      x: ox + CUT_TALLY.x + fx * 0.8, z: CUT_TALLY.z + fz * 0.8, r: 2.2, label: () => "Read the tally board",
      act: () => { read = true; chalked = false; say(sent ? "The newest line is in your own chalk: \"19 tins for 18 men. Sent east, to the Lanternvein.\" Whoever the last one was packed for is not on this board." : heard ? "A new line in chalk: \"Three knocks came back. Not our cage. East, to the Lanternvein.\" Eighteen men went down there. Something is still working their lift." : onward ? "Fresh chalk under the tally: \"One stood clear. She will carry you now. Follow the lamps out, then east.\" East is the Lanternvein, and the other end of this cable." : "\"Lanternvein lift, far landing.\" Eighteen strokes for eighteen men, and one more scratched beneath. \"When she knocks, stand clear of the ring.\""); },
    }, {
      x: ox + P.x, z: P.z, r: CUT_RING.knock, label: () => (read && !onward && drop < 0 && cage ? "Knock three times" : null),
      act: () => { begin(); inRing = called = true; },
    }, {
      x: ox + P.x, z: P.z, r: CUT_REACH, label: () => (waits(0) && !(sent && atRail) ? "Ride the lift up to the mouth" : null), act: () => { wantsOn = true; },
    }, {
      x: ox + CUT_RAIL.x, z: CUT_RAIL.z, r: CUT_RAIL.r, label: () => (sent && waits(0) && last - asked >= PULL.answered - CUT_WAY_LENGTH / RUN ? "Knock on the rail" : null), act: rap,
    }, {
      x: ox + T.x, z: T.z, r: CUT_RING.knock + 0.2, label: () => (waits(1) ? laden ? counted ? "Send the tins on to the Lanternvein" : "Count the lunch tins" : "Ride the lift down to the far landing" : !onward && !ride.aboard() ? "Look down the shaft" : null),
      act: () => { if (laden && counted) pull(); else if (laden) { counted = true; say("Nineteen lunch tins, packed and cold. The board lists eighteen men. The last is smaller, and somebody set it down apart. They were on their way somewhere."); } else if (onward) wantsOn = true; else say("A long way down, a lantern swings. The winding is done from the far end: nothing comes up until someone sends it."); },
    }, {
      x: ox + CUT_CHAIN.x, z: CUT_CHAIN.z, r: 1.7, label: () => (!heard || !waits(1) ? null : !laden ? sent ? last - asked < PULL.answered ? null : "Pull the chain and listen" : "Pull the chain: send it down empty" : counted ? "Send the tins on to the Lanternvein" : null),
      act: () => (sent && !laden ? listen() : pull()),
    }, {
      x: ox + CUT_LAST.x, z: CUT_LAST.z, r: 1.5, label: () => (onward && last19 && !atBox && !ride.aboard() ? "Look at the small lamp" : null),
      act: () => say("Eighteen lamps for eighteen strokes. This is the nineteenth: a small one, set low. The prints all go past it to the daylight, and none of them is a man's."),
    }, {
      x: lid.x, z: lid.z, npc: lid, r: CUT_BOX.reach, height: 1.8, radius: 0.78, label: () => (box?.visible && !last19 && !ride.aboard() ? "Try the lid of the wage box" : null),
      act: () => { knock(0.35); say(onward ? "Shut fast. The lamps are lit all the way up to it, all but the small one beside it. That one is waiting for somebody to come up by the lift." : "Shut fast. Eighteen strokes are cut in the lid, and one more under them. The small lamp beside it is out. Whoever it is kept for comes up by the lift."); },
    }] as (ZoneInteract & { npc?: { x: number; z: number }; height?: number; radius?: number })[],
    aboard: ride.aboard,
    /** How high the cage floor under the rider is, cave-local: everything that stands them on the ground asks for it. */
    under: (x: number, z: number) => ride.under(x, z, DOWN + 0.08),
    /** While the lift carries you: how far off the camera may stand, and the top of the shaft once that is all there is. */
    walls: () => (ride.aboard() ? { x: ENDS[ride.end()].x, z: ENDS[ride.end()].z, r: ride.room(), top: ride.shaft()?.shut ? floors[ride.end()] + 6 : null } : null),

    build(root: THREE.Object3D, shell: CaveShell, glows: Glow[]) {
      caves = root;
      const roof = (x: number, z: number) => shell.roofAt(x, z) - 0.4;
      const top = Math.min(roof(P.x, P.z) - 0.1, floor + 4.9), line = run(ox, hang, roof, top, low);
      for (const s of CUT_LANTERNS) { const p = heightAt(line, s); glows.push({ x: p.x, y: p.y - 0.4, z: p.z, size: 1.7, color: LAMP }); }
      glows.push({ x: ox + P.x + fx * 0.5, y: floor + HANG + 1.35, z: P.z + fz * 0.5, size: 2.6, color: LAMP });
      root.add(ring(ox, L, uFill, uHot, uStruck), (falling = sift(ox + P.x, floor, P.z, Math.min(4.4, L.headroom(P.x, P.z) - 0.6), uStruck, low ? 48 : 80)), (risen = rise(ox + P.x, floor, P.z, uStruck)), dust(ox + P.x, floor + 0.3, P.z, uDust, low ? 14 : 26));
      void Promise.all([loadModel(KIT.landing), loadModel(KIT.cage), loadModel(KIT.bell)]).then(([a, b, s]) => {
        const kit = pieces(a.scene), lift = pieces(b.scene), story = pieces(s.scene), one = new THREE.Vector3(1, 1, 1);
        const lamps = floorLamps(ox, L, shell, colours(kit.get("lantern")!.clone()), colours(kit.get("glass")!.clone()), uLit, uBeat, uBack);
        trail = lamps.glow;
        trail.visible = onward;
        root.add(lamps.stand, lamps.glow);
        // the lantern stands on its foot in the file; here it hangs from its ring
        for (const k of ["lantern", "glass"]) kit.get(k)?.translate(0, -0.5, 0);
        const need = (m: Map<string, THREE.BufferGeometry>, k: string) => { const g = m.get(k); if (!g) throw new Error(`cut lift: missing piece ${k}`); return colours(g); };
        const at = (x: number, y: number, z: number, yaw: number) => new THREE.Matrix4().compose(new THREE.Vector3(ox + x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), one);
        const mat = selfLit(painted(surface({ vertexColors: true }), 0.7));
        const add = (d: Paint, g: THREE.BufferGeometry, m: THREE.Matrix4) => d.piece(g, m, shell.lightAt);
        const hold = (m: THREE.Mesh, name: string) => { m.name = name; m.castShadow = m.receiveShadow = true; root.add(m); return m; };

        const still = new Paint();
        for (const s of CUT_SIGNS) add(still, need(kit, "signpost"), at(s.x, L.floor(s.x, s.z) - 0.04, s.z, s.yaw));
        add(still, need(kit, "tally"), at(CUT_TALLY.x, L.floor(CUT_TALLY.x, CUT_TALLY.z) - 0.02, CUT_TALLY.z, CUT_TALLY.yaw));
        add(still, need(story, "bell"), at(CUT_CHAIN.x, L.floor(CUT_CHAIN.x, CUT_CHAIN.z) - 0.03, CUT_CHAIN.z, CUT_CHAIN.yaw));
        const hole = new THREE.PlaneGeometry(1.96, 1.96).rotateX(-Math.PI / 2).toNonIndexed();
        hold(still.done(mat), "cut-landing");
        heads = ENDS.map((e, i) => {
          const d = new Paint();
          add(d, need(kit, "kerb"), at(e.x, floors[i] - 0.17, e.z, e.yaw));
          d.piece(colours(hole, 0.012), at(e.x, floors[i] + 0.06, e.z, e.yaw), shell.lightAt);
          return hold(d.done(mat), "cut-head");
        });
        shaft = rockShaft(need(kit, "shaft"), uLamp, uPass, uCold);
        wall = wallLamps(need(kit, "lantern"), need(kit, "glass"));
        black = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, fog: false }));
        const lid = (y: number) => new THREE.PlaneGeometry(5.7, 5.7).rotateX(Math.PI / 2).translate(0, y, 0).getAttribute("position").array;
        black.geometry.setAttribute("position", new THREE.Float32BufferAttribute([...lid(0.09), ...lid(6.4)], 3));
        black.geometry.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
        blind = tag(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
          transparent: true, depthTest: false, depthWrite: false, uniforms: { uBlind, uReach, uCold, uSeen, uWTime: WATER.uWTime },
          blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
          vertexShader: "varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
          // the dark closes in on the lantern: what it lights is still seen, dimmer the further from it
          fragmentShader: `uniform float uBlind; uniform float uReach; uniform float uCold; uniform vec3 uSeen; uniform float uWTime; varying vec2 vAt;
            void main(){
              float d = length((vAt - uSeen.xy) * vec2(uSeen.z, 1.0)) * 0.5, low = 0.94 + 0.06 * sin(uWTime * 9.0);
              float a = uBlind * smoothstep(uReach * 0.12, uReach, d), h = d / 0.17;
              gl_FragColor = vec4(mix(vec3(1.0, 0.5, 0.17) * uBlind * low * 0.3, vec3(0.38, 0.47, 1.15) * 0.5, uCold) * exp(-h * h * (1.0 - 0.6 * uCold)), a);
            }`,
        })), "fx");
        // where the lantern is in the picture. Rider and cage change ends in the dark, so there it swings across and does not jump
        blind.onBeforeRender = (_r, _s, camera) => {
          if (!cage) return;
          cage.localToWorld(eye.copy(flame)).project(camera);
          const s = uSeen.value;
          // all the way there before any of the real one shows again, however few frames that takes
          const now = WATER.uWTime.value, lag = uBlind.value > 0.98 ? Math.exp((drawn - now) * 14) : 0;
          drawn = now;
          s.x = eye.x + (s.x - eye.x) * lag; s.y = eye.y + (s.y - eye.y) * lag;
          uShift.value.set(s.x - eye.x, s.y - eye.y);
          s.z = (camera as THREE.PerspectiveCamera).aspect ?? 1;
        };
        blind.frustumCulled = false;
        blind.renderOrder = 999;
        for (const [m, name] of [[shaft, "cut-shaft"], [wall, "cut-shaft-lamps"], [black, "cut-shaft-dark"], [blind, "cut-blind"]] as const) { m.name = name; m.visible = false; root.add(m); }

        // the cage and the drum move, so each is a mesh of its own about its own middle, lit where it hangs
        const moving = (g: THREE.BufferGeometry, y: number, extra?: (d: Paint) => void) => {
          const d = new Paint();
          add(d, g, at(P.x, y, P.z, P.yaw));
          extra?.(d);
          const m = d.done(mat);
          m.geometry.translate(-ox - P.x, -y, -P.z);
          m.geometry.computeBoundingSphere();
          m.position.set(ox + P.x, y, P.z);
          return m;
        };
        cage = hold(moving(need(lift, "cage_b"), floor + HANG, (d) => {
          const rope = new THREE.BoxGeometry(0.05, 5, 0.05).translate(0, 2.7 + 2.5, 0).toNonIndexed();
          d.piece(colours(rope, 0.2), at(P.x, floor + HANG, P.z, P.yaw), shell.lightAt);
          const lamp = at(P.x + fx * 0.35, floor + HANG + 1.75, P.z + fz * 0.35, P.yaw);
          add(d, need(kit, "lantern"), lamp);
          d.piece(need(kit, "glass"), lamp, (_x, _y, _z, out) => out.setRGB(3.2, 1.5, 0.45));
        }), "cut-cage");
        flame.set(fx * 0.35, 1.75, fz * 0.35);
        const pane = need(kit, "glass");
        pane.computeBoundingBox();
        flame.y += (pane.boundingBox!.min.y + pane.boundingBox!.max.y) / 2;
        held = heldLamp(need(kit, "lantern"), pane, uBlind, uShift, uCold);
        held.position.set(fx * 0.35, 1.75, fz * 0.35);
        held.rotation.y = P.yaw;
        cage.add(held);
        const packed = new Paint(), tin = need(kit, "tin"), middle = at(P.x, floor + HANG, P.z, P.yaw);
        for (const q of CUT_TINS) add(packed, tin, middle.clone().multiply(new THREE.Matrix4().makeRotationY(q.yaw).scale(new THREE.Vector3(q.size, q.size, q.size)).setPosition(q.x, q.y, q.z)));
        tins = packed.done(mat);
        tins.geometry.translate(-ox - P.x, -floor - HANG, -P.z);
        tins.geometry.computeBoundingSphere();
        tins.name = "cut-tins";
        tins.visible = laden;
        cage.add(tins);
        const wheel = need(lift, "drum");
        wheel.computeBoundingBox();
        const c = wheel.boundingBox!.getCenter(new THREE.Vector3());
        wheel.translate(-c.x, -c.y, -c.z);
        drum = hold(moving(wheel, top), "cut-drum");

        root.add(cable(ox, line, shell, need(kit, "lantern"), need(kit, "glass"), uPull, uBack), (lettered = lettering(ox, L, shell, onward, heard, sent)).mesh);
        for (const g of [...kit.values(), ...lift.values(), ...story.values()]) g.dispose();
      }, (err) => console.warn("cave_smugglers: the lift failed to load", err));
    },

    /** Local player, cave-local, and the health they have; `rider` is the same player in world places, to be carried. */
    update(x: number, z: number, hp: number, rider: Rider | null) {
      const t = WATER.uWTime.value, dt = Math.min(0.1, Math.max(0, t - last)), off = Math.hypot(x - P.x, z - P.z), here = cutWayAt(x, z);
      if (z < 12 && !box?.parent) box = caves?.getObjectByName("find:" + CUT_BOX.id) ?? null;
      [lid.x, lid.z] = lidAt(x, z);
      lid.x += ox;
      // the lamp is within reach from there too, and it is the box you have walked up to
      const toBox = Math.hypot(x - CUT_BOX.x, z - CUT_BOX.z);
      atBox = toBox < 1.4 && toBox < Math.hypot(x - CUT_LAST.x, z - CUT_LAST.z) + 0.35;
      // back after a while away, perhaps as somebody else
      if (t - last > 1 && owner !== whose()) {
        owner = whose();
        onward = stoodClear();
        uLit.value = onward ? 999 : 0;
        last19 = onward;
        heard = heardKnocks();
        sent = sentTins(); trip = -1; laden = counted = toldBack = toldHere = toldUnder = listening = false; pullFrom = 0; asked = -99; beat = -1;
        lettered?.paint(onward, heard, sent);
        if (trail) trail.visible = onward;
        drop = -1; seen = read = deep = called = inRing = chalked = false; high = 1; uFill.value = uHot.value = 0;
      }
      last = t;
      // a roll can carry you through it: only a blow that landed is told as one
      if (under) { if (hp < under) say("The cage comes down on you. The ring shows where it will land."); under = 0; }
      // the lamps on the floor come up from the ring outward, and a beat keeps running the same way: out
      if (onward) {
        const was = uLit.value;
        uLit.value = Math.min(last19 ? 999 : HELD, was + LIGHTING * dt);
        for (const l of CUT_LAMPS) if (l.out > was && l.out <= uLit.value) audio.tone(520 + l.out * 5, 0.5, "sine", 0.03 * Math.max(0.25, 1 - l.out / 60), { attack: 0.004 });
        uBeat.value = (t % BEAT) * BEAT_RUN;
        if (ride.aboard()) deep = false;
        else if (here > 20) deep = true;
        else if (deep && here >= 0 && here < 7) { deep = false; say(nineteenth() ? "The last of the lamps, and then one more: a small one, by the way out, and the wage box beside it unlatches. Outside, go east: the Lanternvein is at the far end of the cable." : "The last of the lamps. Outside, go east: the Lanternvein is at the far end of the cable."); }
      }
      // the pull: heard as it passes over you, and answered from the far end
      const every = sent ? PULL.answered : PULL.every, n = Math.floor((t - pullFrom) / every), into = t - pullFrom - n * every, run = into * RUN;
      if (n !== beat) { beat = n; passed = 0; knocked = 0; replied = returned = false; }
      uPull.value = run;
      if (!passed && here >= 0 && run > here) { passed = 1; audio.tone(92, 0.7, "sawtooth", 0.028, { to: 70, attack: 0.12 }); audio.hiss(0.5, 620, 0.03, { to: 380 }); }
      if (drop < 0 && knocked < 3 && run > CUT_WAY_LENGTH + knocked * PULL.gap * RUN) { knocked++; knock(near(x, z) * 0.7); }
      let jolt = drop < 0 && run > CUT_WAY_LENGTH ? Math.exp(-(run - CUT_WAY_LENGTH) / RUN * 2.4) : 0;
      // the answer: once more than the three, and it comes back up the cable to whoever is standing there
      uBack.value = sent ? answerAt(into) : 999;
      // with a hand on the rail you are knocking, not getting in
      atRail = Math.hypot(x - CUT_RAIL.x, z - CUT_RAIL.z) < CUT_RAIL.r;
      uStruck.value = sent && into >= ANSWER ? into - ANSWER : 99;
      if (falling) falling.visible = uStruck.value < SIFT;
      if (risen) risen.visible = uStruck.value < SIFT;
      if (sent && into >= ANSWER) {
        const seesIt = off < NEAR + 2 && inSight(sketch, x, z);
        if (drop < 0) jolt = Math.max(jolt, Math.exp(-(into - ANSWER) * 2));
        if (!replied) { replied = true; if (drop < 0 && !ride.aboard()) { const k = near(x, z); knock(k); if (k > 0) audio.tone(98, 1.6, "triangle", 0.12 * k, { to: 82 }); if (off < NEAR + 2) { audio.thud(); shake(0.2); } } }
        // at the landing you see it strike; anywhere else it has to come up the cable to you first
        if (!returned && (seesIt ? uStruck.value > 0.6 : here >= 0 && uBack.value <= here)) {
          returned = true;
          if (!ride.aboard()) {
            audio.tone(131, 0.9, "triangle", 0.1, { to: 98 }); audio.tone(830, 0.8, "sine", 0.018, { attack: 0.004 });
            if (seesIt) {
              if (listening) say("You knock three times. Something under the cage knocks back, once. It is still there, and it still has the tins.");
              else if (!toldHere) say("Three knocks, and a hush. Then one more, from under the cage: it jumps on its rope, and the ring goes cold. Something at the Lanternvein has the tins. Knock on the rail, and it will answer you.");
              listening = false; toldBack = toldHere = true;
            }
            else if (listening) { listening = false; toldBack = true; say("Three knocks, a hush, and one more. It is still there, at the far end, and it still has the tins."); }
            else if (!toldBack && trip < 0) { toldBack = true; say("Three knocks, and a hush. Then one more, from the far end: the lamps go cold one by one as it comes back to you. Something at the Lanternvein has the tins."); }
          }
        }
      }

      // the drop: three knocks, the ring fills while the cage is hauled up, and down it comes
      if (off > AWAY) ready = true;
      if (!onward && drop < 0 && ready && off < NEAR && cage && inSight(sketch, x, z)) begin();
      let y = HANG, wind = jolt * 2;
      if (drop >= 0) {
        drop += dt;
        const k = drop - KNOCKS, fallen = k - HOIST, back = fallen - FALL - REST;
        if (k < 0) { if (knocked < 3 && drop > knocked * 0.36) { knocked++; knock(1); } jolt = Math.exp(-(drop % 0.36) * 9) * 0.6; }
        uFill.value = Math.max(0, Math.min(1, k / HOIST));
        uHot.value = fallen < 0 ? uFill.value : Math.max(0, 1 - (fallen - FALL) * 1.4);
        if (fallen >= FALL) uFill.value = uHot.value > 0 ? 1 : 0;
        if (k > 0 && fallen < 0 && off < CUT_RING.r) inRing = true;
        if (k > 0 && fallen < 0) { y = HANG + 0.45 * uFill.value; wind = 5; }
        else if (fallen >= 0 && fallen < FALL) y = HANG + 0.45 + (DOWN - HANG - 0.45) * (fallen / FALL) ** 2;
        else if (fallen >= FALL) y = back < 0 ? DOWN : DOWN + (HANG - DOWN) * Math.min(1, back / WIND);
        if (back > 0) wind = -2;
        if (!landed && fallen >= FALL) {
          landed = true;
          uDust.value = 0;
          audio.thud();
          audio.tone(330, 1.6, "triangle", 0.07, { to: 290, attack: 0.002 });
          shake(0.22);
          if (off < CUT_RING.r) { if (hp > 1) { under = hp; hurt(Math.min(BLOW, hp - 1), ox + P.x, P.z); } }
          else if (called && !onward) {
            onward = true;
            noteClear();
            lettered?.paint(true, heard, sent);
            if (trail) trail.visible = true;
            say("Out in time. The old lamps catch, one after another, back the way you came. And the cage stays down: it will carry you now.");
          }
          else if (inRing) say("Out in time. It knocks, the ring fills, and then it falls.");
        }
        if (onward && back > 0) { drop = -1; high = 0; knock(0.8); uFill.value = uHot.value = 0; }
        else if (back > WIND) { drop = -1; knocked = 3; uFill.value = uHot.value = 0; }
      }
      uDust.value = Math.min(9, uDust.value + dt);
      spin += wind * dt;
      if (onward && drop < 0) {
        // it goes to whichever end you are nearer while neither is in sight, and comes down to you as you walk up
        if (!ride.aboard() && z > 30 && z < 55) { ride.wait(z > 42 ? 0 : 1); high = 1; trip = -1; laden = counted = false; }
        const e = ENDS[ride.end()], by = Math.hypot(x - e.x, z - e.z), was = high;
        if (!seen) { seen = true; ride.wait(z > 42 ? 0 : 1); }
        else if (trip >= 0) {
          const from = trip, at = (s: number) => from < s && trip >= s;
          trip += dt;
          wind = trip < TRIP.down ? -4 : trip > TRIP.down + TRIP.below ? 4 : 0;
          jolt = wind ? 0.12 : 0;
          if (at(TRIP.down)) {
            // out of sight. Empty, something down there loads it; laden, the pull runs in along the cable to the far end
            if (laden) {
              laden = counted = false; sent = chalked = true; pullFrom = asked = t; beat = -1;
              noteTins();
              lettered?.paint(true, true, true);
              say("Down they go, and the lanterns swing one after another along the cable, to the Lanternvein. That is your road too: out, and east.");
            } else { laden = true; since = -0.3; answered = 0; }
          }
          if (at(TRIP.down + TRIP.below)) { knock(0.6); audio.tone(74, 3, "sawtooth", 0.035, { to: 58, attack: 0.2 }); }
          if (trip >= TRIP.down + TRIP.below + TRIP.up) {
            trip = -1; audio.thud(); shake(0.08);
            if (laden) say("You sent it down empty. It has come up with tins in it.");
          }
        }
        else if (high > 0 && by < NEAR + 2) {
          high = Math.max(0, high - dt / 2.4);
          wind = 3;
          if (was === 1) { knock(0.7); audio.tone(74, 2.2, "sawtooth", 0.03, { to: 58, attack: 0.2 }); }
          if (!high) { audio.thud(); uDust.value = ride.end() ? 9 : 0; }
        }
        y = DOWN + (HANG - DOWN) * high * high - (trip < 0 ? 0 : tripAt(trip));
        if (tins) tins.visible = laden;
        if (wantsOn && rider) {
          rider.x -= ox;
          if (ride.board(rider)) knock(1);
          rider.x += ox;
        }
        wantsOn = false;
        if (rider && ride.aboard()) {
          rider.x -= ox;
          const told = ride.step(rider, dt, DOWN + 0.08);
          rider.x += ox;
          if (told === "start") { knock(1); shake(0.12); audio.tone(70, 1.6, "sawtooth", 0.05, { to: 96, attack: 0.3 }); }
          // what this lift is only the near end of: in the dark between, the other cage answers
          if (told === "change") {
            since = 0; answered = 0;
            if (!heard) {
              heard = chalked = true;
              noteKnocks();
              lettered?.paint(true, true, sent);
              say("Halfway, and the lantern holds. Three knocks come back out of the rock. They are not from this cage.");
            }
          }
          if (told === "stop") {
            audio.thud(); shake(0.12); knock(0.6);
            deep = false;
            say(!ride.end() ? chalked ? "The far landing. There is a fresh line of chalk on the tally board." : "The far landing. The lamps mark the way back, and the lift will wait." : nineteenth() ? "Daylight. By the way out one more lamp catches, a small one, and the wage box beside it unlatches. Outside, go east: the Lanternvein. Or pull the chain by the pit head, and see what else is down there." : !sent ? "Daylight. The signal chain by the pit head still runs. It would send the cage down empty." : "Daylight. The lamps burn all the way back down behind you. Outside, go east: the Lanternvein.");
          }
          if (ride.moving()) {
            wind = 6;
            jolt = 0.12;
            creak += dt;
            if (creak > 0.88) { creak = 0; audio.tone(150 + 40 * Math.sin(t * 3), 0.18, "triangle", 0.035, { to: 110 }); audio.hiss(0.12, 480, 0.03, { to: 300 }); }
          }
          y = DOWN + ride.lifted();
        }
      }
      const s = ride.shaft(), end = ride.end();
      since += dt;
      if (sent && answered < 3) {
        // whatever has the tins is under this cage too: not three out of the rock now, but one, through the floor you stand on
        if (since >= UNDERFOOT.hit) {
          answered = 3;
          audio.thud(); shake(0.3); knock(0.8);
          audio.tone(98, 1.8, "triangle", 0.16, { to: 70 });
          if (!toldUnder) { toldUnder = true; say("Halfway, in the dark, one knock. It comes from under your feet, and the lantern burns cold until it has gone by."); }
        }
      } else if (answered < 3 && since > 0.25 + answered * 0.36) { answered++; audio.tone(131, 0.3, "triangle", 0.13, { to: 78 }); audio.tone(830, 0.5, "sine", 0.016, { attack: 0.004 }); }
      const mine = sent && ride.moving();
      uCold.value = mine ? chillAt(since - UNDERFOOT.hit) : 0;
      if (uCold.value > 0) jolt = Math.max(jolt, 1.4 * Math.exp(-(since - UNDERFOOT.hit) * 2.4));
      uBlind.value = Math.max(ride.dark(), mine ? hushAt(since) : 0);
      uReach.value = cageLight(uBlind.value);
      if (blind) blind.visible = uBlind.value > 0.01 || uCold.value > 0.01;
      if (held) held.visible = uBlind.value > 0.01 || uCold.value > 0.01;
      if (shaft && black && cage) {
        // the cave stands still, so while the rock goes by it is put away: its own meshes, not who is in it
        if (s?.shut && !hid.length) {
          const kept: THREE.Object3D[] = [shaft, black, cage, blind!, wall!];
          hid = shaft.parent!.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible && !kept.includes(o));
          for (const o of hid) o.visible = false;
        } else if (!s?.shut && hid.length) { for (const o of hid) o.visible = true; hid = []; }
        if (!s?.shut) heads.forEach((m, i) => { m.visible = !s || i !== end || (end ? s.foot + LENGTH * LENGTHS < 4.7 : s.foot > 0.6); });
        shaft.visible = !!s;
        black.visible = !!s?.shut;
        if (wall) {
          wall.visible = !!s?.shut;
          wall.position.set(ox + ENDS[end].x, uPass.value = s?.shut ? floors[end] + ride.lantern() : -99, ENDS[end].z);
          wall.rotation.y = ENDS[end].yaw;
        }
        if (s) {
          shaft.position.set(ox + ENDS[end].x, floors[end] + s.foot, ENDS[end].z);
          black.position.set(ox + ENDS[end].x, floors[end], ENDS[end].z);
          shaft.rotation.y = black.rotation.y = ENDS[end].yaw;
          uLamp.value = floors[end] + y + 1.9;
        }
      }
      if (cage) {
        cage.position.set(ox + ENDS[end].x, 0, ENDS[end].z);
        cage.position.y = floors[end] + y + (!end && trip < 0 && !ride.aboard() ? hopAt(uStruck.value) : 0) + jolt * 0.05 * Math.sin(t * 46);
        cage.rotation.set(Math.sin(t * 1.1) * 0.012 + jolt * 0.03 * Math.sin(t * 31), ENDS[end].yaw - P.yaw, Math.sin(t * 0.83) * 0.016);
      }
      drum?.quaternion.setFromAxisAngle(axle, spin);
    },
  };
}

/** Vertex-painted pieces, each lit by the cave where it stands, merged. Dressing keeps one tint a piece; these carry their own paint. */
class Paint extends Dressing {
  private paint: number[] = [];
  private static WHITE = new THREE.Color(1, 1, 1);
  piece(g: THREE.BufferGeometry, m: THREE.Matrix4, lightAt: (x: number, y: number, z: number, out: THREE.Color) => THREE.Color) {
    const c = g.getAttribute("color");
    this.add(g, m, Paint.WHITE, lightAt);
    for (let i = 0; i < c.count; i++) this.paint.push(c.getX(i), c.getY(i), c.getZ(i));
  }
  done(mat: THREE.Material) {
    const mesh = this.mesh(mat, "cut-lift");
    mesh.geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.paint, 3));
    return mesh;
  }
}

/** A geometry with a plain three-part colour on every vertex: `grey` where it has none of its own. */
function colours(g: THREE.BufferGeometry, grey = 1) {
  const c = g.getAttribute("color"), n = g.getAttribute("position").count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) out.set(c ? [c.getX(i), c.getY(i), c.getZ(i)] : [grey, grey, grey], i * 3);
  g.setAttribute("color", new THREE.Float32BufferAttribute(out, 3));
  return g;
}

/** How far out the lanterns on the shaft's wall hang, one in each corner, so that there is one ahead whichever way you look. */
const WALL_LAMP = 2.02;
function wallLamps(lantern: THREE.BufferGeometry, glass: THREE.BufferGeometry) {
  const pos: number[] = [], tint: number[] = [];
  for (const [c0, s0] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const arm = colours(new THREE.BoxGeometry(0.06, 0.06, 1.0).rotateY(Math.PI * 0.75).translate(0.22, 0.02, -0.22).toNonIndexed(), 0.06);
    for (const [g, size, lit] of [[lantern, 1.5, 0], [glass, 1.5, 1], [arm, 1, 0]] as const) {
      const p = g.getAttribute("position"), c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) * size + WALL_LAMP, z = p.getZ(i) * size - WALL_LAMP;
        pos.push(x * c0 + z * s0, p.getY(i) * size, z * c0 - x * s0);
        tint.push(...(lit ? [3.2, 1.5, 0.45] : [c.getX(i) * 0.8, c.getY(i) * 0.55, c.getZ(i) * 0.35]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
  return tag(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), "prop");
}

/** The lantern in the cage again, over the dark and in front of whatever stands between: the one thing seen all the way. */
function heldLamp(lantern: THREE.BufferGeometry, glass: THREE.BufferGeometry, uBlind: { value: number }, uShift: { value: THREE.Vector2 }, uCold: { value: number }) {
  const pos: number[] = [], tint: number[] = [];
  for (const [g, lit] of [[lantern, 0], [glass, 1]] as const) {
    const p = g.getAttribute("position"), c = g.getAttribute("color");
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      tint.push(...(lit ? [3.2, 1.5, 0.45] : [c.getX(i), c.getY(i) * 0.7, c.getZ(i) * 0.45]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 3));
  const m = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, uniforms: { uBlind, uShift, uCold },
    // squeezed up against the lens, so that only it can hide itself; once the dark is gone it is back in its place, a hair before the real one
    vertexShader: `attribute vec3 aTint; uniform vec2 uShift; uniform float uBlind; varying vec3 vTint;
      void main(){ vTint = aTint; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); p.xy += uShift * p.w; p.z = uBlind > 0.02 ? p.z * 0.001 - p.w * 0.998 : p.z - p.w * 0.0004; gl_Position = p; }`,
    fragmentShader: "uniform float uBlind; uniform float uCold; varying vec3 vTint; void main(){ gl_FragColor = vec4(mix(vTint, vTint.r > 1.5 ? vec3(1.1, 1.8, 3.4) : dot(vTint, vec3(0.33)) * vec3(0.75, 0.85, 1.25), uCold), max(uBlind * uBlind, uCold)); }",
  })), "fx");
  m.name = "cut-held-lamp";
  m.visible = m.frustumCulled = false;
  m.renderOrder = 1000;
  return m;
}

/** The shaft, lengths of it stacked, lit by nothing but the lamp in the cage as it passes. */
function rockShaft(length: THREE.BufferGeometry, uLamp: { value: number }, uPass: { value: number }, uCold: { value: number }) {
  const p = length.getAttribute("position"), c = length.getAttribute("color"), n = length.getAttribute("normal"), pos: number[] = [], tint: number[] = [], out: number[] = [];
  for (let k = 0; k < LENGTHS; k++) for (let i = 0; i < p.count; i++) {
    pos.push(p.getX(i), p.getY(i) + k * LENGTH, p.getZ(i));
    tint.push(c.getX(i), c.getY(i), c.getZ(i));
    out.push(n.getX(i), n.getY(i), n.getZ(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 3));
  g.setAttribute("aFace", new THREE.Float32BufferAttribute(out, 3));
  return tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uLamp, uPass, uCold },
    vertexShader: `attribute vec3 aTint; attribute vec3 aFace; uniform float uLamp; varying vec3 vTint; varying vec3 vTo; varying vec3 vFace; varying vec3 vAt;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vTint = aTint; vFace = aFace; vAt = vec3(position.x, w.y, position.z); vTo = vec3(-position.x, uLamp - w.y, -position.z);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float uPass; uniform float uCold; varying vec3 vTint; varying vec3 vTo; varying vec3 vFace; varying vec3 vAt;
      float by(){ vec3 to = vec3(${WALL_LAMP.toFixed(2)} * sign(vAt.x), uPass - 0.35, ${WALL_LAMP.toFixed(2)} * sign(vAt.z)) - vAt; float d = length(to); return (0.35 + 0.65 * abs(dot(normalize(vFace), to / d))) * 5.0 / (0.35 + d * d); }
      void main(){
        float d = length(vTo), k = (0.3 + 0.7 * abs(dot(normalize(vFace), vTo / d))) * 11.0 / (1.6 + d * d);
        gl_FragColor = vec4(vTint * (mix(vec3(1.0, 0.6, 0.3), vec3(0.55, 0.85, 2.1), uCold) * k + vec3(1.0, 0.5, 0.17) * by() + vec3(0.05, 0.045, 0.07)), 1.0);
      }`,
  })), "prop");
}

type Line = { p: THREE.Vector3; s: number }[];

/** Where the cable hangs: drawn tight from one low point of the roof to the next, never through the rock. */
function run(ox: number, hang: (s: number) => [number, number], roof: (x: number, z: number) => number, top: number, low: boolean): Line {
  const count = Math.ceil(CUT_WAY_LENGTH / (low ? 1.4 : 0.9)), line: Line = [];
  for (let i = 0; i <= count; i++) {
    const s = CUT_WAY_LENGTH * i / count, [x, z] = hang(s);
    line.push({ s, p: new THREE.Vector3(ox + x, i === count ? top : roof(x, z), z) });
  }
  for (let k = 0; k < 3; k++) for (let i = 1; i < count; i++) line[i].p.y = Math.min(line[i].p.y, (line[i - 1].p.y + line[i + 1].p.y) / 2 + 0.05);
  return line;
}
function heightAt(line: Line, s: number) {
  const f = s / CUT_WAY_LENGTH * (line.length - 1), i = Math.min(line.length - 2, Math.floor(f));
  return line[i].p.clone().lerp(line[i + 1].p, f - i);
}

/** The cable along the roof and the lanterns on it, in one draw call. A pull lifts it, swings what hangs from it and wakes the lamps as it passes. */
function cable(ox: number, line: Line, shell: CaveShell, lantern: THREE.BufferGeometry, glass: THREE.BufferGeometry, uPull: { value: number }, uBack: { value: number }) {
  const pos: number[] = [], tint: number[] = [], way: number[] = [], light = new THREE.Color(), n = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
  /** `s` metres in, `drop` how far below the cable, `lit` 1 for what burns */
  const tri = (p: THREE.Vector3[], c: THREE.Color[], s: number[], drop: number[], lit: number) => {
    n.crossVectors(e.subVectors(p[1], p[0]), f.subVectors(p[2], p[0])).normalize();
    const face = 0.62 + 0.38 * Math.abs(n.x * 0.5 + n.y * 0.4 + n.z * 0.7);
    p.forEach((v, i) => {
      shell.lightAt(v.x, v.y, v.z, light);
      pos.push(v.x, v.y, v.z);
      tint.push(...(lit ? [1, 0.55, 0.16] : [c[i].r * light.r * face, c[i].g * light.g * face, c[i].b * light.b * face]));
      way.push(s[i], drop[i], lit);
    });
  };
  const count = line.length - 1, white = new THREE.Color(1, 1, 1);
  const corner = (o: { p: THREE.Vector3; s: number }, k: number) => o.p.clone().add(new THREE.Vector3(Math.cos(k * 2.094) * 0.045, Math.sin(k * 2.094) * 0.045, 0));
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
    const [a, b] = [line[i], line[i + 1]], q = [corner(a, k), corner(b, k), corner(b, k + 1), corner(a, k + 1)], c = [ROPE, ROPE, ROPE];
    tri([q[0], q[1], q[2]], c, [a.s, b.s, b.s], [0, 0, 0], 0);
    tri([q[0], q[2], q[3]], c, [a.s, b.s, a.s], [0, 0, 0], 0);
  }
  for (const s of CUT_LANTERNS) {
    const p = heightAt(line, s), up = Math.min(shell.roofAt(p.x - ox, p.z) + 0.2, p.y + 1.6), size = 1.25;
    for (const [g, lit] of [[lantern, 0], [glass, 1]] as const) {
      const v = g.getAttribute("position"), c = g.getAttribute("color");
      for (let i = 0; i < v.count; i += 3) {
        const ps = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(v, i + k)), cs = [0, 1, 2].map((k) => lit ? white : new THREE.Color(c.getX(i + k), c.getY(i + k), c.getZ(i + k)));
        const drops = ps.map((o) => -o.y * size);
        tri(ps.map((o) => o.multiplyScalar(size).add(p)), cs, [s, s, s], drops, lit);
      }
    }
    // the iron it hangs from
    const iron = new THREE.BoxGeometry(0.05, up - p.y, 0.05).translate(p.x, (up + p.y) / 2, p.z).toNonIndexed(), v = iron.getAttribute("position");
    for (let i = 0; i < v.count; i += 3) tri([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(v, i + k)), [IRON, IRON, IRON], [s, s, s], [0, 0, 0], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 3));
  g.setAttribute("aWay", new THREE.Float32BufferAttribute(way, 3));
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uWTime: WATER.uWTime, uPull, uBack },
    vertexShader: `attribute vec3 aTint; attribute vec3 aWay; uniform float uWTime; uniform float uPull; uniform float uBack; varying vec3 vTint; varying float vLit; varying float vFar; varying float vNow; varying float vCold;
      void main(){
        float d = uPull - aWay.x, now = d > 0.0 ? exp(-d * 0.09) : exp(d * 1.2);
        // the answer runs the other way
        float e = aWay.x - uBack, back = e > 0.0 ? exp(-e * 0.09) : exp(e * 1.2);
        vCold = back; if (back > now) { d = e; now = back; }
        vec3 p = position;
        p.y += 0.07 * now * sin(d * 1.7) * (1.0 - step(0.001, aWay.y) * 0.4);
        float swing = aWay.y * (0.05 * sin(uWTime * 1.2 + aWay.x) + 0.42 * now * sin(uWTime * 6.0 + aWay.x));
        p.x += swing; p.z += swing * 0.6;
        vTint = aTint; vLit = aWay.z; vNow = now;
        vec4 v = modelViewMatrix * vec4(p, 1.0); vFar = -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying vec3 vTint; varying float vLit; varying float vFar; varying float vNow; varying float vCold;
      void main(){
        if (vFar < 3.2) discard; // the camera rides near the roof: never a rope across the lens
        vec3 c = vTint * mix(exp(-vFar * 0.03), 1.15 + 2.4 * vNow, vLit);
        c += vLit * vNow * vec3(0.5, 0.4, 0.25);
        gl_FragColor = vec4(mix(c, vec3(0.9, 1.25, 2.1) * (0.6 + 0.9 * vCold), vLit * smoothstep(0.15, 0.6, vCold)), 1.0);
      }`,
  })), "prop");
  mesh.name = "cut-cable";
  return mesh;
}

/** The ring painted round the pit. It fills from the pit outward, amber into red, for as long as the cage is on its way up. */
function ring(ox: number, L: CaveLayout, uFill: { value: number }, uHot: { value: number }, uStruck: { value: number }) {
  const pos: number[] = [], k: number[] = [], index: number[] = [], turns = 48, bands = 4, P = CUT_LIFT;
  for (let j = 0; j <= bands; j++) for (let i = 0; i <= turns; i++) {
    const a = i / turns * Math.PI * 2, r = CUT_RING.pit - 0.3 + (CUT_RING.r - CUT_RING.pit + 0.3) * j / bands, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
    pos.push(ox + x, L.floor(x, z) + 0.07, z);
    k.push(j / bands, a);
    if (j < bands && i < turns) { const n = j * (turns + 1) + i; index.push(n, n + 1, n + turns + 2, n, n + turns + 2, n + turns + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aK", new THREE.Float32BufferAttribute(k, 2));
  g.setIndex(index);
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uFill, uHot, uStruck },
    vertexShader: "attribute vec2 aK; varying vec2 vK; void main(){ vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uFill; uniform float uHot; uniform float uStruck; varying vec2 vK;
      void main(){
        // worn paint at rest: a broken red line that says where not to stand
        float worn = 0.55 + 0.45 * sin(vK.y * 9.0 + sin(vK.y * 23.0) * 1.7), line = smoothstep(0.86, 0.9, vK.x) * smoothstep(1.0, 0.97, vK.x);
        vec3 heat = mix(vec3(1.0, 0.52, 0.1), vec3(1.0, 0.13, 0.05), smoothstep(0.35, 1.0, uFill));
        float on = smoothstep(0.0, 0.1, uFill), fill = step(vK.x, uFill) * 0.42 * uHot + smoothstep(0.08, 0.0, abs(vK.x - uFill)) * 0.4 * on * uHot;
        float a = max(line * mix(0.4 * worn, 0.95, on), fill);
        // struck from beneath: cold light runs out from the pit, holds in the paint, and goes
        float gone = exp(-uStruck * 0.8), edge = vK.x - uStruck * 2.2, wash = step(edge, 0.0) * 0.42 + smoothstep(0.2, 0.0, abs(edge)) * 0.5, cold = min(1.0, gone * 1.6);
        a = max(a, gone * max(wash, line));
        gl_FragColor = vec4(mix(mix(vec3(0.42, 0.09, 0.05), heat, on), vec3(0.42, 0.56, 1.35), cold * step(edge, 0.12)), a);
      }`,
  })), "fx");
  mesh.name = "cut-ring";
  mesh.renderOrder = 3;
  return mesh;
}

/** Dust thrown out from under the cage when it lands, and gone again in two seconds. */
function dust(x: number, y: number, z: number, uDust: { value: number }, puffs: number) {
  const pos: number[] = [], corner: number[] = [], index: number[] = [];
  for (let i = 0; i < puffs; i++) {
    const n = i * 4;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); corner.push(u, v, i / puffs * 6.283 + Math.sin(i * 7.3) * 0.2); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aC", new THREE.Float32BufferAttribute(corner, 3));
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), 5);
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uDust },
    vertexShader: `attribute vec3 aC; uniform float uDust; varying vec2 vC; varying float vA;
      void main(){
        float t = clamp(uDust / 1.8, 0.0, 1.0), out_ = 1.0 - pow(1.0 - t, 3.0);
        vec3 p = position + vec3(cos(aC.z), 0.0, sin(aC.z)) * (1.0 + 1.5 * out_); p.y += 0.5 * out_ * (0.6 + 0.4 * sin(aC.z * 5.0));
        vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += aC.xy * (0.25 + 0.75 * out_);
        vC = aC.xy; vA = 0.34 * (1.0 - t); gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: "varying vec2 vC; varying float vA; void main(){ gl_FragColor = vec4(0.42, 0.34, 0.27, vA * smoothstep(1.0, 0.2, length(vC))); }",
  })), "fx");
  mesh.name = "cut-dust";
  mesh.renderOrder = 5;
  return mesh;
}

/** Grit shaken down round the cage from the roof over the pit, for as long as it takes to fall and settle. */
const SIFT = 2.6;
function sift(x: number, y: number, z: number, top: number, uStruck: { value: number }, grains: number) {
  const pos: number[] = [], corner: number[] = [], index: number[] = [];
  for (let i = 0; i < grains; i++) {
    const n = i * 4, a = i * 2.4, r = 0.95 + 0.85 * ((i * 0.618) % 1);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + Math.cos(a) * r, y + top * (0.72 + 0.28 * ((i * 0.37) % 1)), z + Math.sin(a) * r); corner.push(u, v, (i * 0.7549) % 1); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aC", new THREE.Float32BufferAttribute(corner, 3));
  g.setIndex(index);
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uStruck, uFloor: { value: y + 0.1 } },
    vertexShader: `attribute vec3 aC; uniform float uStruck; uniform float uFloor; varying vec2 vC; varying float vA;
      void main(){
        float t = max(0.0, uStruck - aC.z * 0.7), to = position.y - 2.6 * t * t;
        vec3 p = position; p.y = max(uFloor, to); float down = step(to, uFloor);
        vec4 v = modelViewMatrix * vec4(p, 1.0); float s = 0.011 + 0.017 * aC.z;
        // a streak in the air, a small puff where it lands
        v.xy += aC.xy * mix(vec2(s, s * (1.5 + 7.0 * t)), vec2(0.05 + 0.13 * aC.z), down);
        vC = aC.xy; vA = smoothstep(0.0, 0.08, t) * mix(0.8, 0.22, down) * (1.0 - smoothstep(${(SIFT - 0.9).toFixed(1)}, ${SIFT.toFixed(1)}, uStruck)); gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: "varying vec2 vC; varying float vA; void main(){ gl_FragColor = vec4(0.66, 0.52, 0.41, vA * smoothstep(1.0, 0.3, length(vC))); }",
  })), "fx");
  mesh.name = "cut-sift";
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/** Cold light standing up out of the pit through the cage, so the answer is seen from behind the rocks too, where the floor is not. */
function rise(x: number, y: number, z: number, uStruck: { value: number }) {
  const g = new THREE.CylinderGeometry(1.75, 1.2, 3.4, 20, 1, true).translate(x, y + 1.7, z);
  const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uStruck },
    vertexShader: "varying vec2 vU; varying float vN; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = abs(dot(normalize(normalMatrix * normal), normalize(v.xyz))); gl_Position = projectionMatrix * v; }",
    fragmentShader: `uniform float uStruck; varying vec2 vU; varying float vN;
      void main(){
        // up through the cage in a third of a second, uneven like light between boards, and soft at the sides
        float up = smoothstep(0.0, 0.35, uStruck), gone = exp(-uStruck * 1.5) * (1.0 - smoothstep(${(SIFT - 0.8).toFixed(1)}, ${SIFT.toFixed(1)}, uStruck));
        float bars = 0.75 + 0.25 * sin(vU.x * 88.0 + sin(vU.x * 31.0) * 2.0);
        gl_FragColor = vec4(vec3(0.3, 0.44, 1.1) * bars * pow(max(0.0, 1.0 - vU.y / max(0.05, up)), 1.4) * smoothstep(0.0, 0.6, vN) * gone * 0.75, 1.0);
      }`,
  })), "fx");
  mesh.name = "cut-rise";
  mesh.visible = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** What is painted on the boards: the way on, and the shift's tally. */
function lettering(ox: number, L: CaveLayout, shell: CaveShell, onward: boolean, heard: boolean, sent: boolean) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 1024;
  const g = c.getContext("2d")!, map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const paint = (onward: boolean, heard: boolean, sent: boolean) => {
    g.clearRect(0, 0, 1024, 1024);
    const word = (t: string, x: number, y: number, size: number, a = 0.92) => { g.fillStyle = `rgba(236,220,186,${a})`; g.font = `700 ${size}px Georgia, "Times New Roman", serif`; g.fillText(t, x, y); };
    g.textAlign = "center"; g.textBaseline = "middle";
    word("LANTERNVEIN", 512, 68, 122, 1);
    word("LIFT", 430, 256, 214, 1);
    // the arrow: straight on
    g.strokeStyle = "rgba(236,220,186,0.92)"; g.lineCap = "round"; g.lineWidth = 26;
    g.beginPath(); g.moveTo(790, 336); g.lineTo(790, 176); g.moveTo(728, 236); g.lineTo(790, 170); g.lineTo(852, 236); g.stroke();
    // the tally: eighteen in fives, and one more, lower and not in the same hand
    word("LANTERNVEIN  \u00b7  FAR LANDING", 512, 448, 56);
    word("MEN DOWN", 512, 520, 52, 0.8);
    g.lineWidth = 11;
    const stroke = (x: number, y: number, h: number, lean: number) => { g.beginPath(); g.moveTo(x - lean, y - h / 2); g.lineTo(x + lean, y + h / 2); g.stroke(); };
    for (let i = 0, x = 176; i < 18; i++) {
      if (i % 5 === 4) { g.beginPath(); g.moveTo(x - 4 * 36 - 14, 676); g.lineTo(x - 22, 584); g.stroke(); x += 34; }
      else { stroke(x, 630, 100, Math.sin(i * 5.1) * 5); x += 36; }
    }
    g.strokeStyle = "rgba(226,120,84,0.95)"; g.lineWidth = 9;
    stroke(150, 780, 124, 15);
    if (onward) {
      // your own hand, in fresh chalk: whiter than the paint, and gone over twice
      const chalk = (t: string, x: number, y: number, size: number) => { g.fillStyle = g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.font = `700 ${size}px Georgia, "Times New Roman", serif`; g.fillText(t, x, y, 800); g.strokeText(t, x, y, 800); };
      if (heard) {
        // rubbed small to make room: the new line is the big one
        chalk("ONE STOOD CLEAR", 590, 712, 42);
        chalk(sent ? "19 TINS FOR 18 MEN" : "3 KNOCKS CAME BACK", 590, 776, 66);
        chalk(sent ? "SENT EAST: LANTERNVEIN" : "EAST: LANTERNVEIN", 530, 848, 56);
        g.lineCap = "round"; g.lineWidth = 12;
        g.beginPath(); g.moveTo(862, 846); g.lineTo(956, 846); g.moveTo(928, 822); g.lineTo(956, 846); g.lineTo(928, 870); g.stroke();
      } else {
        chalk("ONE STOOD CLEAR", 590, 736, 74);
        chalk("LAMPS OUT, THEN EAST", 590, 824, 62);
      }
    }
    map.needsUpdate = true;
  };
  paint(onward, heard, sent);
  const pos: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], light = new THREE.Color(), v = new THREE.Vector3();
  const board = (at: { x: number; z: number; yaw: number }, w: number, h: number, y: number, out: number, lean: number, v0: number, v1: number) => {
    const n = pos.length / 3, turn = new THREE.Matrix4().makeRotationY(at.yaw), tilt = new THREE.Matrix4().makeRotationX(lean);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(a * w / 2, b * h / 2, out).applyMatrix4(tilt);
      v.y += y;
      v.applyMatrix4(turn);
      const p: [number, number, number] = [ox + at.x + v.x, L.floor(at.x, at.z) + v.y, at.z + v.z];
      shell.lightAt(...p, light);
      pos.push(...p); uv.push((a + 1) / 2, b > 0 ? 1 - v0 : 1 - v1); col.push(light.r * 0.7 + 0.35, light.g * 0.7 + 0.33, light.b * 0.7 + 0.3);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const s of CUT_SIGNS) board(s, 1.5, 0.6, 1.58, 0.1, 0, 0, 0.375);
  board(CUT_TALLY, 1.46, 0.82, 0.96, 0.012, -0.16, 0.39, 0.86);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  const mesh = tag(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), "prop");
  mesh.name = "cut-lettering";
  return { mesh, paint };
}

/** The lanterns on the floor, cold or burning, in one draw call; and the light they throw, in another that is only drawn once they are lit. */
function floorLamps(ox: number, L: CaveLayout, shell: CaveShell, lantern: THREE.BufferGeometry, glass: THREE.BufferGeometry, uLit: { value: number }, uBeat: { value: number }, uBack: { value: number }) {
  const PRINT = 0.15;
  const pos: number[] = [], tint: number[] = [], way: number[] = [], light = new THREE.Color(), v = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
  const gp: number[] = [], gc: number[] = [], gw: number[] = [], index: number[] = [];
  [...CUT_LAMPS, { ...CUT_LAST, out: LAST }].forEach((l, i) => {
    const SIZE = l.out === LAST ? 0.95 : 1.35;
    const y = L.floor(l.x, l.z), turn = new THREE.Matrix4().makeRotationY(i * 1.9).scale(new THREE.Vector3(SIZE, SIZE, SIZE)).setPosition(ox + l.x, y - 0.02, l.z);
    shell.lightAt(ox + l.x, y + 0.3, l.z, light);
    for (const [g, lit] of [[lantern, 0], [glass, 1]] as const) {
      const p = g.getAttribute("position"), c = g.getAttribute("color");
      for (let k = 0; k < p.count; k += 3) {
        const q = [0, 1, 2].map((o) => new THREE.Vector3().fromBufferAttribute(p, k + o).applyMatrix4(turn));
        n.crossVectors(e.subVectors(q[1], q[0]), f.subVectors(q[2], q[0])).normalize();
        const face = 0.62 + 0.38 * Math.abs(n.x * 0.5 + n.y * 0.4 + n.z * 0.7);
        q.forEach((o, j) => { pos.push(o.x, o.y, o.z); tint.push(c.getX(k + j) * light.r * face, c.getY(k + j) * light.g * face, c.getZ(k + j) * light.b * face); way.push(l.out, lit); });
      }
    }
    // a pool on the floor, laid to its slope, and a halo that turns to face you
    for (const halo of [0, 1]) {
      const m = gp.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const r = 2.1, x = l.x + a * r * (1 - halo), z = l.z + b * r * (1 - halo);
        v.set(ox + x, halo ? y + 0.2 * SIZE : (L.inside(x, z) ? L.floor(x, z) : y) + 0.06, z);
        gp.push(v.x, v.y, v.z); gc.push(a, b); gw.push(l.out, halo);
      }
      index.push(m, m + 1, m + 2, m, m + 2, m + 3);
    }
  });
  // the prints, lit by whichever lamp is nearest, and by the beat as it goes by them
  for (const s of CUT_PRINTS) {
    const m = gp.length / 3, c = Math.cos(s.yaw), n = Math.sin(s.yaw), near = Math.min(...[...CUT_LAMPS, CUT_LAST].map((l) => Math.hypot(l.x - s.x, l.z - s.z)));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = s.x + (n * b - c * a) * PRINT, z = s.z + (c * b + n * a) * PRINT;
      gp.push(ox + x, L.floor(x, z) + 0.07, z); gc.push(a, b); gw.push(s.out, -1.3 / (1 + near * near * 0.12));
    }
    index.push(m, m + 1, m + 2, m, m + 2, m + 3);
  }
  const uniforms = { uWTime: WATER.uWTime, uLit, uBeat, uBack };
  const burn = `uniform float uWTime; uniform float uLit; uniform float uBeat;
      float burn(float at){ float d = uBeat - at, k = d > 0.0 ? exp(-d * 0.28) : exp(d * 1.4), on = smoothstep(0.0, 2.5, uLit - at);
        return on * (0.8 + 0.07 * sin(uWTime * 9.0 + at * 3.1) + 0.75 * k); }
      // the answer from the far end goes out along them too, cold, and reaches the small one last
      uniform float uBack;
      float cold(float at){ float d = ${CUT_WAY_LENGTH.toFixed(2)} - uBack - min(at, ${(CUT_WAY_LENGTH + 2).toFixed(2)}); return smoothstep(0.0, 1.0, uLit - at) * (d > 0.0 ? exp(-d * 0.055) : exp(d * 1.4)); }`;
  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 3));
  body.setAttribute("aWay", new THREE.Float32BufferAttribute(way, 2));
  const stand = tag(new THREE.Mesh(body, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: `attribute vec3 aTint; attribute vec2 aWay; varying vec3 vC; varying float vFar; ${burn}
      void main(){
        float b = burn(aWay.x), c = cold(aWay.x);
        vC = mix(aTint * (1.0 + 1.2 * b), mix(aTint * 0.12 + vec3(0.012, 0.011, 0.012), mix(vec3(1.0, 0.62, 0.22) * (0.9 + 1.5 * b), vec3(0.75, 1.05, 2.0) * (1.1 + 0.6 * c), smoothstep(0.1, 0.5, c)), min(1.0, b * 1.4)), aWay.y);
        vec4 v = modelViewMatrix * vec4(position, 1.0); vFar = -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: "varying vec3 vC; varying float vFar; void main(){ gl_FragColor = vec4(vC * exp(-vFar * 0.02), 1.0); }",
  })), "prop");
  stand.name = "cut-lamps";
  const pools = new THREE.BufferGeometry();
  pools.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3));
  pools.setAttribute("aC", new THREE.Float32BufferAttribute(gc, 2));
  pools.setAttribute("aWay", new THREE.Float32BufferAttribute(gw, 2));
  pools.setIndex(index);
  const glow = tag(new THREE.Mesh(pools, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms,
    vertexShader: `attribute vec2 aC; attribute vec2 aWay; varying vec2 vC; varying float vB; varying float vPrint; varying float vCold; ${burn}
      void main(){
        vCold = cold(aWay.x); vC = aC; vPrint = step(aWay.y, -0.001); vB = burn(aWay.x) * mix(mix(0.62, 0.8, aWay.y), -aWay.y, vPrint);
        vec4 v = modelViewMatrix * vec4(position, 1.0); v.xy += aC * 0.95 * max(0.0, aWay.y);
        vB *= exp(v.z * 0.02); gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying vec2 vC; varying float vB; varying float vPrint; varying float vCold;
      float dab(vec2 at, vec2 r){ return smoothstep(1.0, 0.7, length((vC - at) / r)); }
      void main(){
        float k = max(0.0, 1.0 - length(vC)), paw = max(dab(vec2(0.0, -0.38), vec2(0.5, 0.42)), max(max(dab(vec2(-0.66, 0.12), vec2(0.2, 0.3)), dab(vec2(0.66, 0.12), vec2(0.2, 0.3))), max(dab(vec2(-0.25, 0.55), vec2(0.21, 0.34)), dab(vec2(0.25, 0.55), vec2(0.21, 0.34)))));
        gl_FragColor = vec4(mix(mix(vec3(1.0, 0.56, 0.2), vec3(0.34, 0.5, 1.25) * (1.0 + 0.5 * vCold), smoothstep(0.1, 0.5, vCold)) * k * k, mix(vec3(0.42, 0.27, 0.15), vec3(0.2, 0.3, 0.7), smoothstep(0.1, 0.5, vCold)) * paw, vPrint) * vB, 1.0);
      }`,
  })), "fx");
  glow.name = "cut-lamplight";
  glow.renderOrder = 2;
  return { stand, glow };
}
