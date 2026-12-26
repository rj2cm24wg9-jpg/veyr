import * as THREE from "three";
import type { ItemDef } from "../data/items.ts";
import { CAST, PEOPLE, personOf, type PersonId } from "../cast.ts";
import { lookToHuman, type Look } from "../look.ts";
import { suitCode } from "../play/wardrobe.ts";
import { weaponModel } from "../play/weapons.ts";
import { loadModel } from "./models.ts";
import { meshy18Url, resolveMeshy18Held } from "./meshy18.ts";
import type { OwnHand, Stance } from "./people-skin.ts";
import { dress, missed, rest, soFar, tried, type Dressed } from "./people.ts";
import { buildRealisticHuman, poseHuman, Poser, type Rig } from "./rig.ts";
import { dotTex, flagstoneTex, glowTex, reliefTex, shaftTex, stoneTex } from "./textures.ts";
import { resolveWeapons01Held, weapons01Url } from "./weapons01.ts";

/**
 * The great hall where people are chosen: a small scene of its own, drawn instead of the world on the creation and selection
 * screens. The five stand on a dais between two fires, built by the same code that puts them in the world (engine/people.ts);
 * the one chosen steps forward and the camera goes to them. A saved character stands there alone, in their own gear.
 */
type Quality = "low" | "medium" | "high";
type Free = [left: number, top: number, right: number, bottom: number];

const FOV = 28, HALF = Math.tan((FOV * Math.PI) / 360);
/** between one person and the next, and how far the chosen one steps out, metres */
const GAP = 1.02, STEP = 0.62;
const EMBER = new THREE.Color(1, 0.47, 0.16), DUSK = new THREE.Color(0.42, 0.44, 0.95);

/** How each of them stands when nothing is asked of them (people-skin.ts). */
const RIGHT = (h: OwnHand): OwnHand => ({ ...h, at: [-h.at[0], h.at[1], h.at[2]], elbow: [-h.elbow[0], h.elbow[1], h.elbow[2]], fingers: [-h.fingers[0], h.fingers[1], h.fingers[2]], back: [-h.back[0], h.back[1], h.back[2]] });
/** a thumb hooked over the belt, the fingers hanging before it */
const BELT: OwnHand = { at: [0.2, 0.075, 0.135], elbow: [1, 0, -0.45], fingers: [-0.45, -0.85, 0.12], back: [0.25, 0.1, 1], shut: 0.35 };
const HIP: OwnHand = { at: [0.235, 0.085, 0.015], elbow: [1, 0.1, -0.25], fingers: [-0.2, -0.45, 0.85], back: [1, 0.25, 0.25], shut: 0.25 };
const STANCE: Record<PersonId, Stance> = {
  hallam: { chest: [-0.05, 0, 0], head: [0.03, 0, 0], feet: [[0.17, 0.02, 0.32], [-0.17, 0, 0.32]], hands: [BELT, RIGHT(BELT)] },
  edric: { hips: [0, -0.12, 0.05], chest: [0.02, 0.1, -0.06], head: [0, 0.06, 0.03], feet: [[0.17, 0.16, 0.5], [-0.11, -0.03, 0.25]], hands: [null, RIGHT(BELT)] },
  aldric: { chest: [0.03, 0, 0], head: [-0.03, 0, 0], feet: [[0.18, 0.03, 0.38], [-0.18, 0.01, 0.38]], hands: [
    { at: [0.075, 0.0, 0.2], elbow: [1, -0.1, -0.35], fingers: [-0.85, -0.5, 0.05], back: [0.1, 0.1, 1], shut: 0.3 },
    { at: [-0.075, 0.02, 0.235], elbow: [-1, -0.1, -0.35], fingers: [0.85, -0.5, -0.05], back: [-0.1, 0.1, 1], shut: 0.45 },
  ] },
  corin: { hips: [0, 0.14, -0.05], chest: [0, -0.1, 0.06], head: [-0.02, -0.06, -0.05], feet: [[0.1, -0.02, 0.2], [-0.18, 0.14, 0.45]] },
  isolde: { hips: [0, 0.08, 0.05], chest: [-0.04, -0.06, -0.06], head: [-0.03, 0, 0.03], feet: [[0.17, 0.1, 0.45], [-0.1, -0.02, 0.2]], hands: [HIP, null] },
};

type Person = {
  who: PersonId; home: THREE.Vector3; group: THREE.Group;
  /** what they should look like; by name: what was last asked for, what that has all come of, and what whoever stands here is there for; in the full version or the light one */
  look: Look; want: string; has: string; shows: string; full: boolean;
  rig: Rig | null; poser: Poser | null; skin: Dressed | null;
  /** turned by hand, radians; how far forward, 0..1; walking there, 0..1; stride */
  yaw: number; out: number; pace: number; phase: number;
  shown: number; clock: number;
  /** seconds the last one has stood here for somebody else, whose file is on its way */
  late: number;
};

const ease = (now: number, to: number, dt: number, speed: number) => now + (to - now) * (1 - Math.exp(-dt * speed));
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Hall {
  private renderer: THREE.WebGLRenderer;
  private tier: () => Quality;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40);
  private people: Person[];
  private visitor: Person;
  private front: Person;
  private ours: { dispose(): void }[] = [];
  private haze = new THREE.Fog(0x0d0a10, 6.5, 12.5);
  private art: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private flames: THREE.ShaderMaterial;
  private embers: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private shafts: THREE.Mesh;
  private pool: THREE.SpotLight;
  private fires: THREE.PointLight[] = [];
  private feet: THREE.InstancedMesh;
  private t = 0;
  private lit = 0;
  private zoom = 0;
  private free: Free = [0, 0, 1, 1];
  /** where the camera is now: across, height, depth, how tall the framed slice is, and the middle of the open part of the window */
  private eye: { x: number; y: number; z: number; tall: number; cx: number; cy: number } | null = null;
  private over = false;
  private queue = 0;
  /** less motion asked for: the camera neither sways nor glides */
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(renderer: THREE.WebGLRenderer, tier: () => Quality) {
    this.renderer = renderer;
    this.tier = tier;
    const { scene } = this, low = tier() === "low", keep = <T extends { dispose(): void }>(o: T) => (this.ours.push(o), o);
    scene.fog = this.haze;

    const person = (who: PersonId, x: number, z: number): Person => {
      const group = new THREE.Group();
      scene.add(group);
      return { who, home: new THREE.Vector3(x, 0, z), group, look: { ...CAST[who] } as Look, want: "", has: "", shows: "", full: false, rig: null, poser: null, skin: null, yaw: 0, out: 0, pace: 0, phase: 0, shown: 0, clock: x * 3.7 + 9, late: 0 };
    };
    this.people = PEOPLE.map((who, i) => person(who, (i - 2) * GAP, -0.16 * (i - 2) ** 2));
    this.visitor = person("hallam", 0, 0.2);
    this.front = this.people[0];

    // the painted hall behind them: soft, as something far behind a face is, with its fires alive
    const map = keep(new THREE.TextureLoader().load("/art/zone-keep.webp"));
    map.colorSpace = THREE.SRGBColorSpace;
    this.art = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, soft: { value: 2 }, fade: { value: 0 }, fire: { value: 1 } },
      vertexShader: "varying vec2 at; varying float high; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = uv; high = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `
        uniform sampler2D map; uniform float soft, fade, fire; varying vec2 at; varying float high;
        void main() {
          vec3 c = vec3(0.0);
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 12.0);
            c += textureLod(map, at + vec2(cos(a), sin(a) * 2.333) * r * soft / 1260.0, log2(1.0 + soft * 0.45)).rgb;
          }
          c /= 12.0;
          c += max(0.0, c.r - c.b * 1.5) * vec3(1.5, 0.75, 0.3) * fire;
          c *= smoothstep(-0.35, 2.1, high) * 1.15;
          gl_FragColor = vec4(c * fade, 1.0);
          #include <colorspace_fragment>
        }`,
      depthWrite: false,
    })));
    this.art.renderOrder = -2;
    this.art.frustumCulled = false;
    scene.add(this.art);

    // flagstones, and a round dais with an inlaid brass ring
    const flags = flagstoneTex(), relief = reliefTex(flags, { depth: 2.2 });
    const tiled = (n: number) => { const t = flags.clone(), b = relief?.clone() ?? null; for (const x of [t, b]) if (x) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(n, n); keep(x); } return { map: t, normalMap: b }; };
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ ...tiled(1), color: 0x2f2b2a, roughness: 0.5, metalness: 0 })));
    (floor.material.map!.repeat.set(10.6, 10.6), floor.material.normalMap?.repeat.set(10.6, 10.6));
    floor.position.set(0, -0.16, 4.5);
    const dais = new THREE.Mesh(keep(new THREE.CylinderGeometry(3.25, 3.36, 0.16, 72, 1)), [
      keep(new THREE.MeshStandardMaterial({ map: stoneTex("dark"), color: 0x8a7f74, roughness: 0.7 })),
      keep(new THREE.MeshStandardMaterial({ ...tiled(4), color: 0x57504a, roughness: 0.42 })),
    ]);
    dais.position.set(0, -0.08, -0.35);
    const brass = keep(new THREE.MeshStandardMaterial({ color: 0xb5843c, roughness: 0.34, metalness: 1 }));
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(2.86, 2.93, 96).rotateX(-Math.PI / 2)), brass);
    ring.position.set(0, 0.002, -0.35);
    for (const m of [floor, dais, ring]) { m.receiveShadow = true; scene.add(m); }

    // two iron fire bowls on stone feet
    const iron = keep(new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.55, metalness: 0.85 })), stone = keep(new THREE.MeshStandardMaterial({ map: stoneTex("dark"), color: 0xb9aa98, roughness: 0.85 }));
    const bowl = keep(new THREE.LatheGeometry([[0.05, -0.12], [0.2, -0.1], [0.36, 0.02], [0.43, 0.15], [0.47, 0.16], [0.46, 0.19], [0.4, 0.18], [0.32, 0.08], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 24));
    const foot = keep(new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.34, 0.12], [0.24, 0.2], [0.2, 0.3], [0.2, 0.82], [0.27, 0.92], [0.27, 1], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 8));
    const coals = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.75, 0.12), fog: false })), bed = keep(new THREE.CircleGeometry(0.36, 20).rotateX(-Math.PI / 2));
    const at = [new THREE.Vector3(-3.02, 0, -1.55), new THREE.Vector3(3.02, 0, -1.55)];
    for (const p of at) {
      const b = new THREE.Mesh(bowl, iron), f = new THREE.Mesh(foot, stone), c = new THREE.Mesh(bed, coals);
      f.position.copy(p).y = -0.16;
      b.position.copy(p).y = 0.96;
      c.position.copy(p).y = 1.06;
      scene.add(b, f, c);
      const light = new THREE.PointLight(EMBER, 9, 7.5, 1.7);
      light.position.copy(p).add(_v.set(0, 1.62, 0.15));
      this.fires.push(light);
      scene.add(light);
    }
    this.flames = keep(new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, fade: { value: 0 } },
      vertexShader: `
        attribute vec3 seat; varying vec2 at; varying float seed;
        void main() {
          at = uv; seed = seat.x;
          vec4 p = viewMatrix * vec4(seat, 1.0);
          p.xy += vec2(position.x, position.y);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform float t, fade; varying vec2 at; varying float seed;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vec2(at.x * 2.0 - 1.0, at.y);
          float up = t * 1.9 + seed * 7.0, rough = n(vec2(p.x * 3.2 + seed, p.y * 3.4 - up)) * 0.65 + n(vec2(p.x * 7.0, p.y * 7.5 - up * 1.7)) * 0.35;
          p.x += (rough - 0.5) * 0.75 * p.y;
          float body = 1.0 - abs(p.x) / (0.62 * pow(max(0.0, 1.0 - p.y), 0.75) + 0.02);
          float k = smoothstep(0.0, 0.75, body - (0.72 - rough) * (0.25 + p.y * 1.5)) * smoothstep(0.0, 0.08, p.y);
          vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.72, 0.28), smoothstep(0.25, 0.95, k * (1.15 - p.y)));
          gl_FragColor = vec4(c * k * 1.7 * fade, k);
          #include <colorspace_fragment>
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const quads = keep(new THREE.BufferGeometry()), xyz: number[] = [], uv: number[] = [], seat: number[] = [], ix: number[] = [];
    at.forEach((p, i) => {
      for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { xyz.push(x * 0.44, y * 1.02, 0); uv.push(x / 2 + 0.5, y); seat.push(p.x, 1.05, p.z); }
      ix.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
    });
    quads.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3)).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)).setAttribute("seat", new THREE.Float32BufferAttribute(seat, 3)).setIndex(ix);
    const flames = new THREE.Mesh(quads, this.flames);
    flames.frustumCulled = false;
    flames.renderOrder = 3;
    scene.add(flames);

    // sparks going up, and cool light through the high windows
    const many = low ? 22 : 60, dust = keep(new THREE.BufferGeometry()), start = new Float32Array(many * 3), tone = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) {
      start.set([((i * 0.618) % 1) * 8 - 4, ((i * 0.381) % 1) * 3.4, ((i * 0.724) % 1) * 4.2 - 2.8], i * 3);
      (i % 3 ? EMBER : DUSK).toArray(tone, i * 3);
    }
    dust.setAttribute("position", new THREE.BufferAttribute(start, 3)).setAttribute("color", new THREE.BufferAttribute(tone, 3));
    this.embers = new THREE.Points(dust, keep(new THREE.PointsMaterial({ map: dotTex(), size: 0.026, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75 })));
    this.embers.frustumCulled = false;
    scene.add(this.embers);
    this.shafts = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 7.5)), keep(new THREE.MeshBasicMaterial({ map: shaftTex(), color: DUSK, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    for (const [x, z, k] of [[1.1, -2.6, 1], [2.5, -3.2, 1.35]]) { const s = this.shafts.clone(); s.position.set(x, 2.5, z); s.rotation.z = -0.5; s.scale.x = k; s.visible = !low; scene.add(s); }

    // warm from the front, cool from behind and above; the pool of light follows whoever is chosen
    this.pool = new THREE.SpotLight(0xffcb94, 37, 11, 0.24, 0.85, 1.6);
    this.pool.castShadow = !low;
    this.pool.shadow.mapSize.setScalar(tier() === "high" ? 2048 : 1024);
    this.pool.shadow.radius = 3;
    this.pool.shadow.bias = -0.0004;
    this.pool.shadow.normalBias = 0.015;
    this.pool.shadow.camera.near = 1.5;
    this.pool.shadow.camera.far = 9;
    const back = new THREE.DirectionalLight(DUSK, 2.6), fill = new THREE.DirectionalLight(0xffb878, 0.34);
    back.position.set(2.6, 3.8, -4);
    fill.position.set(-3, 2.4, 5);
    scene.add(this.pool, this.pool.target, back, fill, new THREE.HemisphereLight(0x595e8c, 0x2c1f18, 0.62));

    // what polished steel sees: two fires, tall violet windows, a dark room
    const room = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1), lamps: THREE.MeshBasicMaterial[] = [];
    const lamp = (r: number, g: number, b: number, x: number, y: number, z: number, w: number, h: number, d: number, side: THREE.Side = THREE.FrontSide) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side }); lamps.push(m); const o = new THREE.Mesh(box, m); o.position.set(x, y, z); o.scale.set(w, h, d); room.add(o); };
    lamp(0.055, 0.05, 0.07, 0, 2, 0, 16, 9, 16, THREE.BackSide);
    lamp(0.16, 0.12, 0.09, 0, -2.3, 0, 16, 0.4, 16);
    lamp(22, 9, 2.6, -5, 1.2, -3, 1.3, 1.8, 1.3);
    lamp(22, 9, 2.6, 5, 1.2, -3, 1.3, 1.8, 1.3);
    lamp(9, 6.2, 3.8, -4.5, 3.6, 6.5, 2.4, 2.4, 0.4);
    for (const x of [-3.4, 0, 3.4]) lamp(1.5, 1.7, 3.6, x, 3.6, -7.4, 1.1, 4.2, 0.3);
    lamp(1.2, 1.35, 2.6, 7.4, 3.4, 2, 0.3, 4, 1.2);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = keep(pmrem.fromScene(room, 0.03)).texture;
    scene.environmentIntensity = 0.62;
    pmrem.dispose();
    box.dispose();
    for (const m of lamps) m.dispose();

    // soft darkness where feet meet stone
    this.feet = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x000000, transparent: true, opacity: 0.72, depthWrite: false, fog: false })), 6);
    this.feet.frustumCulled = false;
    this.feet.renderOrder = 1;
    scene.add(this.feet);
  }

  /** The five, with the person this look describes in front and wearing its colours. */
  cast(look: Look) {
    const p = this.people.find((x) => x.who === personOf(look))!;
    this.visitor.group.visible = false;
    for (const x of this.people) x.group.visible = true;
    if (p !== this.front) this.front.yaw %= Math.PI * 2;
    this.front = p;
    p.look = { ...look };
    void this.gather(p);
  }

  /** The others wait their turn, so the one looked at is never behind them in the queue; a new choice starts a new queue. */
  private async gather(p: Person) {
    const queue = ++this.queue, on = () => queue === this.queue && !this.over;
    await this.bring(p, [], p.full);
    for (const x of this.people) if (x !== p && on()) await this.ask(x, [], false);
    if (this.tier() !== "low") for (const x of this.people) if (!x.full && on()) await this.ask(x, [], true);
  }

  /** Send for someone, and wait only until the host has answered: a file it keeps back holds up nobody else, `put` sees to it. */
  private ask(p: Person, worn: ItemDef[], full: boolean) {
    void this.put(p, worn, full);
    return tried(p.look, suitCode(worn), !full);
  }

  /** One saved character, alone and in what they wear. */
  guest(look: Look, worn: ItemDef[]) {
    const p = this.visitor, known = p.full && p.skin?.who === personOf(look);
    for (const x of this.people) x.group.visible = false;
    p.group.visible = true;
    p.yaw = p.late = 0;
    p.who = personOf(look);
    p.look = { ...look };
    this.front = p;
    this.queue++;
    void this.bring(p, worn, known);
  }

  /** The one looked at. The light version comes sooner and stands in until the full one is there, unless that is `known` already. */
  private async bring(p: Person, worn: ItemDef[], known: boolean) {
    if (!known) {
      const first = this.ask(p, worn, false), want = p.want;
      await first;
      if (p.want !== want || this.over) return;   // something else was asked of them meanwhile
    }
    await this.ask(p, worn, true);
  }

  /** Bring a person to what they should look like. Nothing changes on screen until it is all there, unless it takes long (`draw`). */
  private async put(p: Person, worn: ItemDef[], full: boolean) {
    const look = p.look, code = suitCode(worn), held = worn.filter((w) => w.kind === "weapon" || w.moveset === "shield").map((w) => w.id).join(), key = JSON.stringify([look, code, held]);
    // the light version is of no use once the full one is here
    const has = () => p.has === key && (p.full || !full), still = () => p.want === key && !has() && !this.over;
    p.want = key;
    if (has()) return;
    const stand = (rig: Rig, skin: Dressed | null) => {
      const swap = p.skin && p.rig;
      this.drop(p);
      p.rig = rig;
      p.shows = key;
      p.poser = new Poser(rig);
      p.group.add(rig.group);
      if (!swap) p.shown = 0;
      if (!skin) return;
      p.skin = skin;
      p.full = full;
      if (skin.code === code) p.has = key;
      skin.stance = STANCE[p.who];
      for (let i = 0; i < 30; i++) this.pose(p, 0.05);
      if (worn.length) this.arm(p, worn, () => p.rig === rig && !this.over);
    };
    const human = () => buildRealisticHuman(lookToHuman(look));
    const wear = async (what: string) => {
      const rig = human(), skin = await dress(rig, look, what, !full, still);
      if (skin) stand(rig, skin); else rig.mesh.geometry.dispose();
    };
    // where a file is long in coming, or does not come at all, they stand here in what has come, or else the plain body does
    const makeDo = async () => {
      if (!still() || (p.skin && p.shows === key)) return;
      const some = soFar(look, code, !full);
      if (some) await wear(some); else if (p.shows !== key) stand(human(), null);
    };
    // the files are asked for first: nobody can miss what nobody has asked for
    const coming = wear(code);
    void missed(look, code, !full).then(makeDo);
    // a file that was refused is asked for again the next time they are looked at
    await coming.catch(makeDo);
  }

  private arm(p: Person, worn: ItemDef[], still: () => boolean) {
    const rig = p.rig!, weapon = worn.find((w) => w.kind === "weapon"), shield = worn.find((w) => w.moveset === "shield");
    const add = (to: THREE.Object3D, plain: THREE.Object3D, url: string | null, make: (scene: THREE.Object3D) => THREE.Object3D) => {
      to.add(plain);
      if (url) void loadModel(url).then((tpl) => { if (!still() || plain.parent !== to) return; to.remove(plain); to.add(make(tpl.scene.clone(true))); }, () => {});
    };
    if (weapon) {
      const h = resolveWeapons01Held(weapon);
      add(rig.sockets[h?.hand === "L" ? "gripL" : "gripR"], weaponModel(weapon.id), h && weapons01Url(h.file), (m) => { m.rotation.set(...h!.fit.rot); m.scale.setScalar(h!.fit.scale); m.position.set(...h!.fit.at); return new THREE.Group().add(m); });
    }
    if (shield) {
      const arm = new THREE.Group(), h = resolveMeshy18Held({ id: shield.id, family: shield.family ?? "", moveset: shield.moveset ?? "" });
      arm.rotation.set(0, Math.PI / 2, 0);
      arm.position.set(0.06, 0.05, -0.1);
      (p.skin!.holder("foreL") ?? rig.bones.foreL).add(arm);
      add(arm, weaponModel(shield.id === "arm_stump_shield" ? "shield" : shield.id), h && meshy18Url(`${h.key}.glb`), (m) => { m.scale.setScalar(0.7); m.position.y = -0.28; return new THREE.Group().add(m); });
    }
  }

  private drop(p: Person) {
    p.skin?.dispose();
    p.rig?.group.removeFromParent();
    p.rig?.mesh.geometry.dispose();
    p.skin = p.rig = p.poser = null;
    p.has = p.shows = "";
  }

  private pose(p: Person, dt: number) {
    const { rig, poser, skin } = p;
    if (!rig || !poser) return;
    p.clock += dt;
    const armed = rig.sockets.gripR.children.length > 0, bow = rig.sockets.gripL.children.length > 0;
    poseHuman(poser, { t: p.clock, move: p.pace * 0.62, phase: p.phase, action: "none", at: 0, block: false, armed, style: bow ? "bow" : undefined }, dt);
    skin?.sync();
  }

  /** The one in front, turned by hand. */
  turn(dx: number) { this.front.yaw += dx; }

  /** test hook: who is in front, and how far round they have been turned (radians) */
  shown() { return { who: this.front.who, turned: this.front.yaw }; }

  /** `zoom` 0 the whole figure, 1 the face; `free` the part of the window that no panel covers. */
  view(zoom: number, free: Free) {
    this.zoom = THREE.MathUtils.clamp(zoom, 0, 1);
    this.free = free;
  }

  /** Which of the five stands at this point of the window. */
  at(x: number, y: number): PersonId | null {
    if (this.front === this.visitor) return null;
    const box = this.renderer.domElement.getBoundingClientRect(), u = ((x - box.left) / box.width) * 2 - 1, v = 1 - ((y - box.top) / box.height) * 2;
    let best: Person | null = null, near = Infinity;
    for (const p of this.people) {
      const top = _v.copy(p.group.position).setY(1.9).project(this.camera).y, foot = _w.copy(p.group.position).setY(-0.03).project(this.camera), depth = this.camera.position.distanceTo(p.group.position);
      const half = 0.36 / (depth * HALF * this.camera.aspect);
      if (Math.abs(u - foot.x) < half && v < top && v > foot.y && depth < near) { best = p; near = depth; }
    }
    return best?.who ?? null;
  }

  draw(dt: number, width: number, height: number) {
    const { renderer, scene, camera, front } = this, step = Math.min(dt, 0.1);
    this.t += step;
    if (front.skin && front.skin.who !== front.who && (front.late += step) > 0.6) this.drop(front);
    const t = this.t, ready = !!front.rig;
    this.lit = ease(this.lit, ready || t > 2.5 ? 1 : 0.35, step, 2.6);

    // the chosen one walks out to the front of the dais, the last one back into line
    this.people.concat(this.visitor).forEach((p, i) => {
      const to = p === front && p !== this.visitor ? 1 : 0, left = to - p.out, move = Math.sign(left) * Math.min(Math.abs(left), step * 1.35);
      p.out += move;
      p.pace = ease(p.pace, Math.min(1, Math.abs(left) * 3.2), step, 9);
      p.phase += (move * STEP * 2 * Math.PI) / 0.95;
      if (p !== front) p.yaw = ease(p.yaw, 0, step, 5);
      const shift = p.out * p.out * (3 - 2 * p.out);
      p.group.position.copy(p.home).setZ(p.home.z + shift * (STEP - p.home.z));
      const seen = this.eye ? Math.atan2(this.eye.x - p.group.position.x, 6.5) : 0;
      p.group.rotation.y = seen * 0.8 + p.yaw;
      p.shown = p.rig ? ease(p.shown, 1, step, 6) : 0;
      if (p.group.visible) this.pose(p, step);
      const k = p.group.visible ? p.shown : 0;
      this.feet.setMatrixAt(i, _m.compose(_v.copy(p.group.position).setY(0.006), _q.identity(), _w.set(1.02 * k, 1, 0.86 * k)));
    });
    this.feet.instanceMatrix.needsUpdate = true;

    this.look(step, width, height);
    this.light(t, step);

    const was = renderer.toneMappingExposure, target = renderer.getRenderTarget();
    renderer.toneMappingExposure = 1.05 * this.lit;
    renderer.setRenderTarget(null);
    if (this.pool.castShadow) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    renderer.toneMappingExposure = was;
    renderer.setRenderTarget(target);
  }

  /** The camera: the chosen person in the middle of the open part of the window, as close as asked. */
  private look(dt: number, width: number, height: number) {
    const { camera, front } = this, [l, top, r, b] = this.free, w = Math.max(0.2, r - l), h = Math.max(0.2, b - top), k = this.zoom * this.zoom * (3 - 2 * this.zoom);
    const tallest = front.rig?.height ?? 1.8, face = tallest - 0.13;
    // the slice of the hall that has to fit: from under the soles to over the head, or the head and shoulders
    const wide = THREE.MathUtils.lerp(1.24, 0.46, k), open = (w * width) / (h * height);
    const tall = Math.max(THREE.MathUtils.lerp(2.16, 0.5, k), wide / open);
    const want = { x: front.group.position.x, y: THREE.MathUtils.lerp(0.97, face - 0.03, k), z: front.group.position.z, tall: tall / h, cx: (l + r) / 2, cy: (top + b) / 2 };
    const e = (this.eye ??= { ...want });
    for (const n in want) e[n as keyof typeof want] = ease(e[n as keyof typeof want], want[n as keyof typeof want], dt, this.calm ? 1e3 : 4.6);
    const away = e.tall / (2 * HALF), sway = this.calm ? 0 : 0.012 * away;
    camera.aspect = width / height;
    camera.setViewOffset(width, height, (0.5 - e.cx) * width, (0.5 - e.cy) * height, width, height);
    camera.position.set(e.x + Math.sin(this.t * 0.31) * sway, e.y + 0.05 * away + Math.sin(this.t * 0.43) * sway * 0.4, e.z + away);
    camera.lookAt(e.x, e.y, e.z);
    camera.updateMatrixWorld();
    // the dark begins behind the people, however far back a narrow window puts the camera
    this.haze.near = away + 2.1;
    this.haze.far = away + 8.2;

    // the painting always fills what the camera sees behind the dais, and drifts a little against it
    const z = -6.4, deep = camera.position.z - z, tallAt = 2 * HALF * deep, wideAt = tallAt * camera.aspect, ratio = 1260 / 540;
    const s = Math.max(tallAt * 1.16, (wideAt * 1.16) / ratio);
    const cx = camera.position.x + (0.5 - e.cx) * wideAt, cy = camera.position.y - (camera.position.y - e.y) * (deep / away) - (0.5 - e.cy) * tallAt;
    const roomX = (s * ratio - wideAt) / 2, roomY = (s - tallAt) / 2;
    this.art.scale.set(s * ratio, s, 1);
    this.art.position.set(cx + THREE.MathUtils.clamp(-e.x * 0.55, -roomX, roomX), cy + THREE.MathUtils.clamp(s / 2 - 0.9 - cy, -roomY, roomY), z);
    this.art.material.uniforms.soft.value = THREE.MathUtils.lerp(2.2, 11, k);
  }

  private light(t: number, dt: number) {
    const lick = (n: number) => 0.86 + 0.1 * Math.sin(t * 9.1 + n * 2.1) + 0.07 * Math.sin(t * 15.7 + n) + 0.05 * Math.sin(t * 23.3 + n * 5);
    this.fires.forEach((f, i) => (f.intensity = 9 * lick(i)));
    this.art.material.uniforms.fire.value = 0.75 + 0.55 * (lick(3) - 0.86) * 6;
    this.art.material.uniforms.fade.value = 0.62 * this.lit;
    this.flames.uniforms.t.value = t;
    this.flames.uniforms.fade.value = this.lit;
    const p = this.front.group.position, pool = this.pool;
    pool.target.position.set(ease(pool.target.position.x, p.x, dt, 4), 0.95, p.z);
    pool.position.set(pool.target.position.x - 2.6, 3.9, p.z + 3.1);
    const dust = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dust.count; i++) {
      const fast = i % 3 ? 0.32 + (i % 7) * 0.05 : -0.05;
      let y = dust.getY(i) + fast * dt;
      if (y > 3.6) y -= 3.6;
      if (y < 0) y += 3.6;
      dust.setXYZ(i, dust.getX(i) + Math.sin(t * 0.7 + i) * 0.06 * dt, y, dust.getZ(i));
    }
    dust.needsUpdate = true;
  }

  dispose() {
    this.over = true;
    for (const p of [...this.people, this.visitor]) this.drop(p);
    this.feet.dispose();
    this.pool.shadow.map?.dispose();
    for (const o of this.ours) o.dispose();
    this.scene.clear();
    // four of the five are not seen again
    rest();
  }
}
const _m = new THREE.Matrix4();
