import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { PEOPLE } from "../cast.ts";
import { circletGeometry } from "./people-circlet.ts";
import { BODY, cutFor } from "./people-cut.ts";
import { readPeopleFile } from "./people-files.ts";

test("the circlet is worn over the hair, and by itself", () => {
  const cut = cutFor("c----");
  assert.ok(cut.circlet && cut.hair.includes(BODY.hair) && cut.body.includes(BODY.scalp));
  assert.equal(cut.suits.length, 0);
  assert.ok(!cutFor("s----").circlet);
});

for (const id of PEOPLE) test(`${id}'s circlet lies round the whole head, over the brow`, async () => {
  for (const light of [false, true]) {
    const f = await readPeopleFile(`shared_player_${id}_a${light ? "_lod1" : ""}.glb`);
    const joint = new THREE.Vector3(...(f.at[f.joints.findIndex((j) => /Head$/.test(j))] as [number, number, number]));
    const shapes = f.parts.map((p) => {
      const position = new Int16Array(p.count * 4);
      for (let i = 0; i < p.count; i++) for (let c = 0; c < 3; c++) position[i * 4 + c] = p.position[i * 3 + c];
      return { position, section: p.section, index: p.index };
    });
    const unit = f.parts[0].unit, g = circletGeometry(shapes, unit, joint, light), at = g.attributes.position, n = g.attributes.normal;
    assert.ok(g.index!.count / 3 < (light ? 500 : 2600), `${g.index!.count / 3} triangles`);
    for (let i = 0; i < n.count; i++) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-3, "every point has a normal");
    // the inside of the band: its lower edge, by direction from the middle of the head
    g.computeBoundingBox();
    const middle = g.boundingBox!.getCenter(new THREE.Vector3()), edge: { a: number; r: number; y: number }[] = [];
    const around = light ? 40 : 96;
    for (let i = 0; i < around * 2; i += 2) { const x = at.getX(i) - middle.x, z = at.getZ(i) - middle.z; edge.push({ a: Math.atan2(x, z), r: Math.hypot(x, z), y: at.getY(i) }); }
    edge.sort((p, q) => p.a - q.a);
    assert.ok(edge.every((e) => e.r > 0.06 && e.r < 0.16), "a closed ring as wide as a head");
    const inside = (a: number) => {
      const k = edge.findIndex((e) => e.a > a), q = edge[k < 0 ? 0 : k], p = edge[k <= 0 ? edge.length - 1 : k - 1], span = (q.a - p.a + 2 * Math.PI) % (2 * Math.PI), t = ((a - p.a + 2 * Math.PI) % (2 * Math.PI)) / span;
      return { r: p.r + (q.r - p.r) * t, y: p.y + (q.y - p.y) * t };
    };
    let out = 0, eyes = 0, count = 0;
    for (const { position: p, section: s } of shapes) for (let i = 0; i < s.length; i++) {
      const y = p[i * 4 + 1] * unit - joint.y;
      if (s[i] === BODY.eyes) { eyes += y; count++; }
      if (s[i] !== BODY.face && s[i] !== BODY.scalp && s[i] !== BODY.hair) continue;
      const x = p[i * 4] * unit - joint.x - middle.x, z = p[i * 4 + 2] * unit - joint.z - middle.z, band = inside(Math.atan2(x, z));
      // a millimetre up and down: further off, the slope of the head itself comes in
      if (Math.abs(y - band.y) < 0.001) out = Math.max(out, Math.hypot(x, z) - band.r);
    }
    // the band's outer face stands 3.8 mm off its inner edge: what reaches less far than that is behind the gold
    assert.ok(out < 0.0038, `nothing of the head shows outside the band (${(out * 1000).toFixed(1)} mm)`);
    const over = inside(0).y - eyes / count;
    assert.ok(over > 0.03 && over < 0.07, `over the brow, not the eyes (${(over * 100).toFixed(1)} cm)`);
  }
});
