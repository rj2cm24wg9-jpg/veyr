class_name LandMarks
extends Node3D
## What stands in Hearthfen's land outside the village, as the live game builds it (tools/models/over_land.mjs): the
## footbridge and the ford, the Broken Kingsbridge, the Green Gate and its wall, Cookie's castle front, the farms and the
## mill; the water; and on the skyline the woods, Harrenvale and the mountains. With them, what stops a step out there.

const RIVER_HALF := 6.2 ## nobody comes nearer the river's middle than this, as in the live game
const EDGE := 6.0 ## the walk ends this far inside the land's edge
const DEEP := 10.0
const RAMP := 2.6 ## how far the earth at each end of a bridge slopes, and how far to its sides
const SPREAD := 1.3

var shape: WildsShape
var seal: Node3D ## the light in the Green Gate, while it is shut
var water := _water() ## whoever moves the sun tells it so: `to_sun`, `sunlight`, `overhead` and `horizon`
var _shut: StaticBody3D
var _body: StaticBody3D
var _slopes := SurfaceTool.new()


static func make(shape_: WildsShape) -> LandMarks:
	var n := LandMarks.new()
	n.name = "LandMarks"
	n.shape = shape_
	return n


func _ready() -> void:
	_views()
	var d: Dictionary = GameData.table("over_land")
	_body = _solid()
	for p: Array in d.posts:
		var c := CylinderShape3D.new()
		c.radius = p[2]
		c.height = DEEP
		_add(_body, c, Transform3D(Basis(), _at(p[0], p[1]) + Vector3(0, DEEP / 2 - 1.5, 0)))
	for w: Array in d.walls:
		# one with a top may be stood on; the parapets of the Kingsbridge are as high as its deck, far over the water
		_wall(_body, w, w[5])
	_shut = _solid()
	for w: Array in d.shut:
		_wall(_shut, w, null)
	_slopes.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k: Array in d.decks:
		_deck(k)
	var slopes := MeshInstance3D.new()
	slopes.mesh = _slopes.commit()
	slopes.material_override = Still.plain()
	add_child(slopes)
	for s: Array in d.ford:
		var c := CylinderShape3D.new()
		c.radius = s[2] + 0.12
		c.height = 1.0
		_add(_body, c, Transform3D(Basis(), GameData.from_web(s[0], s[1]) + Vector3(0, s[3] - 0.5, 0)))
	_river()
	var b := WildsShape.BOUNDS.grow(-EDGE)
	var mid := b.get_center()
	for s: float in [-1.0, 1.0]:
		_add(_body, _box(Vector3(1, 200, b.size.y)), Transform3D(Basis(), Vector3(mid.x + s * b.size.x / 2, 60, mid.y)))
		_add(_body, _box(Vector3(b.size.x, 200, 1)), Transform3D(Basis(), Vector3(mid.x, 60, mid.y + s * b.size.y / 2)))


## The March-Seal is broken: the gate and Voss's stakes let people through.
func open_gate() -> void:
	if _shut:
		_shut.queue_free()
		_shut = null
	if seal:
		seal.queue_free()
		seal = null


func _views() -> void:
	var scene := (load("res://art/land/over_land.glb") as PackedScene).instantiate()
	var paint := StandardMaterial3D.new()
	paint.vertex_color_use_as_albedo = true
	paint.roughness = 0.92
	for m in Models.meshes(scene):
		var n := MeshInstance3D.new()
		n.name = m.name
		n.mesh = m.mesh
		match str(m.name):
			"water":
				n.material_override = water
				n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			"woods", "far":
				n.material_override = _skyline(0.55 if m.name == "woods" else 0.75)
				n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				n.extra_cull_margin = 16384.0 # it is past the camera's far end, and drawn all the same
			_:
				n.material_override = paint
		add_child(n)
	scene.free()
	seal = Node3D.new()
	seal.position = _at(105.6, 0)
	var light := StandardMaterial3D.new()
	light.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	light.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	light.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	light.cull_mode = BaseMaterial3D.CULL_DISABLED
	light.albedo_color = Color(0.45, 0.55, 0.3, 0.4)
	var sheet := QuadMesh.new()
	sheet.size = Vector2(6.4, 9.4)
	var glow := MeshInstance3D.new()
	glow.mesh = sheet
	glow.material_override = light
	glow.position.y = 4.6
	glow.rotation.y = PI / 2
	glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	seal.add_child(glow)
	add_child(seal)


static func _water() -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = preload("res://shaders/water.gdshader")
	var bumps := NoiseTexture2D.new()
	bumps.noise = FastNoiseLite.new()
	(bumps.noise as FastNoiseLite).frequency = 0.03
	bumps.width = 256
	bumps.height = 256
	bumps.seamless = true
	bumps.as_normal_map = true
	bumps.bump_strength = 6.0
	m.set_shader_parameter("ripples", bumps)
	m.set_shader_parameter("overhead", PaintedDusk.SKY_TOP)
	m.set_shader_parameter("horizon", PaintedDusk.SKY_LOW)
	m.set_shader_parameter("sunlight", PaintedDusk.SUN)
	return m


## Always behind whatever the camera's own reach shows, however far that is, and hazed toward the dusk.
static func _skyline(haze: float) -> ShaderMaterial:
	var s := Shader.new()
	s.code = """shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled;
uniform vec3 air : source_color = vec3(0.66, 0.45, 0.54);
uniform float haze = 0.5;
void vertex() {
	vec4 seen = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	POSITION = PROJECTION_MATRIX * seen;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	POSITION.z = -0.99999 * POSITION.w; // OpenGL, which only a desktop without anything better falls back to
#else
	POSITION.z = 0.000001;
#endif
}
void fragment() {
	ALBEDO = mix(COLOR.rgb * 0.55, air * 0.6, haze);
}
"""
	var m := ShaderMaterial.new()
	m.shader = s
	m.set_shader_parameter("haze", haze)
	return m


func _solid() -> StaticBody3D:
	var b := StaticBody3D.new()
	b.collision_mask = 0
	add_child(b)
	return b


static func _add(body: StaticBody3D, what: Shape3D, at: Transform3D) -> void:
	var c := CollisionShape3D.new()
	c.shape = what
	c.transform = at
	body.add_child(c)


static func _box(size: Vector3) -> BoxShape3D:
	var b := BoxShape3D.new()
	b.size = size
	return b


func _at(x: float, z: float) -> Vector3:
	var p := GameData.from_web(x, z)
	p.y = shape.height(p.x, p.z)
	return p


## x, z, width, depth, turn. `top` is where it ends; without one it cannot be climbed.
func _wall(body: StaticBody3D, w: Array, top: Variant) -> void:
	var p := _at(w[0], w[1])
	var high: float = maxf(0.5, float(top) - p.y + 1.5) if top != null else DEEP
	_add(body, _box(Vector3(w[2], high, w[3])), Transform3D(Basis(Vector3.UP, w[4]), p + Vector3(0, high / 2 - 1.5, 0)))


## A bridge's floor, with a bank of earth up to each end: the web sets feet on a floor from any height, and here they walk.
## The bank is wider than the floor, for the road does not come to the footbridge square on.
func _deck(k: Array) -> void:
	var a := GameData.from_web(k[1], k[3])
	var size := Vector3(k[1] - k[0], 0.6, k[3] - k[2])
	var mid := a + Vector3(size.x, 0, size.z) / 2 + Vector3(0, k[4], 0)
	var along := Vector3.RIGHT if size.x > size.z else Vector3.BACK
	var side := Vector3.BACK if size.x > size.z else Vector3.RIGHT
	var half := maxf(size.x, size.z) / 2
	# whoever stands at its very edge has half their feet on it
	side *= minf(size.x, size.z) / 2 + 0.25
	_add(_body, _box((along * half + side).abs() * 2 + Vector3(0, 0.6, 0)), Transform3D(Basis(), mid - Vector3(0, 0.3, 0)))
	for s: float in [-1.0, 1.0]:
		var top: Array[Vector3] = [mid + along * s * half - side, mid + along * s * half + side]
		var out := side.normalized() * SPREAD
		var foot: Array[Vector3] = [top[0] - out, top[0] - out + along * s * RAMP, top[1] + out + along * s * RAMP, top[1] + out]
		for i in 4:
			foot[i].y = shape.height(foot[i].x, foot[i].z) - 0.05
		var c := ConvexPolygonShape3D.new()
		c.points = PackedVector3Array(top + foot + (foot.map(func(p: Vector3) -> Vector3: return p - Vector3(0, 1, 0)) as Array))
		_add(_body, c, Transform3D.IDENTITY)
		for face: Array in [[top[0], foot[1], foot[2]], [top[0], foot[2], top[1]], [top[0], foot[0], foot[1]], [top[1], foot[2], foot[3]]]:
			_earth(face)


## One side of a bank, in the colours of the ground at its foot.
func _earth(face: Array) -> void:
	var up: Vector3 = (face[2] - face[0]).cross(face[1] - face[0]).normalized()
	if up.y < 0.0:
		face.reverse()
		up = -up
	for p: Vector3 in face:
		_slopes.set_color(shape.color(p.x, p.z, p.y, 1.0))
		_slopes.set_normal(up)
		_slopes.add_vertex(p)


## The river is too deep to wade, but for the bridge over it.
func _river() -> void:
	var line: Array = GameData.table("layout").layout.RIVER
	for i in line.size() - 1:
		var a := Vector2(line[i][0], line[i][1])
		var b := Vector2(line[i + 1][0], line[i + 1][1])
		for part: Vector2 in [Vector2(-INF, -2.75), Vector2(2.75, INF)]:
			var z0 := maxf(a.y, part.x)
			var z1 := minf(b.y, part.y)
			if z1 - z0 < 0.01:
				continue
			var p := a.lerp(b, inverse_lerp(a.y, b.y, z0))
			var q := a.lerp(b, inverse_lerp(a.y, b.y, z1))
			var mid := (p + q) / 2
			_add(_body, _box(Vector3(RIVER_HALF * 2, 14, p.distance_to(q) + 0.05)), Transform3D(Basis(Vector3.UP, atan2(q.x - p.x, q.y - p.y)), GameData.from_web(mid.x, mid.y) + Vector3(0, 2, 0)))
