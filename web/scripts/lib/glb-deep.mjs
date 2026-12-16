// Asset gate, second tier (GATE-02): checks a parsed glTF JSON for the defects that load fine and then look or move wrong in
// game. Pure functions over the JSON and the bounds readGlb() already derives; no geometry is decoded. Each finding is
// { rule, msg } with one of: scale, uv, material, rig, attach. check-assets.mjs calls deepGlb() once per .glb and
// attachChecks() once per run; rules and limits are described in Docs/art/ASSET_GATE.md.

// extensions a file may REQUIRE: the loader in play/ and engine/ handles these and nothing else
export const REQUIRED_EXTENSIONS = new Set([
  "KHR_mesh_quantization", "EXT_meshopt_compression", "KHR_texture_basisu", "EXT_texture_webp", "KHR_texture_transform",
  "KHR_materials_emissive_strength", "KHR_materials_unlit", "EXT_mesh_gpu_instancing",
]);
export const LIMITS = {
  materials: 8, // one draw call each
  images: 6,
  joints: 128, // skinned-mesh bone texture / uniform budget on the low tier
  emissive: 8, // emissive strength; more bleeds through bloom
};
// largest extent in metres by class, and the height (y) range for characters; outside it the export is in the wrong unit
const EXTENT = { hero_character: [1.2, 3.2], npc: [0.9, 3.2], creature: [0.15, 8], boss: [1.5, 20], kit_piece: [0.4, 40], hero_prop: [0.04, 8], rock: [0.15, 20], tree: [1.2, 35] };
const UPRIGHT = new Set(["hero_character", "npc", "tree"]); // y must not be dwarfed by the footprint: Z-up exports lie on their back
// the family is the second name token: shared_weapon_sword_a is a weapon, shared_prop_shield_a is a wall decoration
const HELD = /^[a-z0-9]+_(weapon|tool|shield)_/;
const ARMOUR = /^[a-z0-9]+_(armou?r|helm|helmet|boots|gloves|gauntlets?|pauldrons?|cuirass|greaves)_/;
const HELD_LENGTH = { weapon: [0.15, 2.5], tool: [0.15, 2.5], shield: [0.15, 1.3] };
const FALLEN = /(^|_)(deadwood|fallen|log|driftwood)(_|\.)/; // a tree named as fallen wood is meant to lie on the ground; every other tree, and every character, must stand
const GRIP_TOLERANCE = 0.05; // metres: the grip (origin) must sit under the model's footprint
const TEXTURE_SLOTS = (m) => [
  [m.pbrMetallicRoughness?.baseColorTexture, "baseColor"], [m.pbrMetallicRoughness?.metallicRoughnessTexture, "metallicRoughness"],
  [m.normalTexture, "normal"], [m.occlusionTexture, "occlusion"], [m.emissiveTexture, "emissive"],
].filter(([t]) => t);

const det3 = (s) => s[0] * s[1] * s[2];

export function deepGlb({ json: j, bounds, cls, path }) {
  const out = [];
  const add = (rule, msg) => out.push({ rule, msg });
  const nodes = j.nodes ?? [], meshes = j.meshes ?? [], mats = j.materials ?? [], accessors = j.accessors ?? [];
  const hasMesh = nodes.some((n) => n.mesh !== undefined);
  const skinned = (j.skins ?? []).length > 0;
  const name = path.split("/").pop();

  // ---- scale and orientation -------------------------------------------------------------------------------------
  nodes.forEach((n, i) => {
    if (n.scale && (n.scale.some((v) => !Number.isFinite(v) || v === 0) )) add("scale", `node ${i}${n.name ? ` (${n.name})` : ""} has a zero or non-finite scale`);
    else if (n.scale && det3(n.scale) < 0 && n.mesh !== undefined) add("scale", `node ${i}${n.name ? ` (${n.name})` : ""} is mirrored (negative scale): its triangles wind backwards and render inside out`);
  });
  if (bounds && EXTENT[cls] && hasMesh) {
    const { lo, hi } = bounds, e = hi.map((h, k) => h - lo[k]), big = Math.max(...e), [min, max] = EXTENT[cls];
    // outside 0.05–100 m the first tier's `pivot` rule already says "not in metres"; this one judges what is left
    if (big >= 0.05 && big <= 100 && (big < min || big > max)) add("scale", `largest extent ${big.toPrecision(3)} m is outside ${min}–${max} m for class ${cls}: wrong unit or wrong scale`);
    else if (UPRIGHT.has(cls) && !(cls === "tree" && FALLEN.test(name)) && e[1] < 0.5 * Math.max(e[0], e[2])) add("scale", `height ${e[1].toFixed(2)} m against a ${Math.max(e[0], e[2]).toFixed(2)} m footprint: the model lies down (a Z-up export?); the game is Y-up`);
  }

  // ---- UV and textures ---------------------------------------------------------------------------------------------
  const usedMat = new Set(), usedImg = new Set();
  meshes.forEach((m, mi) => (m.primitives ?? []).forEach((p, pi) => {
    const where = `mesh ${mi}${m.name ? ` (${m.name})` : ""} primitive ${pi}`;
    if (p.material !== undefined) {
      if (!mats[p.material]) { add("material", `${where} uses material ${p.material}, which does not exist`); return; }
      usedMat.add(p.material);
      const mat = mats[p.material];
      for (const [t, slot] of TEXTURE_SLOTS(mat)) {
        const set = t.extensions?.KHR_texture_transform?.texCoord ?? t.texCoord ?? 0;
        if (p.attributes?.[`TEXCOORD_${set}`] === undefined) add("uv", `${where} has no TEXCOORD_${set} but its material "${mat.name ?? p.material}" samples a ${slot} texture with it: the texture is not mapped`);
      }
      if (cls !== "impostor" && !/_impostor\.glb$/.test(path) && !mat.extensions?.KHR_materials_unlit && p.attributes?.NORMAL === undefined && p.mode !== 0 && p.mode !== 1) add("material", `${where} is lit but has no NORMAL attribute: it shades flat black`);
    }
    if (p.attributes?.POSITION === undefined) add("register", `${where} has no POSITION`);
  }));
  mats.forEach((m, i) => {
    for (const [t, slot] of TEXTURE_SLOTS(m)) {
      const tex = j.textures?.[t.index];
      const src = tex && (tex.source ?? tex.extensions?.KHR_texture_basisu?.source ?? tex.extensions?.EXT_texture_webp?.source);
      if (!tex) add("uv", `material ${i} (${m.name ?? ""}) ${slot} texture ${t.index} does not exist`);
      else if (src === undefined || !j.images?.[src]) add("uv", `material ${i} (${m.name ?? ""}) ${slot} texture ${t.index} has no image source`);
      else if (j.images[src].bufferView === undefined && !j.images[src].uri) add("uv", `image ${src} has neither data nor a URI`);
      else usedImg.add(src);
    }
  });

  // ---- materials ---------------------------------------------------------------------------------------------------
  for (const e of j.extensionsRequired ?? []) if (!REQUIRED_EXTENSIONS.has(e)) add("material", `requires extension ${e}, which the game's loader does not support`);
  if (mats.length > LIMITS.materials) add("material", `${mats.length} materials, over ${LIMITS.materials}: each is a draw call`);
  if ((j.images ?? []).length > LIMITS.images) add("material", `${j.images.length} images, over ${LIMITS.images}`);
  mats.forEach((m, i) => {
    const label = `material ${i}${m.name ? ` (${m.name})` : ""}`;
    if (hasMesh && !usedMat.has(i)) add("material", `${label} is not used by any mesh`);
    if ((m.pbrMetallicRoughness?.baseColorFactor?.[3] ?? 1) <= 0) add("material", `${label} has zero alpha: the mesh is invisible`);
    if (m.alphaMode && !["OPAQUE", "MASK", "BLEND"].includes(m.alphaMode)) add("material", `${label} has alphaMode ${m.alphaMode}`);
    const strength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? Math.max(0, ...(m.emissiveFactor ?? [0]));
    if (strength > LIMITS.emissive) add("material", `${label} emits at ${strength}, over ${LIMITS.emissive}: it blooms white`);
  });
  if (hasMesh) (j.images ?? []).forEach((_, i) => { if (!usedImg.has(i)) add("material", `image ${i} is not used by any material: dead weight in the download`); });

  // ---- skeleton and animation ----------------------------------------------------------------------------------------
  const CHAR = cls === "npc" || cls === "hero_character" || cls === "creature" || cls === "boss";
  (j.skins ?? []).forEach((s, si) => {
    const label = `skin ${si}`;
    if (!s.joints?.length) return add("rig", `${label} has no joints`);
    if (s.joints.length > LIMITS.joints) add("rig", `${label} has ${s.joints.length} joints, over ${LIMITS.joints}`);
    if (s.joints.some((n) => !nodes[n])) return add("rig", `${label} names a joint node that does not exist`);
    if (new Set(s.joints).size !== s.joints.length) add("rig", `${label} lists a joint twice`);
    const names = s.joints.map((n) => nodes[n].name ?? "");
    if (names.some((n) => !n)) add("rig", `${label} has unnamed joints: clips cannot be retargeted by name`);
    else if (new Set(names).size !== names.length) add("rig", `${label} has duplicate joint names (${names.find((n, i) => names.indexOf(n) !== i)}): clips bind to the wrong bone`);
    if (s.skeleton !== undefined && !nodes[s.skeleton]) add("rig", `${label} skeleton root node does not exist`);
    const ibm = accessors[s.inverseBindMatrices];
    if (s.inverseBindMatrices === undefined) add("rig", `${label} has no inverseBindMatrices: the bind pose is the identity and the mesh collapses`);
    else if (!ibm || ibm.type !== "MAT4" || ibm.count !== s.joints.length) add("rig", `${label} inverseBindMatrices holds ${ibm?.count ?? 0} ${ibm?.type ?? "missing"} for ${s.joints.length} joints`);
  });
  nodes.forEach((n, i) => {
    if (n.skin !== undefined) {
      if (!j.skins?.[n.skin]) add("rig", `node ${i} uses skin ${n.skin}, which does not exist`);
      if (n.mesh === undefined) add("rig", `node ${i} has a skin but no mesh`);
    }
  });
  meshes.forEach((m, mi) => (m.primitives ?? []).forEach((p, pi) => {
    const a = p.attributes ?? {}, skinNode = nodes.some((n) => n.mesh === mi && n.skin !== undefined);
    const has = [a.JOINTS_0, a.WEIGHTS_0].filter((x) => x !== undefined).length;
    if (skinNode && has < 2) add("rig", `mesh ${mi} primitive ${pi} is skinned but lacks ${a.JOINTS_0 === undefined ? "JOINTS_0" : "WEIGHTS_0"}`);
    if (!skinNode && has) add("rig", `mesh ${mi} primitive ${pi} carries skin weights but no node skins it: it bakes in a stretched pose`);
    const skin = j.skins?.[nodes.find((n) => n.mesh === mi && n.skin !== undefined)?.skin];
    const jm = accessors[a.JOINTS_0]?.max;
    if (skin && jm && Math.max(...jm) >= skin.joints.length) add("rig", `mesh ${mi} primitive ${pi} binds to joint ${Math.max(...jm)} of a ${skin.joints.length}-joint skin`);
  }));
  const clips = j.animations ?? [], clipNames = new Set();
  clips.forEach((an, ai) => {
    const label = `animation ${ai}${an.name ? ` (${an.name})` : ""}`;
    if (!an.name) add("rig", `${label} has no name: the game plays clips by name`);
    else if (clipNames.has(an.name)) add("rig", `${label}: duplicate clip name`);
    clipNames.add(an.name);
    if (!an.channels?.length) add("rig", `${label} has no channels`);
    let end = 0;
    for (const c of an.channels ?? []) {
      const s = an.samplers?.[c.sampler];
      if (!s) { add("rig", `${label} channel uses a sampler that does not exist`); continue; }
      if (c.target?.node === undefined || !nodes[c.target.node]) add("rig", `${label} animates node ${c.target?.node}, which does not exist`);
      if (!["translation", "rotation", "scale", "weights"].includes(c.target?.path)) add("rig", `${label} animates "${c.target?.path}", which is not a node property`);
      const inp = accessors[s.input], outp = accessors[s.output];
      if (!inp || !outp) { add("rig", `${label} sampler points at a missing accessor`); continue; }
      const per = s.interpolation === "CUBICSPLINE" ? 3 : 1;
      if (c.target?.path !== "weights" && outp.count !== inp.count * per) add("rig", `${label}: ${inp.count} keys but ${outp.count} values`);
      if (inp.max?.[0] !== undefined) end = Math.max(end, inp.max[0]);
    }
    const first = accessors[an.samplers?.[an.channels?.[0]?.sampler]?.input];
    if (first?.max && first.count > 1 && end <= 0) add("rig", `${label} lasts 0 s`);
  });
  if (CHAR && hasMesh && !skinned && clips.length) add("rig", `${clips.length} clips but no skin: ${name} cannot play them`);
  return out;
}

// weapon, tool, shield and armour pieces attach to the hero's hand and body: held items are unskinned, standing on and centred
// over the grip at the origin; armour is skinned onto the hero's own skeleton. `models` maps path -> { cls, bounds, joints[] }
export function attachChecks(models, heroPath = "models/shared_player_archer_a.glb") {
  const out = [];
  const hero = models.get(heroPath)?.joints;
  for (const [path, m] of models) {
    const file = path.split("/").pop();
    const held = file.match(HELD);
    if (held) {
      const kind = held[1];
      if (m.skinned) out.push({ path, rule: "attach", msg: "a held item must not be skinned: the hand socket moves it as one rigid piece" });
      else if (m.bounds) {
        const { lo, hi } = m.bounds, big = Math.max(...hi.map((h, k) => h - lo[k])), [min, max] = HELD_LENGTH[kind];
        if (big < min || big > max) out.push({ path, rule: "attach", msg: `${kind} is ${big.toPrecision(3)} m long, outside ${min}–${max} m: it will not look right in the hand` });
        if (lo[0] - GRIP_TOLERANCE > 0 || hi[0] + GRIP_TOLERANCE < 0 || lo[2] - GRIP_TOLERANCE > 0 || hi[2] + GRIP_TOLERANCE < 0)
          out.push({ path, rule: "attach", msg: `the grip (origin) is not under the model: footprint x ${lo[0].toFixed(2)}…${hi[0].toFixed(2)}, z ${lo[2].toFixed(2)}…${hi[2].toFixed(2)}; pivot the model at the grip` });
      }
    }
    if (ARMOUR.test(file)) {
      if (!m.skinned) out.push({ path, rule: "attach", msg: "armour must be skinned onto the hero skeleton: a rigid piece cannot follow the body" });
      else if (!hero) out.push({ path, rule: "attach", msg: `armour needs the hero skeleton (${heroPath}) to check its joints against` });
      else { const extra = m.joints.filter((n) => !hero.includes(n)); if (extra.length) out.push({ path, rule: "attach", msg: `joints ${extra.slice(0, 4).join(", ")}${extra.length > 4 ? "…" : ""} are not on the hero skeleton: they will not move` }); }
    }
  }
  return out;
}

// Skeleton and animation compatibility across files. A clip library is a .glb with clips and no mesh (shared_npc_anim_*): its
// channels bind to bones by name, and each library is written for one rig family (the KayKit names, the Mixamo names). A
// skinned model that carries no clips of its own is judged against each library on its own, never against their union:
//   every bone of at least one library present  -> it can borrow that family's clips: pass
//   some bones of a library, but not all        -> the same rig family with bones missing: the borrowed clips break
//   no bone of any library                      -> a different skeleton with nothing to play: it can only hold its bind pose
// The last two are failures; a model that is meant to hold its pose takes a listed, hash-pinned exception that says so.
export function rigChecks(models) {
  const out = [], libs = [...models].filter(([, m]) => m.isLibrary && m.targets?.length);
  for (const [path, m] of models) {
    if (!m.skinned || m.clips || m.isLibrary) continue;
    if (!libs.length) { out.push({ path, rule: "rig", msg: "skinned, with no clips of its own and no clip library (a .glb of clips without a mesh) to borrow from: it cannot move" }); continue; }
    const fit = libs.map(([lp, l]) => ({ lp, missing: l.targets.filter((t) => !m.joints.includes(t)), n: l.targets.length }));
    if (fit.some((f) => !f.missing.length)) continue;
    const near = fit.filter((f) => f.missing.length < f.n).sort((a, b) => a.missing.length - b.missing.length)[0];
    if (near) out.push({ path, rule: "rig", msg: `no clips of its own, and ${near.missing.length} bones that ${near.lp.split("/").pop()} animates are missing (${near.missing.slice(0, 4).join(", ")}${near.missing.length > 4 ? "…" : ""}): the borrowed clips cannot drive it` });
    else out.push({ path, rule: "rig", msg: "skinned, with no clips of its own and a skeleton no clip library animates (no bone name in common): it can only hold its bind pose" });
  }
  return out;
}
