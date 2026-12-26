import * as THREE from "three";
import { surface } from "./surface.ts";
import { ARM_COL, type HumanLook, type HumanAction } from "./rig.ts";
import { tag } from "./tag.ts";
import type { Family } from "../data/items.ts";
import { GuardView, hangShield } from "../combat/blocking.ts";
import type { HandKit } from "./people-hands.ts";

type Ring = [x: number, y: number, z: number, width: number, height: number];

/** Swept elliptical cross sections. The fingers curl around a vertical haft at
 * the origin. Each hand and each sleeve is a single indexed draw, including trim. */
function sculpt(look: HumanLook, sleeve: boolean) {
  const pos: number[] = [], rgb: number[] = [], index: number[] = [];
  const point = (r: Ring) => new THREE.Vector3(r[0], r[1], r[2]);
  function sweep(color: number, path: Ring[], sides = 10) {
    const c = new THREE.Color(color);
    for (let i = 0; i < path.length; i++) {
      const p = path[i], center = point(p);
      const tangent = point(path[Math.min(i + 1, path.length - 1)]).sub(point(path[Math.max(0, i - 1)])).normalize();
      const u = new THREE.Vector3(0, 1, 0).cross(tangent).normalize();
      const v = tangent.cross(u);
      const base = pos.length / 3;
      for (let j = 0; j < sides; j++) {
        const a = j * Math.PI * 2 / sides;
        const pt = center.clone().addScaledVector(u, Math.cos(a) * p[3]).addScaledVector(v, Math.sin(a) * p[4]);
        pos.push(pt.x, pt.y, pt.z);
        const ao = i === 0 || i === path.length - 1 ? 0.65 : 1;
        rgb.push(c.r * ao, c.g * ao, c.b * ao);
        const b = base + j, n = base + (j + 1) % sides;
        if (i) index.push(b - sides, n - sides, b, n - sides, n, b);
      }
    }
  }
  const glove = look.armour?.hands, coat = look.armour?.chest;
  const cuff = glove ? ARM_COL[glove] : null;
  const skin = glove === "iron" ? ARM_COL.leather.base : cuff?.base ?? look.skin;
  if (sleeve) {
    const band = (color: number, z: number, length: number, r: number) =>
      sweep(color, [[0,0,z,r-.005,r], [0,0,z+.003,r,r+.005], [0,0,z+length,r,r+.005], [0,0,z+length+.003,r-.006,r-.002]], 14);
    sweep(skin, [[0,0,-.04,.02,.031], [0,0,0,.034,.041], [0,0,.06,.042,.046], [0,0,.16,.056,.056]]);
    sweep(coat ? ARM_COL[coat].base : look.coat, [
      [0,0,.065,.039,.044], [0,0,.075,.05,.053], [0,0,.11,.056,.054], [0,0,.138,.053,.057],
      [0,0,.15,.061,.065], [0,0,.22,.068,.07], [0,0,.27,.065,.067], [0,0,.30,.072,.075], [0,0,.58,.08,.084],
    ], 14);
    band(cuff?.trim ?? look.belt ?? 0x3c2a1c, .047, .044, .051);
    band(cuff?.accent ?? 0x916746, .053, .006, .053);
    if (cuff) {
      band(cuff.base, .091, .112, .069);
      band(cuff.trim, .1, .008, .071);
      band(cuff.accent, .185, .013, .071);
    }
  } else {
    sweep(skin, [[.023,0,-.039,.005,.03], [.035,0,-.026,.017,.048], [.037,0,.009,.019,.052],
      [.026,-.002,.042,.031,.049], [.012,-.005,.069,.035,.043], [0,0,.1,.032,.036], [0,0,.112,.012,.019]], 14);
    for (let i = 0; i < 4; i++) {
      const y = .035 - i * .023, w = .0125 - Math.max(0, i - 1) * .001;
      sweep(skin, [[.037,y,.003,w,w], [.035,y,-.025,w*1.3,w], [.022,y,-.04,w,w],
        [-.003,y,-.044,w*.95,w], [-.022,y,-.036,w,w*.96], [-.035,y,-.015,w*.9,w*.91],
        [-.035,y,.006-i*.003,w*.82,w*.86], [-.032,y,.014-i*.003,.003,.004]]);
    }
    sweep(skin, [[.018,.01,.076,.021,.018], [.01,.021,.053,.024,.026], [-.014,.031,.039,.02,.021],
      [-.035,.041,.022,.017,.017], [-.044,.036,0,.014,.014], [-.045,.029,-.019,.012,.013], [-.043,.026,-.025,.004,.004]]);
    if (cuff) sweep(cuff.trim, [[.046,0,-.028,.006,.038], [.054,0,-.015,.007,.047], [.055,0,.015,.005,.04], [.045,0,.04,.005,.029]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

type Motion = {
  action: HumanAction; at: number; dur: number; hitAt: number; phase: number;
  stam?: number; maxStam?: number; blocking: boolean; blockT: number; holding: boolean; holdT: number; sprint: boolean;
};
const smooth = (t: number) => THREE.MathUtils.smoothstep(t, 0, 1);

/** Local-only overlay. Borrow geometry/materials from the equipped renderables
 * without moving their sockets or changing the animation seen by peers. */
export class FirstPerson {
  private scene = tag(new THREE.Scene(), "actor", "shared");
  private camera = new THREE.PerspectiveCamera(62, 1, .015, 5);
  private key = new THREE.DirectionalLight();
  private ambient = new THREE.HemisphereLight();
  private material = surface({ vertexColors: true, roughness: 0.72 });
  private hand: THREE.BufferGeometry;
  private sleeve: THREE.BufferGeometry;
  private left = new THREE.Group();
  private right = new THREE.Group();
  private armL: THREE.Mesh;
  private armR: THREE.Mesh;
  private kit?: HandKit;
  private weapon = new THREE.Group();
  private shield = new THREE.Group();
  private source: THREE.Object3D | null = null;
  private child?: THREE.Object3D;
  private off: THREE.Object3D | null = null;
  private offChild?: THREE.Object3D;
  private wrist = new THREE.Vector3();
  private forward = new THREE.Vector3(0, 0, 1);
  private string = new THREE.Line(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)),
    new THREE.LineBasicMaterial({ color: 0xd6c5a3 }),
  );
  private top = new THREE.Vector3();
  private foot = new THREE.Vector3();
  private nock = new THREE.Vector3();
  private rest = new THREE.Vector3();
  private axis = new THREE.Vector3();
  private arrow?: THREE.Object3D;
  private guard = 0;
  private ready = 0;
  private parry = 0;
  private sway = 0;
  private yaw = 0;
  private inverse = new THREE.Quaternion();
  private envTurn = new THREE.Quaternion();
  private guardView = new GuardView(this.scene, this.left, this.right, this.weapon, this.shield);

  constructor(look: HumanLook) {
    this.hand = sculpt(look, false);
    this.sleeve = sculpt(look, true);
    const l = new THREE.Mesh(this.hand, this.material);
    l.scale.x = -1;
    this.left.add(l);
    this.right.add(new THREE.Mesh(this.hand, this.material));
    this.armL = new THREE.Mesh(this.sleeve, this.material);
    this.armR = new THREE.Mesh(this.sleeve, this.material);
    this.scene.add(this.left, this.right, this.armL, this.armR, this.key, this.ambient);
    this.left.add(this.shield);
    this.string.frustumCulled = false;
    this.string.visible = false;
    this.scene.add(this.string);
  }

  nockArrow(template: THREE.Object3D) {
    if (this.arrow) return;
    this.arrow = template.clone();
    this.arrow.visible = false;
    this.scene.add(this.arrow);
  }

  // The hunting bow has its string at z=0. The Quaternius bows instead
  // place the grip near zero. Fit to the actual leather section on each.
  private fitBow(model: THREE.Object3D) {
    model.updateMatrixWorld(true);
    model.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = o.material.name as string;
      if (name === "grip_leather" || name.endsWith("_Material_1")) {
        const grip = new THREE.Box3().setFromObject(o);
        this.weapon.position.z = (grip.max.z + grip.min.z) / 2;
      } else if (name === "bowstring" || name.endsWith("_Material_0")) {
        const bounds = new THREE.Box3().setFromObject(o);
        bounds.getCenter(this.top);
        this.foot.copy(this.top);
        this.top.y = bounds.max.y;
        this.foot.y = bounds.min.y;
        o.visible = false;
        this.string.visible = true;
        this.string.material.color.copy(o.material.color);
      }
    });
  }

  private drawBow(pull: number, nocked: boolean) {
    this.left.updateMatrixWorld(true);
    const points = this.string.geometry.attributes.position;
    const tip = this.axis.copy(this.top).applyMatrix4(this.weapon.matrixWorld);
    points.setXYZ(0, tip.x, tip.y, tip.z);
    this.nock.copy(tip);
    tip.copy(this.foot).applyMatrix4(this.weapon.matrixWorld);
    points.setXYZ(2, tip.x, tip.y, tip.z);
    this.nock.lerp(tip, .5);
    this.nock.y += .052;
    this.rest.copy(this.left.position);
    this.rest.y += .052;
    this.rest.x += .024;
    if (nocked) {
      this.nock.lerp(this.right.position, pull);
      this.right.position.copy(this.nock);
      this.right.position.x += .014;
      this.right.rotation.set(-.1, -.15, -.35);
    }
    points.setXYZ(1, this.nock.x, this.nock.y, this.nock.z);
    points.needsUpdate = true;
    if (!this.arrow || !nocked) return;
    this.arrow.visible = true;
    this.arrow.position.copy(this.nock);
    this.arrow.lookAt(this.rest);
    this.arrow.translateY(-.024);
    this.arrow.translateZ(.75);
  }

  equip(main: THREE.Object3D | null, off: THREE.Object3D | null, bow: boolean) {
    // Some fitted assets replace the root, others swap their first child asynchronously.
    if (this.source !== main || this.child !== main?.children[0]) {
      this.source = main;
      this.child = main?.children[0];
      this.weapon.clear();
      this.weapon.position.z = 0;
      this.string.visible = false;
      if (main) {
        const copy = main.clone(true);
        copy.scale.setScalar(1);
        if (bow) this.fitBow(copy);
        this.weapon.add(copy);
        (bow ? this.left : this.right).add(this.weapon);
      }
    }
    if (this.off !== off || this.offChild !== off?.children[0]) {
      this.off = off;
      this.offChild = off?.children[0];
      this.shield.clear();
      if (off) this.shield.add(hangShield(off.clone(true)));
    }
    this.shield.visible = !bow;
  }

  /** The chosen person's own hands take the place of the sculpted ones, which are there from the first frame. */
  wear(kit: HandKit) {
    this.kit?.dispose();
    this.kit = kit;
    for (const o of [this.left.children[0], this.right.children[0], this.armL, this.armR]) o.visible = false;
    this.scene.add(kit.root);
    this.right.add(this.right.userData.ring = kit.ring);
  }

  deflect() { this.parry = 1; }
  lower() { this.ready = this.guard = this.parry = this.sway = 0; }

  private reach(hand: THREE.Group, arm: THREE.Mesh, side: number) {
    this.wrist.set(0, 0, .078).applyQuaternion(hand.quaternion).add(hand.position);
    arm.position.copy(this.wrist);
    this.wrist.set(side * Math.min(.47, this.camera.aspect * .32 + this.camera.position.z * .42), -.5, -.01).sub(arm.position);
    arm.scale.z = Math.max(1, this.wrist.length() / .5);
    arm.quaternion.setFromUnitVectors(this.forward, this.wrist.normalize());
  }

  pose(p: Motion, family: Family, dt: number, yaw: number, aspect: number, stride: number, reduced: boolean, mining: boolean) {
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    const k = 1 - Math.exp(-dt * 18);
    const turn = this.ready ? Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) : 0;
    this.yaw = yaw;
    this.sway = reduced ? 0 : THREE.MathUtils.clamp((this.sway + turn * .09) * (1 - k), -.038, .038);
    this.ready = reduced ? 1 : this.ready + (1 - this.ready) * k;
    this.guard += ((p.blocking ? 1 : 0) - this.guard) * k;
    this.parry = Math.max(0, this.parry - dt * 4);
    const t = Math.min(1, p.at / Math.max(.01, p.dur));
    const peak = THREE.MathUtils.clamp(p.hitAt, .22, .8);
    const contact = t < peak ? smooth((t / peak - .35) / .65) : 1 - smooth((t - peak) / (1 - peak));
    const wind = Math.sin(Math.PI * Math.min(1, t / peak));
    const swing = p.action.startsWith("light") || p.action === "heavy" || p.action === "hammer";
    const draw = p.holding ? smooth(p.holdT / .35) : 0;
    const bow = family === "bow", punch = family === "fists", tool = family === "axe" || family === "pick";
    const gather = p.action === "gather";
    const cast = p.action === "cast";
    // what is thrust never tips past level: its point stays in view, and the butt of a long one below the eye
    const point = family === "dagger" || family === "spear" || family === "staff";
    const thrust = point || punch || cast;
    const cut = !bow && (swing || cast || (gather && (mining || tool)));
    const hit = cut ? contact : 0;
    const lift = cut ? wind : 0;
    const backhand = p.action === "light2";
    const reach = gather && !cut ? contact : 0;
    const pull = bow ? Math.max(draw, swing ? (t < peak ? smooth(t / peak) : contact) : 0) : 0;
    const run = p.sprint ? stride : 0;
    // Keep the same centre of aim when horizontal screen space narrows.
    // Give long blades room above the grip instead of cutting across the reticle.
    const narrow = 1 - smooth((aspect - .48) / .64);
    this.camera.position.z = .38 * narrow;
    const side = Math.min(.36, aspect * .205 + .078 * narrow);
    const rock = reduced ? 0 : stride * (.009 + .009 * run);
    const sway = this.sway + Math.sin(p.phase) * rock;
    const y = -.195 - .125 * narrow - (1 - this.ready) * .24 + Math.cos(p.phase * 2) * rock - run * .032 -
      (p.action === "dodge" || p.action === "hurt" ? Math.sin(t * Math.PI) * .14 : 0);
    const guard = this.guard, parry = this.parry;
    const leftHit = punch && backhand ? hit : 0;
    const rightHit = hit - leftHit;
    // with one hand busy and no shield, the other hangs low until it is wanted
    const idle = !bow && !punch && !this.shield.children.length;
    const brace = bow || idle ? 0 : guard;
    this.left.position.set(-side * (1 - .66 * Math.max(brace, reach, pull, leftHit)) + sway,
      y - (bow ? -.046 : idle ? .116 - reach * .1 : .016) + brace * .112 + parry * .062 + pull * .117 + leftHit * .154 + reach * .075,
      -.49 - reach * .25 - leftHit * .26 - pull * .17 - parry * .12);
    this.left.rotation.set(bow ? -.18 + pull * .16 : -.36 - reach * .55, bow ? 0 : -.32, bow ? .26 - pull * .22 : -.28 - parry * .44);
    const arc = !tool && !thrust && p.action !== "heavy";
    // a real arm hangs on the hand: it swings lower and nearer, so that the forearm and not the elbow fills the view
    const low = this.kit && !punch ? rightHit * (thrust ? .5 : 1) : 0;
    const prep = Math.max(lift, bow ? 0 : draw);
    this.right.position.set(side * (1 - rightHit * (arc ? 1.37 : .74) - .48 * guard - .82 * pull) + sway,
      y - (bow ? .1 - .1 * pull : 0) + .13 * prep + (tool ? .07 : .14) * rightHit - .1 * low + guard * .095 + pull * .18,
      -.51 - rightHit * .22 + .1 * low + .075 * prep + .18 * pull);
    this.right.rotation.set(-.56 + prep * .48 - rightHit * (punch ? -.5 : point ? .3 : .94) - reach * .45,
      .2 - rightHit * .31 - .18 * narrow, .18 - .115 * narrow + (backhand ? -1 : 1) * (prep * -.62 + (arc ? 1.12 : .22) * rightHit) + guard * .67);
    this.weapon.rotation.set(bow ? 0 : -.32, bow ? Math.PI : tool ? -.6 : .28, 0);
    if (this.arrow) this.arrow.visible = false;
    const nocked = p.holding || (swing && t < peak);
    if (bow && this.string.visible) this.drawBow(pull, nocked);
    this.guardView.pose(p, parry, dt, side, narrow, reduced);
    if (this.kit) this.kit.pose(this.left, this.right, this.weapon, this.shield, family, nocked, reach, this.camera, reduced ? 1 : k);
    else {
      this.reach(this.left, this.armL, -1);
      this.reach(this.right, this.armR, 1);
    }
  }

  draw(renderer: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight) {
    this.scene.environment = world.environment;
    this.scene.environmentIntensity = world.environmentIntensity;
    this.ambient.color.copy(sky.color);
    this.ambient.groundColor.copy(sky.groundColor);
    // no shadow and no lamp of the world falls on these hands: by night they get some light of their own. By day the person's own
    // skin and steel are lit as they are in the world, or they turn to chalk
    const own = this.kit ? 1 - smooth((sun.intensity - .6) / 2) : 1;
    this.ambient.intensity = sky.intensity + .65 * own;
    this.key.color.copy(sun.color);
    this.key.intensity = sun.intensity + .5 * own;
    this.key.position.copy(sun.position).sub(sun.target.position).normalize().applyQuaternion(this.inverse.copy(camera.quaternion).invert());
    // this scene turns with the camera, so the surroundings its metal mirrors have to turn back
    this.scene.environmentRotation.setFromQuaternion(this.inverse.multiply(this.envTurn.setFromEuler(world.environmentRotation)));
    const clear = renderer.autoClear;
    try {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(this.scene, this.camera);
    } finally { renderer.autoClear = clear; }
  }

  dispose() {
    this.string.geometry.dispose();
    this.string.material.dispose();
    this.hand.dispose();
    this.sleeve.dispose();
    this.material.dispose();
    this.guardView.dispose();
    this.kit?.dispose();
    this.scene.clear();
  }
}
