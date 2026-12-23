# A haunch on a spit, axis along X, lifted to stand on y = 0 (the asset gate); the game lowers it again to turn it about
# that axis. Own work, CC0. Run: blender --background --python scripts/model-roast.py -- public/models/over_prop_roast_a.glb
import bpy, math, random, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)
def mat(name, rgb, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    return m
def paint(o, base, dark):
    col = o.data.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for p in o.data.polygons:
        for li in p.loop_indices:
            v = o.data.vertices[o.data.loops[li].vertex_index].co
            k = 0.5 + 0.5 * math.sin(v.x * 23 + v.z * 9) * math.cos(v.y * 17)
            char = max(0.0, -v.z / 0.2)
            t = min(1.0, k * 0.55 + char * 0.6)
            col.data[li].color = (*[base[i] * (1 - t) + dark[i] * t for i in range(3)], 1)
def vmat():
    m = mat("roast", (1, 1, 1), 0.55); n = m.node_tree.nodes; a = n.new("ShaderNodeVertexColor"); a.layer_name = "Col"
    m.node_tree.links.new(a.outputs["Color"], n["Principled BSDF"].inputs["Base Color"]); return m
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
o = bpy.context.object
for v in o.data.vertices:
    taper = 1.0 - 0.34 * max(0.0, v.co.x)              # thinner toward the shank
    lump = 1 + random.uniform(-0.07, 0.07)
    v.co = Vector((v.co.x * 0.34, v.co.y * 0.19 * taper * lump, v.co.z * 0.18 * taper * lump))
meat = vmat(); o.data.materials.append(meat); paint(o, (0.36, 0.13, 0.045), (0.07, 0.025, 0.012))
parts = [o]
def cyl(r, d, x, m, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=r, radius2=r if r2 is None else r2, depth=d, location=(x, 0, 0), rotation=(0, math.pi / 2, 0))
    c = bpy.context.object; c.data.materials.append(m); parts.append(c); return c
bone = mat("bone", (0.62, 0.53, 0.38), 0.7)
cyl(0.045, 0.2, 0.38, bone, 0.032)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.058, location=(0.49, 0, 0)); k = bpy.context.object; k.data.materials.append(bone); parts.append(k)
twine = mat("twine", (0.25, 0.17, 0.08), 0.9)
for x, r in ((-0.15, 0.186), (0.05, 0.19)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.011, major_segments=14, minor_segments=4, location=(x, 0, 0), rotation=(0, math.pi / 2, 0))
    t = bpy.context.object; t.data.materials.append(twine); parts.append(t)
# one material for the whole piece (one draw call): bone and twine are painted into the vertex colours too
for p in parts:
    if p is o: continue
    flat = tuple(p.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value)
    col = p.data.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for c in col.data: c.color = flat
    p.data.materials.clear(); p.data.materials.append(meat)
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = o
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join(); o.name = "over_prop_roast_a"
o.data.calc_loop_triangles(); print("TRIS", len(o.data.loop_triangles))
low = min(v.co.z for v in o.data.vertices)
for v in o.data.vertices: v.co.z -= low
print("LIFT", round(-low, 3))
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format="GLB", export_yup=True, export_apply=True)
