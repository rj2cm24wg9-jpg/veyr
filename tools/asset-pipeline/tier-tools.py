"""Pickaxe shapes for each tier and the stone hatchet. The hatchet is drawn blade to +x and turned to face +z in the game.

Tool shapes. The shapes are written out as their parameters (tine paths and turned
profiles) to web/src/game/play/tier-tools.data.ts and lofted again in tier-tools.ts: vertex data was too
heavy for the game bundle.

  blender -b --factory-startup -P tier-tools.py -- <out.data.ts> [preview.png]

Coordinates are the game's held-item frame: +y up the haft from the grip, the striking point towards +x.
"""
import bpy, bmesh, math, sys
from mathutils import Vector

WOOD = {"pale": 0x8a6a46, "ash": 0x6a4e34, "dark": 0x4a3524, "black": 0x2e2620}
parts = []  # (colour, metal, [triangles])
shapes = []  # the same parts as parameters, for the game


def tris_of(bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    out = [[tuple(v.co) for v in f.verts] for f in bm.faces]
    bm.free()
    return out


def add(colour, metal, rings):
    """Skin a list of rings (each the same number of points) into a closed solid."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(vs[0])
    bm.faces.new(vs[-1])
    parts.append((colour, metal, tris_of(bm)))


def turned(colour, metal, profile, sides=8):
    """A lathe about the haft: profile is (y, radius) from the bottom up."""
    shapes.append(("t", colour, metal, sides, [c for p in profile for c in p]))
    add(colour, metal, [[(r * math.cos(2 * math.pi * i / sides), y, r * math.sin(2 * math.pi * i / sides)) for i in range(sides)] for y, r in profile])


def arm(colour, metal, path):
    """A tine swept out from the haft: path is (x, y, half-height, half-depth)."""
    shapes.append(("a", colour, metal, 4, [c for p in path for c in p]))
    rings = []
    for k, (x, y, h, d) in enumerate(path):
        a, b = path[max(k - 1, 0)], path[min(k + 1, len(path) - 1)]
        t = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
        up = Vector((-t.y, t.x, 0))
        if up.y < 0:
            up = -up
        c = Vector((x, y, 0))
        rings.append([tuple(c + up * h), tuple(c + Vector((0, 0, d))), tuple(c - up * h), tuple(c - Vector((0, 0, d)))])
    add(colour, metal, rings)


def haft(colour, top=0.70, r=0.026):
    turned(colour, False, [(-0.11, r * 1.25), (-0.085, r * 1.05), (0.3, r * 0.92), (top, r)], 7)


def wraps(colour, ys, r=0.034):
    for y in ys:
        turned(colour, False, [(y - 0.012, r * 0.9), (y, r), (y + 0.012, r * 0.9)], 7)


def socket(colour, y=0.64, r=0.048, h=0.05):
    turned(colour, True, [(y - h, r * 0.82), (y - h * 0.6, r), (y + h * 0.6, r), (y + h, r * 0.8)], 8)


def strap(colour, z):
    """A flat iron strap down the haft."""
    shapes.append(("s", colour, True, 4, [z]))
    add(colour, True, [[(-0.012, y, z - 0.005), (0.012, y, z - 0.005), (0.012, y, z + 0.005), (-0.012, y, z + 0.005)] for y in (0.44, 0.6)])


def stone():
    haft(WOOD["pale"])
    # a knapped flint lashed on: blunt, lumpy and short
    arm(0x77726a, False, [(-0.09, 0.625, 0.028, 0.03), (-0.04, 0.65, 0.05, 0.042), (0.03, 0.648, 0.044, 0.036), (0.11, 0.628, 0.036, 0.028), (0.19, 0.59, 0.008, 0.008)])
    wraps(0xb59a55, [0.6, 0.624, 0.672], 0.044)
    wraps(0x3c2a1c, [0.02, 0.05], 0.031)


def copper():
    haft(WOOD["pale"])
    c = 0xc46a3a
    socket(c, r=0.042, h=0.042)
    arm(c, True, [(0.02, 0.645, 0.032, 0.024), (0.11, 0.645, 0.026, 0.019), (0.19, 0.615, 0.016, 0.012), (0.25, 0.565, 0.002, 0.002)])
    arm(c, True, [(-0.02, 0.645, 0.03, 0.026), (-0.09, 0.64, 0.028, 0.028)])
    wraps(0x3c2a1c, [0.0, 0.03, 0.06], 0.031)


def bronze():
    haft(WOOD["ash"])
    c = 0xb59440
    socket(c)
    for s in (1, -1):
        arm(c, True, [(s * 0.02, 0.648, 0.036, 0.026), (s * 0.11, 0.652, 0.028, 0.02), (s * 0.19, 0.628, 0.018, 0.013), (s * 0.26, 0.578, 0.002, 0.002)])
    turned(c, True, [(0.69, 0.034), (0.72, 0.03), (0.745, 0.008)], 8)
    turned(c, True, [(-0.13, 0.026), (-0.108, 0.04), (-0.095, 0.032)], 8)
    wraps(0x6a3a26, [0.0, 0.03, 0.06, 0.09], 0.032)


def iron():
    haft(WOOD["ash"], r=0.028)
    c, band = 0x9a9ea4, 0x55585e
    socket(band, r=0.054, h=0.062)
    # a long point one side and a broad adze the other
    arm(c, True, [(0.03, 0.65, 0.04, 0.028), (0.13, 0.658, 0.032, 0.022), (0.23, 0.632, 0.021, 0.015), (0.32, 0.565, 0.002, 0.002)])
    arm(c, True, [(-0.03, 0.65, 0.032, 0.028), (-0.11, 0.646, 0.022, 0.034), (-0.17, 0.62, 0.014, 0.056), (-0.205, 0.585, 0.004, 0.062)])
    turned(band, True, [(0.70, 0.034), (0.725, 0.038), (0.75, 0.028), (0.765, 0.008)], 8)
    turned(band, True, [(0.49, 0.031), (0.5, 0.037), (0.53, 0.037), (0.54, 0.031)], 8)
    turned(band, True, [(-0.135, 0.03), (-0.11, 0.042), (-0.092, 0.034)], 8)
    wraps(0x2e221a, [0.0, 0.028, 0.056, 0.084, 0.112], 0.033)


def steel():
    haft(WOOD["dark"], top=0.71, r=0.028)
    c, band = 0xdfe4ea, 0x7c838c
    socket(band, r=0.052, h=0.06)
    for s, reach in ((1, 0.36), (-1, 0.30)):
        arm(c, True, [(s * 0.03, 0.652, 0.042, 0.022), (s * 0.13, 0.672, 0.03, 0.017), (s * reach * 0.72, 0.65, 0.019, 0.011), (s * reach, 0.572, 0.0015, 0.0015)])
    # langets running down the haft, and a top spike
    for z in (0.028, -0.028):
        strap(band, z)
    turned(c, True, [(0.70, 0.022), (0.74, 0.014), (0.81, 0.001)], 6)
    turned(band, True, [(-0.15, 0.012), (-0.115, 0.042), (-0.092, 0.034)], 8)
    wraps(0x23303c, [0.0, 0.027, 0.054, 0.081, 0.108, 0.135], 0.034)


def heavy(c, edge, band, wood):
    haft(wood, top=0.72, r=0.031)
    socket(band, r=0.064, h=0.072)
    for s, reach in ((1, 0.37), (-1, 0.31)):
        arm(c, True, [(s * 0.04, 0.652, 0.056, 0.032), (s * 0.15, 0.682, 0.045, 0.026), (s * reach * 0.76, 0.652, 0.029, 0.017), (s * reach, 0.55, 0.002, 0.002)])
        # a bright ground edge on the last of each tine
        arm(edge, True, [(s * reach * 0.82, 0.628, 0.02, 0.019), (s * (reach + 0.012), 0.54, 0.001, 0.001)])
        # a tooth under the tine
        arm(c, True, [(s * 0.13, 0.64, 0.024, 0.016), (s * 0.155, 0.56, 0.001, 0.001)])
    turned(edge, True, [(0.71, 0.03), (0.76, 0.019), (0.85, 0.001)], 6)
    turned(band, True, [(0.47, 0.034), (0.482, 0.043), (0.52, 0.043), (0.532, 0.034)], 8)
    turned(band, True, [(-0.17, 0.008), (-0.13, 0.05), (-0.095, 0.038)], 8)
    wraps(0x5a2620, [0.0, 0.027, 0.054, 0.081, 0.108, 0.135], 0.037)


def blackiron():
    heavy(0x4a4c56, 0xb9bfc8, 0xb89244, WOOD["black"])


def soulbreaker():
    heavy(0x44504a, 0xd8d0b8, 0x4f8a78, WOOD["black"])


def stone_hatchet():
    haft(0x7a5e40, 0.41)
    wraps(0x4a3424, [0.0, 0.03, 0.06], 0.031)
    # a knapped flint wedge through a split haft: blunt poll behind, pale chipped edge ahead
    arm(0x77726a, False, [(-0.085, 0.355, 0.03, 0.025), (-0.02, 0.36, 0.06, 0.042), (0.07, 0.355, 0.07, 0.028), (0.13, 0.348, 0.085, 0.014)])
    arm(0xa9a496, False, [(0.129, 0.348, 0.085, 0.014), (0.175, 0.342, 0.05, 0.002)])
    # sinew lashing above and below the head
    for y in (0.27, 0.415):
        turned(0x8a7a5c, False, [(y, 0.02), (y + 0.008, 0.034), (y + 0.026, 0.034), (y + 0.034, 0.02)], 7)


TOOLS = [
    ("wpn_stone_pick", stone), ("wpn_copper_pick", copper), ("wpn_home_bronze_pick", bronze), ("wpn_iron_pick", iron),
    ("wpn_home_steel_pick", steel), ("wpn_home_blackiron_pick", blackiron), ("wpn_soulbreaker_pick", soulbreaker),
    ("wpn_stone_hatchet", stone_hatchet),
]

args = sys.argv[sys.argv.index("--") + 1:]
out, preview = args[0], args[1] if len(args) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
built, table = {}, {}
for pid, fn in TOOLS:
    parts.clear()
    shapes.clear()
    fn()
    built[pid] = list(parts)
    table[pid] = list(shapes)

with open(out, "w") as f:
    f.write("// Generated by tools/asset-pipeline/tier-tools.py (Blender). Do not edit by hand.\n")
    f.write("// [t]urned about the haft (y, radius…), [a]rm swept out (x, y, half-height, half-depth…), [s]trap (z)\n")
    f.write('export type ToolShape = ["t" | "a" | "s", number, 0 | 1, number, number[]];\n')
    f.write("export const TIER_TOOLS: Record<string, ToolShape[]> = {\n")
    for pid, ss in table.items():
        rows = [f'["{k}",0x{colour:06x},{int(metal)},{sides},[{",".join(f"{round(v, 3):g}" for v in data)}]]' for k, colour, metal, sides, data in ss]
        f.write(f"  {pid}: [{','.join(rows)}],\n")
        print(pid, sum(len(t) for _, _, t in built[pid]), "tris")
    f.write("};\n")

if preview:
    scene = bpy.context.scene
    lin = lambda c: tuple(((c >> s & 255) / 255) ** 2.2 for s in (16, 8, 0)) + (1,)
    for i, (pid, ps) in enumerate(built.items()):
        for colour, metal, tris in ps:
            me = bpy.data.meshes.new(pid)
            # game (x, y up, z) -> Blender (x, -z, y up)
            me.from_pydata([(v[0] + i * 0.8, -v[2], v[1]) for t in tris for v in t], [], [(j, j + 1, j + 2) for j in range(0, len(tris) * 3, 3)])
            m = bpy.data.materials.new("m")
            m.use_nodes = True
            b = m.node_tree.nodes["Principled BSDF"]
            b.inputs["Base Color"].default_value = lin(colour)
            b.inputs["Metallic"].default_value = 0.45 if metal else 0
            b.inputs["Roughness"].default_value = 0.45 if metal else 0.85
            me.materials.append(m)
            scene.collection.objects.link(bpy.data.objects.new(pid, me))
    cam = bpy.data.cameras.new("c")
    cam.type = "ORTHO"
    cam.ortho_scale = 0.8 * len(built) + 0.1
    co = bpy.data.objects.new("c", cam)
    co.location = (0.8 * (len(built) - 1) / 2, -6, 0.36)
    co.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(co)
    scene.camera = co
    for e, rot in ((3.0, (0.9, 0.3, 0.3)), (1.2, (1.3, -0.8, -0.6))):
        l = bpy.data.lights.new("s", "SUN")
        l.energy = e
        o = bpy.data.objects.new("s", l)
        o.rotation_euler = rot
        scene.collection.objects.link(o)
    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.045, 0.035, 0.05, 1)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 1750, 380
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = preview
    bpy.ops.render.render(write_still=True)
