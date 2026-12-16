# Impostor renderer for the asset pipeline (tools/asset-pipeline).
# Renders one front view of a GLB with Cycles on CPU (no GPU/EGL needed) and
# writes a transparent PNG. The pipeline's impostor.mjs then builds the 2-tri
# billboard GLB from it. This is a RENDER helper only — it does not decimate,
# optimise or validate; the shared blender-pipeline.py stays the refine step.
# Usage: blender --background --python blender_impostor.py -- <in.glb> <out.png> [size] [samples]
import bpy, math, os, sys

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
size = int(argv[2]) if len(argv) > 2 else 512
samples = int(argv[3]) if len(argv) > 3 else 16

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# Bounds of all meshes (world space, after import).
import mathutils
lo = mathutils.Vector((1e9, 1e9, 1e9))
hi = mathutils.Vector((-1e9, -1e9, -1e9))
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        for v in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(v)
            lo = mathutils.Vector(map(min, lo, w))
            hi = mathutils.Vector(map(max, hi, w))
centre = (lo + hi) / 2
extent = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)

# Orthographic front camera (looking down -Y), fitted to the widest extent.
cam_data = bpy.data.cameras.new("impostor_cam")
cam_data.type = 'ORTHO'
cam_data.ortho_scale = max(hi.x - lo.x, hi.z - lo.z) * 1.05
cam = bpy.data.objects.new("impostor_cam", cam_data)
bpy.context.scene.collection.objects.link(cam)
cam.location = (centre.x, lo.y - extent, centre.z)
direction = centre - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = cam

# One sun, straight at the front; world grey so the silhouette reads.
sun_data = bpy.data.lights.new("impostor_sun", type='SUN')
sun_data.energy = 3.0
sun = bpy.data.objects.new("impostor_sun", sun_data)
bpy.context.scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(45), 0, math.radians(30))
bpy.context.scene.world = bpy.data.worlds.new("impostor_world")
bpy.context.scene.world.color = (0.5, 0.5, 0.5)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = samples
scene.cycles.use_denoising = False
# Non-square frame matched to the object's aspect, so the billboard plane maps 1:1.
w = max(hi.x - lo.x, 0.01)
h = max(hi.z - lo.z, 0.01)
scene.render.resolution_x = size if w >= h else max(8, int(size * w / h))
scene.render.resolution_y = size if h > w else max(8, int(size * h / w))
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print(f"IMPOSTOR RENDERED: {out} size={os.path.getsize(out)}")
