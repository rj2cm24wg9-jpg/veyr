# Rebuilds the playable hero from the untouched Meshy source (MESHY-21 archer, CC BY 4.0). Headless Blender 5.3:
#   blender -b --python build_hero.py -- <source.glb> <out-dir>
# Writes hero.glb: the full body `hero` and the Low-tier body `hero_lod1` on one skeleton (then: optimize-hero.mjs). What it changes, and why:
#   - keeps the source's own triangles: the old build thinned a mesh that was split along every UV seam, which tore it
#   - cuts away the bow, quiver and cape that were fused to the back; a new cape hangs on three bones of its own,
#     and a separate quiver can be shown or left out, so the back shows only what is carried
#   - curls the open hands into a grip
#   - bakes ambient occlusion into the colour, warms the chalk-white face, and drops the self-lit material
#   - marks every face with the armour slot it belongs to (`_region`), which engine/hero.ts uses to dress the body
# The skeleton's own bones, their rest pose and all 11 clips are left as they were: NPCs borrow them.
import sys, os, math
import bpy, bmesh
import numpy as np
from mathutils import Vector

SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
os.makedirs(OUT, exist_ok=True)
SKIN, HOOD, CHEST, HANDS, LEGS, FEET, CAPE, QUIVER = range(1, 9)
LOD1_TRIS = 3300
rng = np.random.default_rng(21)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC, bone_heuristic="BLENDER")
for o in [o for o in bpy.data.objects if o.name.startswith("Icosphere")]:
    bpy.data.objects.remove(o)
body = bpy.data.objects["char1"]
arm = body.parent
M = body.matrix_world.copy()
MI = M.inverted()
U = MI.to_scale().x  # mesh units per metre
arm.data.pose_position = "REST"

img = next(i for i in bpy.data.images if i.size[0] > 1)
W, H = img.size
tex = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)

# ---------- cut the fused bow, quiver and cape away ----------
bm = bmesh.new()
bm.from_mesh(body.data)
uvl = bm.loops.layers.uv.active


def colour(f):
    u = sum((l[uvl].uv for l in f.loops), Vector((0, 0))) / len(f.loops)
    return tex[int(u.y % 1 * H) % H, int(u.x % 1 * W) % W, :3]


def is_green(c):
    return (c[1] - max(c[0], c[2])) / max(c[1], 1e-3) > 0.12


kill = []
for f in bm.faces:
    x, y, z = M @ f.calc_center_median()
    green = is_green(colour(f))
    if ((y > (0.09 if abs(x) < 0.15 or z < 1.2 else 0.125) and abs(x) < 0.45 and z < 1.36) or (not green and y > 0.05 and abs(x) < 0.45 and z > 1.30)
            or (not green and z > 1.45 and abs(x) > 0.13) or (z < 1.2 and abs(x) > 0.24 and y > 0.04)):
        kill.append(f)


def raster(faces, size=512):
    grid = np.zeros((size, size), bool)
    for f in faces:
        p = np.array([l[uvl].uv[:] for l in f.loops]) * size
        lo, hi = np.floor(p.min(0)).astype(int), np.ceil(p.max(0)).astype(int)
        for j in range(max(lo[1], 0), min(hi[1] + 1, size)):
            for i in range(max(lo[0], 0), min(hi[0] + 1, size)):
                q, s = np.array([i + 0.5, j + 0.5]), []
                for k in range(3):
                    a, b = p[k], p[(k + 1) % 3]
                    s.append(((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / max(1e-6, np.hypot(*(b - a))))
                grid[j, i] |= min(s) >= -1.5 or max(s) <= 1.5
    return grid


gone = set(kill)
used = raster([f for f in bm.faces if f not in gone])
bmesh.ops.delete(bm, geom=kill, context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 * U)
# crumbs left by the cut
seen, crumbs = set(), []
for v in bm.verts:
    if v in seen:
        continue
    stack, isl = [v], []
    seen.add(v)
    while stack:
        a = stack.pop()
        isl.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in seen:
                seen.add(b)
                stack.append(b)
    if len(isl) < 60 and (M @ isl[0].co).y > 0.02:
        crumbs += isl
bmesh.ops.delete(bm, geom=crumbs, context="VERTS")
# close the small holes; a new face takes the texture of its neighbours
filled = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=14)["faces"]
filled = bmesh.ops.triangulate(bm, faces=filled)["faces"]
new = set(filled)
for f in filled:
    near = [l for v in f.verts for l in v.link_loops if l.face not in new]
    if near:
        for l in f.loops:
            l[uvl].uv = near[0][uvl].uv
print("cut", len(kill), "crumbs", len(crumbs), "filled", len(filled), "left", len(bm.faces))

# ---------- hands: curl the flat fingers into a grip ----------
dl = bm.verts.layers.deform.active
gi = {g.name.replace("mixamorig:", ""): g.index for g in body.vertex_groups}


def bone(name):
    return arm.matrix_world @ arm.data.bones["mixamorig:" + name].head_local


for side, s in (("Left", 1), ("Right", -1)):
    w0 = bone(side + "Hand")
    hv = [v for v in bm.verts if v[dl].get(gi[side + "Hand"], 0) > 0.4]
    P = {v: M @ v.co for v in hv}
    reach = max(s * (p.x - w0.x) for p in P.values())
    knuckle = 0.50 * reach
    top = np.median([p.z for p in P.values() if s * (p.x - w0.x) > knuckle])
    print("grip", side, "along", round(knuckle, 3), "palmward", round(w0.z - (top - (reach - knuckle) / 2.15), 3))  # realskin.ts MOUNT
    for v, p in P.items():
        d = s * (p.x - w0.x)
        if d <= knuckle:
            continue
        thumb = p.y < w0.y - 0.045 and d < 0.8 * reach  # stands off to the front: wrap it less
        L = reach - knuckle
        A = 1.0 if thumb else 2.15
        r = L / A
        a = (d - knuckle) / L * A
        h = p.z - top
        v.co = MI @ Vector((w0.x + s * (knuckle + (r + h) * math.sin(a)), p.y + (0.018 if thumb else 0), top - r + (r + h) * math.cos(a)))

# ---------- armour regions ----------
reg = bm.faces.layers.int.new("region")
names = {i: n for n, i in gi.items()}
for f in bm.faces:
    score = {}
    for v in f.verts:
        for g, w in v[dl].items():
            score[names[g]] = score.get(names[g], 0) + w
    b = max(score, key=score.get)
    c, (x, y, z) = colour(f), M @ f.calc_center_median()
    green = is_green(c)
    if b in ("Head", "Neck", "HeadTop_End", "headfront"):
        r = HOOD if green or y > -0.02 else SKIN
    elif b.endswith("Hand") or b.endswith("ForeArm"):
        r = HANDS if not green else 0
    elif b.endswith("UpLeg") or b == "Hips":
        r = LEGS
    elif b.endswith("Leg"):
        r = LEGS if z > 0.44 and green else FEET
    elif b.endswith("Foot") or b.endswith("ToeBase"):
        r = FEET
    else:
        r = 0 if green else CHEST  # the cowl and sleeves are cloth: they take the coat colour
    f[reg] = r

# ---------- where the new cloth is painted: the largest square of the atlas nothing uses any more ----------
free = ~used
best, sq = (0, 0, 0), np.zeros(free.shape, int)
for j in range(1, 512):
    for i in range(1, 512):
        if free[j, i]:
            sq[j, i] = 1 + min(sq[j - 1, i], sq[j, i - 1], sq[j - 1, i - 1])
            if sq[j, i] > best[0]:
                best = (sq[j, i], i, j)
n, i1, j1 = best
u0, v0, span = (i1 - n + 3) / 512, (j1 - n + 3) / 512, (n - 5) / 512
print("free square", n, "of 512")
px0, py0, ps = int(u0 * W), int(v0 * H), int(span * W)
yy, xx = np.mgrid[0:ps, 0:ps] / ps  # yy 0 at the hem, 1 at the shoulders
folds = 0.5 + 0.5 * np.sin(xx * 2 * math.pi * 3.6 + 1.6 * np.sin(yy * 2.6 + xx * 2)) * (0.9 - 0.6 * yy)
blot = np.zeros((ps, ps))
for _ in range(90):
    cx, cy, rr, amp = rng.random(), rng.random(), rng.uniform(0.05, 0.22), rng.uniform(-1, 1)
    blot += amp * np.exp(-(((xx - cx) / rr) ** 2 + ((yy - cy) / (rr * 2)) ** 2))
shade = 0.90 + 0.16 * folds + 0.05 * blot - 0.22 * np.clip(1 - yy / 0.22, 0, 1)
paint = np.stack([0.235 * shade, 0.375 * shade, 0.215 * shade], -1)
hem = np.clip(1 - yy / 0.10, 0, 1)[..., None] * (0.55 + 0.45 * blot.clip(0, 1))[..., None]
paint = paint * (1 - 0.45 * hem) + np.array([0.20, 0.16, 0.12]) * 0.45 * hem  # road mud on the hem
edge = ((xx < 0.03) | (xx > 0.97))[..., None]
paint = np.where(edge, paint * 0.72, paint)
sw = int(ps * 0.12)  # swatches along the top edge for the quiver
for k, col in enumerate([(0.33, 0.21, 0.14), (0.20, 0.13, 0.09), (0.74, 0.70, 0.60), (0.45, 0.32, 0.18)]):
    paint[ps - sw:, k * sw:(k + 1) * sw] = col
tex[py0:py0 + ps, px0:px0 + ps, :3] = paint.clip(0, 1)


def swatch(k):
    return Vector((u0 + span * 0.12 * (k + 0.5), v0 + span * 0.94))


# ---------- the cape ----------
CZ = [1.40, 1.08, 0.74, 0.40]  # joints of the cape bones, top to hem
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
AI = arm.matrix_world.inverted()


def cape_y(t):  # how far behind the spine it hangs, t 0 shoulders .. 1 hem
    return 0.086 + 0.070 * min(1, t * 8) + 0.02 * t


prev = arm.data.edit_bones["mixamorig:Spine2"]
for k in range(3):
    b = arm.data.edit_bones.new(f"cape_{k + 1}")
    t0, t1 = [(CZ[0] - z) / (CZ[0] - CZ[3]) for z in (CZ[k], CZ[k + 1])]
    b.head = AI @ Vector((0, cape_y(t0), CZ[k]))
    b.tail = AI @ Vector((0, cape_y(t1), CZ[k + 1]))
    b.parent = prev
    prev = b
bpy.ops.object.mode_set(mode="OBJECT")
for nme in ("cape_1", "cape_2", "cape_3"):
    gi[nme] = body.vertex_groups.new(name=nme).index

NX, NY = 12, 13
TATTER = [0.05, -0.01, 0.03, 0.0, 0.085, 0.015, -0.02, 0.025, 0.0, 0.10, 0.02, -0.015, 0.06]
rows = []
for j in range(NY + 1):
    t = j / NY
    row = []
    for i in range(NX + 1):
        s = i / NX * 2 - 1
        half = 0.150 + 0.110 * min(1, t * 13) - 0.030 * min(1, max(0, t * 5 - 0.5)) + 0.070 * t  # gathered at the cowl, over the shoulders, then falling free
        z = CZ[0] + 0.06 - (CZ[0] - CZ[3] + 0.06) * t - 0.045 * abs(s) ** 2 * (1 - t)
        if j == NY:
            z += TATTER[i]  # the tattered hem
        wave = (0.016 * math.sin(s * math.pi * 1.9 + 0.6) + 0.008 * math.sin(s * math.pi * 3.3 + 2 + t * 2)) * t ** 0.7
        wrap = -0.075 * abs(s) ** 2.4 * (1 - 0.45 * t) * min(1, 0.5 + t * 4)  # the sides come round the shoulders and hips
        v = bm.verts.new(MI @ Vector((half * s, cape_y(t) + wave + wrap, z)))
        # weights: shoulders at the top, then down the three cape bones
        k = min(2.999, max(0, (CZ[0] - z) / (CZ[0] - CZ[1])))
        ws = {gi["Spine2"]: max(0, 1 - t * 9)}
        for q in range(3):
            ws[gi[f"cape_{q + 1}"]] = max(0, 1 - abs(k - (q + 0.5))) if 0.5 < k < 2.5 else (1 if q == int(k > 1.5) * 2 else 0)
        rest = 1 - ws[gi["Spine2"]]
        tot = sum(w for g, w in ws.items() if g != gi["Spine2"]) or 1
        for g, w in ws.items():
            w = w if g == gi["Spine2"] else w / tot * rest
            if w > 0.001:
                v[dl][g] = w
        row.append((v, Vector((u0 + span * (0.02 + 0.96 * i / NX), v0 + span * (0.86 - 0.85 * t)))))
    rows.append(row)
for j in range(NY):
    for i in range(NX):
        a, b, c, d = rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]
        for tri in (((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d))):
            f = bm.faces.new([q[0] for q in tri])
            f[reg] = CAPE
            for l, q in zip(f.loops, tri):
                l[uvl].uv = q[1]


# ---------- the quiver, slung across the back over the cape ----------
def tube(path, radii, sides, sw_, region, weights, cap=True):
    rings, ax = [], (path[-1] - path[0]).normalized()
    e1 = ax.cross(Vector((1, 0, 0))).normalized()
    e2 = ax.cross(e1)
    for p, r in zip(path, radii):
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            v = bm.verts.new(MI @ (p + (e1 * math.cos(a) + e2 * math.sin(a)) * r))
            for g, w in weights.items():
                v[dl][gi[g]] = w
            ring.append(v)
        rings.append(ring)
    fs = []
    for q, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(sides):
            f = bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            fs.append((f, sw_[min(q, len(sw_) - 1)]))
    if cap:
        fs += [(bm.faces.new(rings[0][::-1]), sw_[0]), (bm.faces.new(rings[-1]), 1)]
    for f, k in fs:
        f[reg] = region
        for l in f.loops:
            l[uvl].uv = swatch(k)


qa, qb = Vector((0.085, 0.235, 0.98)), Vector((-0.125, 0.19, 1.45))
S2 = {"Spine2": 1.0}
at = lambda t: qa.lerp(qb, t)
tube([at(0), at(0.03), at(0.12), at(0.13), at(0.88), at(0.89), at(1)], [0.036, 0.046, 0.048, 0.044, 0.052, 0.057, 0.058], 8, [1, 1, 1, 0, 1, 1], QUIVER, S2)
d = (qb - qa).normalized()
side1 = d.cross(Vector((0, 1, 0))).normalized()
side2 = d.cross(side1)
for k in range(6):
    a = 2 * math.pi * k / 5
    off = (side1 * math.cos(a) + side2 * math.sin(a)) * (0.029 if k < 5 else 0)
    top_ = 0.12 + 0.03 * rng.random()
    p0, p1 = at(0.9) + off, at(1) + off * 1.35 + d * top_
    tube([p0, p1], [0.0042, 0.0042], 3, [3], QUIVER, S2, cap=False)
    for m in range(3):
        b_ = 2 * math.pi * m / 3 + k
        o_ = (side1 * math.cos(b_) + side2 * math.sin(b_)) * 0.02
        f = bm.faces.new([bm.verts.new(MI @ q) for q in (p1 - d * 0.075, p1 - d * 0.062 + o_, p1 - d * 0.008 + o_, p1 - d * 0.004)])
        for v in f.verts:
            v[dl][gi["Spine2"]] = 1.0
        f[reg] = QUIVER
        for l in f.loops:
            l[uvl].uv = swatch(2)

bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f[reg] in (QUIVER,)])
me = body.data
bm.to_mesh(me)
bm.free()
me.update()
if "custom_normal" in me.attributes:
    me.attributes.remove(me.attributes["custom_normal"])
me.shade_smooth()
me.set_sharp_from_angle(angle=math.radians(48))

# ---------- texture: occlusion, colour ----------
ao = bpy.data.images.new("ao", 1024, 1024, float_buffer=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 48
sc.world = bpy.data.worlds.new("w")
sc.world.light_settings.distance = 0.28
mat = bpy.data.materials.new("hero")
mat.use_nodes = True
nt = mat.node_tree
bsdf = next(k for k in nt.nodes if k.type == "BSDF_PRINCIPLED")
node = nt.nodes.new("ShaderNodeTexImage")
node.image = ao
nt.nodes.active = node
me.materials.clear()
me.materials.append(mat)
# the quiver is optional and the cape swings, so neither darkens the back
hid = bpy.data.objects.new("bake", me.copy())
sc.collection.objects.link(hid)
hid.matrix_world = M
b2 = bmesh.new()
b2.from_mesh(hid.data)
r2 = b2.faces.layers.int["region"]
bmesh.ops.delete(b2, geom=[f for f in b2.faces if f[r2] in (QUIVER, CAPE)], context="FACES")
b2.to_mesh(hid.data)
body.hide_render = True
bpy.ops.object.select_all(action="DESELECT")
hid.select_set(True)
bpy.context.view_layer.objects.active = hid
sc.render.bake.margin = 6
ao.generated_color = (1, 1, 1, 1)
bpy.ops.object.bake(type="AO", use_clear=False)
bpy.data.objects.remove(hid)
body.hide_render = False
A = np.array(ao.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)[..., 0].repeat(2, 0).repeat(2, 1)
A[py0:py0 + ps, px0:px0 + ps] = 1
rgb = tex[..., :3]
lum = rgb @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
skin = np.clip((lum - 0.45) / 0.15, 0, 1) * np.clip((r - b - 0.04) / 0.08, 0, 1) * np.clip((r - g - 0.02) / 0.05, 0, 1)
warm = np.stack([r * 0.88, g * 0.76, b * 0.66], -1)
rgb = rgb * (1 - skin[..., None]) + warm * skin[..., None]
# pale cloth panels go from yellow-green to bone
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
bone_ = np.clip((lum - 0.36) / 0.12, 0, 1) * np.clip((np.minimum(r, g) - b - 0.05) / 0.08, 0, 1) * (1 - skin)
pale = np.stack([lum * 1.06, lum * 0.97, lum * 0.80], -1)
rgb = rgb * (1 - bone_[..., None]) + pale * bone_[..., None]
mid = np.clip(1.12 * (rgb - 0.30) + 0.30, 0, 1)  # a little more contrast between the painted planes
k = (0.42 + 0.58 * np.clip(A, 0, 1) ** 1.1)[..., None]
rgb = mid * k + np.array([0.030, 0.018, 0.040]) * (1 - k)  # shadows lean violet, not black
tex[..., :3] = rgb.clip(0, 1)
base = bpy.data.images.new("hero_base", W, H)
base.pixels = tex.ravel().tolist()
base.filepath_raw = os.path.join(OUT, "hero_base.png")
base.file_format = "PNG"
base.save()
node.image = base
nt.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Metallic"].default_value = 0
bsdf.inputs["Roughness"].default_value = 0.86
mat.use_backface_culling = False

# regions as a per-vertex float the exporter writes out (it splits vertices where regions meet)
def write_region(me):
    f = np.zeros(len(me.polygons), int)
    me.attributes["region"].data.foreach_get("value", f)
    at_ = me.attributes.new("_REGION", "FLOAT", "CORNER")
    at_.data.foreach_set("value", np.repeat(f, 3).astype(np.float32))
    me.attributes.remove(me.attributes["region"])


body.name = me.name = "hero"
# Low tier: the same body thinned while its seams are still joined, so nothing tears. It rides in the same file and
# on the same skeleton, so no tier downloads the clips twice.
low = body.copy()
low.data = me.copy()
low.name = low.data.name = "hero_lod1"
sc.collection.objects.link(low)
b3 = bmesh.new()
b3.from_mesh(low.data)
rl = b3.faces.layers.int["region"]
bmesh.ops.delete(b3, geom=[f for f in b3.faces if f[rl] == QUIVER], context="FACES")
b3.to_mesh(low.data)
b3.free()
md = low.modifiers.new("d", "DECIMATE")
md.ratio = LOD1_TRIS / len(low.data.polygons)
md.use_collapse_triangulate = True
low.modifiers.move(len(low.modifiers) - 1, 0)
bpy.ops.object.select_all(action="DESELECT")
low.select_set(True)
bpy.context.view_layer.objects.active = low
bpy.ops.object.modifier_apply(modifier="d")
low.data.shade_smooth()
low.data.set_sharp_from_angle(angle=math.radians(55))
for o in (body, low):
    write_region(o.data)
    print("TRIS", o.name, len(o.data.polygons))

arm.data.pose_position = "POSE"
for o in bpy.data.objects:
    o.select_set(o in (arm, body, low))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "hero.glb"), export_format="GLB", use_selection=True, export_yup=True, export_attributes=True,
                          export_animation_mode="ACTIONS", export_force_sampling=True, export_optimize_animation_size=True, export_image_format="AUTO",
                          export_def_bones=False, export_rest_position_armature=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "hero.blend"), compress=True)
