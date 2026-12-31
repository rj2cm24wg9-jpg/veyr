/**
 * The first hot meal in the world (systems/meal-loop.ts): the prompt at the hunters' fire, the flames once it is stirred
 * up, the roast turning on the spit that already stands there, and a mark over it while it is where to go.
 * Kept per character on this device; nothing is sent to the realm and no save field changes.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadModel } from "../engine/models";
import { FIRELIGHT, firelit, vigilStep, MEAL_LEVEL, mealBegins, mealLine, mealStage, type MealStage } from "../systems/meal-loop.ts";

export type MealHud = { stage: MealStage; title: string; sub: string; away: number | null };
export type MealTick = {
  key: string; level: number; bellDone: boolean; hunger: number;
  /** something else comes first: no card, mark or prompt yet (mealHeld) */
  held: boolean;
  /** no room for another healing item */
  full: boolean;
  night: boolean;
  count: (item: string) => number;
  /** metres from the fire, or null in another zone */
  away: number | null;
};

type Kept = { on?: boolean; lit?: boolean; done?: boolean; vigil?: boolean; dark?: boolean };
const read = (key: string): Kept => { try { return JSON.parse(localStorage.getItem("veyr.meal." + key) ?? "{}") as Kept; } catch { return {}; } };

const PROWL = 1.4; // metres past the light's edge
const WARNING = "A wolf prowls past the firelight. By the fire it will not come at you.";
const BOLD = "Out of the firelight: the wolves are bold again.";

export function createCampMeal(scene: THREE.Object3D, at: THREE.Vector3, ground: number, url: string, wolfUrl: string, groundAt: (x: number, z: number) => number) {
  const root = new THREE.Group();
  root.position.set(at.x, ground, at.z);
  root.rotation.y = 0.4; // the spit's own turn (world/overworld.ts)
  scene.add(root);

  // two nested flames and a few sparks, unlit materials only: no light, so no shader is recompiled
  const flame = new THREE.Group();
  // a clutch of small leaning tongues, lower than the spit so the roast shows, all in one mesh and one draw call:
  // the colour of each is in its vertices
  const tongue = (x: number, z: number, r: number, h: number, color: number) => {
    const g = new THREE.ConeGeometry(r, h, 5, 1, true).translate(0, h / 2, 0).rotateZ(-x * 0.7).rotateX(z * 0.7).translate(x, 0.12, z).toNonIndexed(), c = new THREE.Color(color);
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  const tongues = [
    tongue(0, 0, 0.17, 0.72, 0xc24a10), tongue(-0.2, 0.08, 0.12, 0.46, 0xa83808), tongue(0.21, -0.05, 0.13, 0.54, 0xb84410),
    tongue(0.06, 0.2, 0.1, 0.38, 0xa83808), tongue(-0.08, -0.19, 0.11, 0.42, 0xb84410), tongue(0.02, 0.02, 0.09, 0.42, 0xffb340), tongue(-0.09, 0.04, 0.06, 0.28, 0xffd27a),
  ];
  const fire = new THREE.Mesh(mergeGeometries(tongues), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  flame.add(fire);
  const sparks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => [Math.sin(i * 2.4) * 0.22, (i / 18) * 1.6, Math.cos(i * 3.7) * 0.22]).flat(), 3)),
    new THREE.PointsMaterial({ color: 0xffb347, size: 0.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  flame.add(sparks);
  flame.visible = false;
  root.add(flame);

  const roast = new THREE.Group();
  roast.position.y = 1.0; // on the spit
  const LIFT = 0.2; // the model stands on y = 0; it turns about its own middle
  roast.visible = false;
  root.add(roast);
  void loadModel(url).then((tpl) => {
    const model = tpl.scene.clone(true);
    model.position.y = -LIFT;
    roast.add(model);
  }, () => {});

  const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xe0b45a, fog: false }));
  mark.position.y = 2.3;
  mark.visible = false;
  root.add(mark);

  // the wolf that walks the edge of the light: only a sight, never a foe, so it can neither bite nor be struck
  const prowler = new THREE.Group();
  prowler.visible = false;
  scene.add(prowler);
  let gait: THREE.AnimationMixer | null = null, ring = 0, asked = false;
  const summon = () => {
    asked = true;
    void loadModel(wolfUrl).then((tpl) => {
      const body = cloneSkinned(tpl.scene), box = new THREE.Box3().setFromObject(body);
      const scale = 1.1 / Math.max(0.01, box.max.y - box.min.y); // as tall as the wolves that do bite
      body.scale.multiplyScalar(scale);
      body.position.y = -box.min.y * scale;
      body.traverse((o) => { o.castShadow = false; });
      prowler.add(body);
      const walk = tpl.clips.values().next().value;
      if (walk) (gait = new THREE.AnimationMixer(body)).clipAction(walk).play();
    }, () => { asked = false; });
  };
  let guarded = false, warnIn = 0;

  let key = "", kept: Kept = {}, stage: MealStage | null = null, away: number | null = null;
  let t = 0, flare = 0, doneFor = 0, full = false;
  const keep = (v: Kept) => { kept = { ...kept, ...v }; try { localStorage.setItem("veyr.meal." + key, JSON.stringify(kept)); } catch { /* private browsing: it lasts the session */ } };

  return {
    /** returns a line to say, when the night by the fire has one */
    tick(dt: number, f: MealTick): string | null {
      let line: string | null = null;
      if (f.key !== key) { key = f.key; kept = read(key); stage = null; doneFor = flare = warnIn = 0; guarded = false; }
      t += dt;
      away = f.away;
      full = f.full;
      const facts = { meat: f.count("mat_meat"), wood: f.count("mat_wood"), roast: f.count("cons_roast"), lit: !!kept.lit };
      if (doneFor > 0) doneFor -= dt;
      if (kept.done) stage = doneFor > 0 ? "done" : null;
      else {
        if (!kept.on && mealBegins({ level: f.level, bellDone: f.bellDone, hunger: f.hunger, meat: facts.meat, roast: facts.roast, near: away !== null && away < 12 })) keep({ on: true });
        // out of the Hearthfen country, or grown past it, there is nothing to say (the card waits rather than follows)
        stage = kept.on && !f.held && away !== null && f.level <= MEAL_LEVEL ? mealStage(facts) : null;
      }
      // the fire: once stirred it burns while you are about
      flame.visible = !!kept.lit && away !== null && away < 70;
      if (flame.visible) {
        flare = Math.max(0, flare - dt);
        const big = 1 + flare * 0.5;
        fire.scale.set(big, big * (1 + Math.sin(t * 9) * 0.08 + Math.sin(t * 13 + 2) * 0.06), big);
        fire.rotation.y = Math.sin(t * 1.7) * 0.5;
        sparks.position.y = (t * 0.7) % 0.5;
        sparks.rotation.y = t * 1.3;
      }
      // the roast is on the spit while there is meat to cook at a lit fire, and for a moment after it comes off raw
      roast.visible = flame.visible && (facts.meat > 0 || facts.roast > 0) && stage !== "done";
      roast.rotation.x = t * 0.9;
      mark.visible = away !== null && away > 2.5 && away < 70 && (stage === "light" || stage === "cook");
      mark.position.y = 2.3 + Math.sin(t * 2.4) * 0.12;
      mark.rotation.y = t * 1.5;

      const next = vigilStep(kept, f.night);
      if (next !== kept) keep(next);
      const was = guarded;
      guarded = firelit(kept, f.away);
      if (was && !guarded && kept.vigil && f.away !== null) line = BOLD;
      if (warnIn > 0 && (warnIn -= dt) <= 0 && guarded) line = WARNING;
      // it circles while you sit in the light, and slinks off into the dark when you leave it
      const near = kept.vigil && f.away !== null && f.away < 70;
      if (near && !asked) summon();
      ring += ((guarded ? FIRELIGHT + PROWL : FIRELIGHT + 9) - ring) * Math.min(1, dt * 1.2);
      prowler.visible = !!near && ring > 0 && ring < FIRELIGHT + 7;
      if (prowler.visible) {
        const a = (t * 1.5) / (FIRELIGHT + PROWL), x = at.x + Math.sin(a) * ring, z = at.z + Math.cos(a) * ring;
        prowler.position.set(x, groundAt(x, z), z);
        prowler.rotation.y = a + Math.PI / 2;
        gait?.update(dt);
      }
      return line;
    },
    /** the words on the interact button at the fire; null leaves the station's own name */
    prompt: () => (stage === "light" ? "Stir up the fire" : stage === "cook" ? "Roast the meat" : null),
    /** interact at the fire: true when that was stirring it up, so the bag stays shut */
    use(): boolean {
      if (stage !== "light") return false;
      keep({ lit: true });
      stage = "cook";
      flare = 2.5;
      return true;
    },
    /** a cooked meal was eaten */
    ate() {
      if (!kept.on || kept.done) return;
      keep({ done: true, vigil: true });
      warnIn = 3; // after the meal has been spoken for
      doneFor = 14;
      stage = "done";
      flare = 2.5;
    },
    /** inside the firelight on the first night: hounds and wolves leave this player be */
    guarded: () => guarded,
    hud(): MealHud | null {
      return stage && { stage, ...mealLine(stage, full), away: away !== null && (stage === "light" || stage === "cook") ? Math.round(away) : null };
    },
  };
}
export type CampMeal = ReturnType<typeof createCampMeal>;
