# Build a game-ready warrior variant from the CC0 humanoids pack + Drive CC0 PBR sets.
import bpy, bmesh, sys, json, math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
A = json.loads(open(sys.argv[sys.argv.index("--")+1]).read())
ROOT = A["root"]; TEX = A["tex"]; OUT = A["out"]
cfg = json.load(open(ROOT + "/Data/human_face_config.json")); rig = json.load(open(ROOT + "/Data/human_rig.json"))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=ROOT + "/Models/Human_Body.fbx")
arm = bpy.data.objects["HumanRig"]
for o in list(bpy.data.objects):
    if o.type == "MESH" and o.name not in (A["head"], A["body"]): bpy.data.objects.remove(o)
head, body = bpy.data.objects[A["head"]], bpy.data.objects[A["body"]]
def hx(h): h = h.lstrip("#"); return tuple((int(h[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4))
# ---- shape weights
W = {}
for k in next(b for b in cfg["builds"] if b["tag"] == "MStrong")["keys"]: W[k["key"]] = W.get(k["key"], 0) + k["w"]
ft = next(f for f in cfg["faceTypes"] if f["name"] == "Rugged")
for s in ft["sliders"]:
    v = s["mean"]; k = s["name"] + ("_Pos" if v >= 0 else "_Neg"); W[k] = W.get(k, 0) + abs(v)
for k, v in A.get("extra", {}).items(): W[k] = W.get(k, 0) + v
W["Masculine"] = min(1.0, W.get("Masculine", 0) * ft["masc"])
# ---- garments
def take(fname, names):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=ROOT + "/Models/" + fname)
    new = [o for o in bpy.data.objects if o not in before]
    got = [o for o in new if o.type == "MESH" and o.name.split(".")[0] in names]
    for o in new:
        if o not in got: bpy.data.objects.remove(o)
    for o in got:
        o.name = o.name.split(".")[0]; o.parent = arm
        for m in o.modifiers:
            if m.type == "ARMATURE": m.object = arm
    return got
parts = []
for fname, names in A["garments"].items(): parts += take(fname, set(names))
meshes = [head, body] + parts
# ---- apply shape mixes
for o in meshes:
    if not o.data.shape_keys: continue
    kb = o.data.shape_keys.key_blocks
    for k, w in W.items():
        if k in kb: kb[k].value = w
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True)
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
# ---- bone offsets as new rest pose
D = {}
for key in rig["keys"]:
    w = W.get(key["key"], 0)
    if w:
        for b in key["bones"]: D[b["bone"]] = D.get(b["bone"], Vector()) + Vector(b["d"]) * w
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode="POSE")
def walk(b):
    if b.name in D:
        arm.pose.bones[b.name].matrix = Matrix.Translation(D[b.name]) @ b.matrix_local; bpy.context.view_layer.update()
    for c in b.children: walk(c)
for b in arm.data.bones:
    if not b.parent: walk(b)
bpy.ops.object.mode_set(mode="OBJECT")
for o in meshes:
    bpy.context.view_layer.objects.active = o
    mod = next(m for m in o.modifiers if m.type == "ARMATURE")
    bpy.ops.object.modifier_copy(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode="POSE")
bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode="OBJECT")
# ---- materials
def img(n, color=True):
    i = bpy.data.images.load(TEX + "/" + n)
    if not color: i.colorspace_settings.name = "Non-Color"
    return i
def pbr(name, base, orm=None, nrm=None, rough=0.6, metal=0.0, cull=True, alpha=False, factor=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    m.use_backface_culling = cull
    p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    if isinstance(base, str):
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(base); nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
        if alpha: nt.links.new(t.outputs["Alpha"], p.inputs["Alpha"])
    else: p.inputs["Base Color"].default_value = (*base, 1)
    if orm:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(orm, False)
        sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(t.outputs["Color"], sp.inputs[0])
        nt.links.new(sp.outputs[1], p.inputs["Roughness"]); nt.links.new(sp.outputs[2], p.inputs["Metallic"])
    if nrm:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(nrm, False)
        nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m
MAT = {
 "M_HumanPlate": (pbr("steel", "steel_c.png", "steel_orm.png", "steel_n.png"), A.get("uv_steel", 2.0)),
 "M_HumanMail": (pbr("mail", "mail_c.png", "mail_orm.png", "mail_n.png"), 8.0),
 "M_HumanLeather": (pbr("leather", "leather_c.png", "leather_orm.png", "leather_n.png"), 3.0),
 "M_HumanQuilt": (pbr("quilt", "quilt_c.png", rough=0.9), 6.0),
 "M_HumanCloth": (pbr("cloak", "cloak_c.png", rough=0.95, cull=False), 5.0),
 "M_HumanHairCards": (pbr("hair", "hair_c.png", rough=0.5, cull=False, alpha=True), 1.0),
 "M_HumanHair": (pbr("hair", "hair_c.png", rough=0.5, cull=False, alpha=True), 1.0),
 "M_HumanBody": (pbr("skin_body", hx(A["skin"]), rough=0.55), 1.0),
}
fur = pbr("fur", "fur_c.png", "fur_orm.png", "fur_n.png", cull=False)
def scale_uv(o, k):
    if k == 1.0 or not o.data.uv_layers: return
    for d in o.data.uv_layers.active.data: d.uv = d.uv * k
# ---- head colour bake (mask textures -> one colour map)
def head_bake():
    H = ROOT + "/Textures/"
    m = bpy.data.materials.new("skinbake"); m.use_nodes = True; nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    def tex(n):
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(H + n); t.image.colorspace_settings.name = "Non-Color"; t.image.alpha_mode = "CHANNEL_PACKED"
        sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(t.outputs["Color"], sp.inputs[0]); return sp
    a, b, c, d = tex("T_Head_MaskA.png"), tex("T_Head_MaskB.png"), tex("T_Head_MaskC.png"), tex("T_Head_MaskD.png")
    def mul(x, y, k):
        mm = nt.nodes.new("ShaderNodeMath"); mm.operation = "MULTIPLY"; nt.links.new(x, mm.inputs[0])
        if isinstance(y, float): mm.inputs[1].default_value = y
        else: nt.links.new(y, mm.inputs[1])
        m2 = nt.nodes.new("ShaderNodeMath"); m2.operation = "MULTIPLY"; m2.use_clamp = True; nt.links.new(mm.outputs[0], m2.inputs[0]); m2.inputs[1].default_value = k
        return m2.outputs[0]
    def mix(f, c1, c2):
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; nt.links.new(f, mx.inputs[0])
        if isinstance(c1, tuple): mx.inputs[6].default_value = (*c1, 1)
        else: nt.links.new(c1, mx.inputs[6])
        mx.inputs[7].default_value = (*c2, 1); return mx.outputs[2]
    col = mix(mul(a.outputs[0], 1.0, 0.55), hx(A["skin"]), hx("#a8584a"))
    col = mix(mul(d.outputs[0], 1.0, 0.35), col, hx("#7d4c33"))
    col = mix(mul(c.outputs[1], d.outputs[1], 2.4), col, hx("#2a1d14"))
    col = mix(mul(b.outputs[0], 1.0, 0.95), col, hx("#2a1d14"))
    zs = [v.co.z for v in head.data.vertices]; ys = [v.co.y for v in head.data.vertices]
    zt = max(zs); hl = zt - A.get("hairline", 0.075)
    geo = nt.nodes.new("ShaderNodeNewGeometry"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(geo.outputs["Position"], sp.inputs[0])
    r1 = nt.nodes.new("ShaderNodeMapRange"); r1.inputs[1].default_value = hl - 0.012; r1.inputs[2].default_value = hl + 0.012; nt.links.new(sp.outputs[2], r1.inputs[0])
    # back of the head: hair down to the nape
    yc = (min(ys) + max(ys)) / 2
    r2 = nt.nodes.new("ShaderNodeMapRange"); r2.inputs[1].default_value = yc + 0.02; r2.inputs[2].default_value = yc + 0.05; nt.links.new(sp.outputs[1], r2.inputs[0])
    r3 = nt.nodes.new("ShaderNodeMapRange"); r3.inputs[1].default_value = zt - 0.2; r3.inputs[2].default_value = zt - 0.17; nt.links.new(sp.outputs[2], r3.inputs[0])
    m23 = nt.nodes.new("ShaderNodeMath"); m23.operation = "MULTIPLY"; nt.links.new(r2.outputs[0], m23.inputs[0]); nt.links.new(r3.outputs[0], m23.inputs[1])
    mx2 = nt.nodes.new("ShaderNodeMath"); mx2.operation = "MAXIMUM"; nt.links.new(r1.outputs[0], mx2.inputs[0]); nt.links.new(m23.outputs[0], mx2.inputs[1])
    col = mix(mx2.outputs[0], col, hx(A.get("scalp", "#24180f")))
    em = nt.nodes.new("ShaderNodeEmission"); nt.links.new(col, em.inputs["Color"])
    nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    target = bpy.data.images.new("head_c", 1024, 1024); tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = target
    nt.nodes.active = tn
    slots = [s.material.name.split(".")[0] if s.material else "" for s in head.material_slots]
    skin_i = [i for i, n in enumerate(slots) if n == "M_HumanSkin"]
    old = [s.material for s in head.material_slots]
    eye = bpy.data.materials.new("eyetmp"); eye.use_nodes = True
    et = eye.node_tree.nodes.new("ShaderNodeTexImage"); et.image = bpy.data.images.new("eyedummy", 64, 64); eye.node_tree.nodes.active = et
    for i, s in enumerate(head.material_slots): s.material = m if i in skin_i else eye
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 4
    for x in bpy.context.selected_objects: x.select_set(False)
    head.select_set(True); bpy.context.view_layer.objects.active = head
    bpy.ops.object.bake(type="EMIT", margin=8)
    target.filepath_raw = TEX + "/head_c.png"; target.file_format = "PNG"; target.save()
    return target, slots
hc, hslots = head_bake()
skin_head = pbr("skin_head", "head_c.png", rough=0.55)
eyem = pbr("eye", "eye_c.png", rough=0.1)
for i, n in enumerate(hslots):
    head.material_slots[i].material = skin_head if n == "M_HumanSkin" else eyem
for o in [body] + parts:
    for i, s in enumerate(o.material_slots):
        n = s.material.name.split(".")[0] if s.material else ""
        if n in MAT: s.material = MAT[n][0]
    n0 = o.material_slots[0].material.name if o.material_slots else ""
    k = {"steel": MAT["M_HumanPlate"][1], "mail": 5.0, "leather": 3.0, "quilt": 6.0, "cloak": 5.0}.get(n0.split(".")[0], 1.0)
    scale_uv(o, k)
# body: drop bake-skip faces, then faces hidden under garments
def drop_faces(o, pred):
    bm = bmesh.new(); bm.from_mesh(o.data)
    kill = [f for f in bm.faces if pred(f)]
    bmesh.ops.delete(bm, geom=kill, context="FACES"); bm.to_mesh(o.data); bm.free()
skip = {i for i, s in enumerate(body.material_slots) if s.material and "Bake_Skip" in s.material.name}
drop_faces(body, lambda f: f.material_index in skip)
cover = [o for o in parts if not o.name.startswith(("Hair", "Beard", "Brows", "Cloth_Cloak", "Cloth_KnightCape"))]
if cover:
    bm = bmesh.new()
    for o in cover:
        t = o.data.copy(); t.transform(o.matrix_world); bm.from_mesh(t)
    tree = BVHTree.FromBMesh(bm)
    mw = body.matrix_world
    hidden = set()
    for v in body.data.vertices:
        p = mw @ v.co; n = (mw.to_3x3() @ v.normal).normalized()
        hit = tree.ray_cast(p + n * 0.001, n, A.get("cover_dist", 0.12))
        if hit[0] is not None: hidden.add(v.index)
    drop_faces(body, lambda f: all(v.index in hidden for v in f.verts))
for nm in A.get("drop", []):
    o = bpy.data.objects.get(nm)
    if o: bpy.data.objects.remove(o); parts = [p for p in parts if p.name != nm]
if len(body.data.polygons) < A.get("min_body", 40):
    bpy.data.objects.remove(body); body = None
# fur mantle: the cloak's top band, pushed out
cl = next((o for o in parts if o.name.startswith("Cloth_Cloak")), None)
if cl and A.get("fur", True):
    zs = [(cl.matrix_world @ v.co).z for v in cl.data.vertices]; top = max(zs)
    fm = cl.copy(); fm.data = cl.data.copy(); fm.name = "Fur_Mantle"; bpy.context.collection.objects.link(fm)
    lim = top - A.get("fur_band", 0.22)
    drop_faces(fm, lambda f: min((fm.matrix_world @ v.co).z for v in f.verts) < lim)
    bm = bmesh.new(); bm.from_mesh(fm.data)
    for v in bm.verts: v.co += v.normal * 0.025
    bm.to_mesh(fm.data); bm.free()
    fm.data.materials.clear(); fm.data.materials.append(fur)
    for d in fm.data.uv_layers.active.data: d.uv = d.uv * 0.7
    parts.append(fm)
# ---- a cloak hangs from the shoulders: its arm weights go to the clavicle, so arms held down (the game's
# rest) do not swing the chest-front of the cloak and fur up to the chin
for o in [x for x in parts if x.name.startswith(("Cloth_Cloak", "Cloth_KnightCape", "Fur_Mantle"))]:
    vg = {g.name: g for g in o.vertex_groups}
    for side in ("l", "r"):
        dst = vg.get(f"clavicle_{side}") or o.vertex_groups.new(name=f"clavicle_{side}")
        srcs = [vg[n] for n in (f"upperarm_{side}", f"lowerarm_{side}", f"xh_deltoid_{side}", f"hand_{side}") if n in vg]
        for v in o.data.vertices:
            moved = 0.0
            for g in v.groups:
                if any(g.group == sg.index for sg in srcs): moved += g.weight; g.weight = 0.0
            if moved > 0: dst.add([v.index], moved, "ADD")
# ---- decimate to targets
for nm, tgt in A.get("tris", {}).items():
    o = bpy.data.objects.get(nm)
    if not o: continue
    o.data.calc_loop_triangles(); n = len(o.data.loop_triangles)
    if n > tgt:
        d = o.modifiers.new("dec", "DECIMATE"); d.ratio = tgt / n
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_move_to_index(modifier="dec", index=0); bpy.ops.object.modifier_apply(modifier="dec")
# ---- report
rep = []; total = 0
for o in [x for x in bpy.data.objects if x.type == "MESH"]:
    o.data.calc_loop_triangles(); n = len(o.data.loop_triangles); total += n; rep.append((o.name, n))
print("TRIS", total, sorted(rep, key=lambda r: -r[1]))
# ---- rename bones to Mixamo names, drop unused bones
MAP = {"pelvis": "Hips", "spine_01": "Spine", "spine_02": "Spine1", "spine_03": "Spine2", "neck_01": "Neck", "head": "Head"}
for s, S in (("l", "Left"), ("r", "Right")):
    MAP.update({f"clavicle_{s}": f"{S}Shoulder", f"upperarm_{s}": f"{S}Arm", f"lowerarm_{s}": f"{S}ForeArm", f"hand_{s}": f"{S}Hand",
                f"thigh_{s}": f"{S}UpLeg", f"calf_{s}": f"{S}Leg", f"foot_{s}": f"{S}Foot", f"ball_{s}": f"{S}ToeBase"})
    for f, F in (("thumb", "Thumb"), ("index", "Index"), ("middle", "Middle"), ("ring", "Ring"), ("pinky", "Pinky")):
        for i in (1, 2, 3): MAP[f"{f}_0{i}_{s}"] = f"{S}Hand{F}{i}"
used = set()
for o in [x for x in bpy.data.objects if x.type == "MESH"]:
    gi = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups:
            if g.weight > 1e-4: used.add(gi[g.group])
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode="EDIT")
eb = arm.data.edit_bones
def needed(b):
    return b.name in used or b.name in MAP or b.name == "Root" or any(needed(c) for c in b.children)
for b in list(eb):
    if not needed(b): eb.remove(b)
bpy.ops.object.mode_set(mode="OBJECT")
for b in arm.data.bones:
    if b.name in MAP:
        old = b.name; b.name = "mixamorig:" + MAP[old]
print("BONES", len(arm.data.bones))
# ---- QC renders, then export
if A.get("render", True):
    sc = bpy.context.scene; sc.cycles.samples = A.get("samples", 32); sc.render.resolution_x, sc.render.resolution_y = 700, 1000
    sc.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]
    lp = nt.nodes.new("ShaderNodeLightPath"); tc = nt.nodes.new("ShaderNodeTexCoord"); sz = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Generated"], sz.inputs[0])
    mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; nt.links.new(sz.outputs[2], mr.inputs[0])
    rp = nt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.elements[0].color = (0.03, 0.03, 0.035, 1); rp.color_ramp.elements[1].position = 0.6; rp.color_ramp.elements[1].color = (0.8, 0.78, 0.75, 1)
    nt.links.new(mr.outputs[0], rp.inputs[0])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.inputs[7].default_value = (0.05, 0.055, 0.065, 1)
    nt.links.new(rp.outputs[0], mx.inputs[6]); nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0]); nt.links.new(mx.outputs[2], bg.inputs[0])
    for nm, e, rot in (("key", 4.0, (50, 0, -35)), ("rim", 3.5, (60, 0, 160)), ("fill", 0.8, (70, 0, 70))):
        ld = bpy.data.lights.new(nm, "SUN"); ld.energy = e; lo = bpy.data.objects.new(nm, ld); sc.collection.objects.link(lo); lo.rotation_euler = [math.radians(x) for x in rot]
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    for tag, ang, z, dist, lens in A.get("views", [["front", 0, 1.0, 3.6, 50], ["side", 90, 1.0, 3.6, 50], ["back", 180, 1.0, 3.6, 50], ["face", 20, 1.62, 1.1, 60]]):
        cam.lens = lens; a = math.radians(ang); co.location = (dist * math.sin(a), -dist * math.cos(a), z)
        co.rotation_euler = (Vector((0, 0, z)) - co.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{OUT}_{tag}.png"; bpy.ops.render.render(write_still=True)
for x in bpy.context.selected_objects: x.select_set(False)
ms = [o for o in bpy.data.objects if o.type == "MESH"]
for o in ms: o.select_set(True)
bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.join(); ms[0].name = A.get("mesh_name", "Warrior")
for x in bpy.context.selected_objects: x.select_set(False)
bpy.ops.export_scene.gltf(filepath=OUT + ".glb", export_format="GLB", export_skins=True, export_animations=False, export_morph=False,
                          export_yup=True, export_apply=False, export_image_format="AUTO")
bpy.ops.wm.save_as_mainfile(filepath=OUT + ".blend")
print("DONE", OUT)
