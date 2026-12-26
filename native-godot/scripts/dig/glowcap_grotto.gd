class_name GlowcapGrotto
extends Node3D
## The Glowcap Grotto in Moss Hollow (web world/glowcapGrotto.ts; data/caveSketch.ts says where everything stands): amber
## caps taller than the hero whose light lies on the violet rock, and stone that drips into still water.

const CAVE := "cave_mosshollow"
const ROOM := 1
const AMBER := Color("ffa038")
const HONEY := Color("ffb95c")
const SKIN := Color("ffa51c")
const POOL := Color("3fb7c4")
const LIT := 1.45 ## only caps so tall have a lamp of their own: the web bakes its light, here each one costs
const HEARD := 13.0
const STONE := 2.1 ## how long the kit's stalactite is
## From the foot up: how far out, how high, how brightly it burns.
const OUTLINE: Array[Vector3] = [Vector3(0.11, -0.04, 0.22), Vector3(0.07, 0.3, 0.4), Vector3(0.075, 0.78, 0.8), Vector3(0.3, 0.74, 1.0),
	Vector3(0.47, 0.64, 0.92), Vector3(0.5, 0.67, 0.72), Vector3(0.43, 0.82, 0.42), Vector3(0.27, 0.94, 0.28), Vector3(0.001, 1.0, 0.22)]

static var _cap: ArrayMesh
static var _burn: ShaderMaterial

var _drops: Array[Dictionary] = [] ## {at, fall (seconds), every, phase, last}
var _clocks: Array[ShaderMaterial] = []
var _now := 0.0


static func table() -> Dictionary:
	return GameData.table("cave_props").caveSketch


## Every place it needs, on the floor there is, or [] while a piece of that rock is not there yet.
static func places(cave: CaveNet.Live, field: LandField) -> Array[Vector3]:
	var out: Array[Vector3] = []
	var t := table()
	for c: Dictionary in t.GLOWCAPS + t.CAPLETS + t.DRIPS:
		var p := cave.place(c.x, c.z)
		var at := _floor_of_way(cave, Vector3(p.x, 0, p.y))
		if not field.chunks.has(DeepRock.chunk_of(Vector3i((at / DeepRock.CELL).floor()))):
			return []
		# the walls here are not quite the web's: towards the middle, until it stands free
		var mid := cave.room_at(at).at
		for k in 12:
			if not field.solid_at(at + Vector3(0, 1.0, 0)):
				break
			at += Vector3(mid.x - at.x, 0, mid.z - at.z).normalized() * 0.25
		at.y = field.floor_at(at + Vector3(0, 1.0, 0))
		out.append(at)
	return out


static func _floor_of_way(cave: CaveNet.Live, p: Vector3) -> Vector3:
	var best := INF
	var y := 0.0
	for w in cave.ways:
		for k in range(1, w.size()):
			var a := Vector2(w[k - 1].x, w[k - 1].z)
			var b := Vector2(w[k].x, w[k].z)
			var flat := Vector2(p.x, p.z)
			var on := Geometry2D.get_closest_point_to_segment(flat, a, b)
			if on.distance_to(flat) < best:
				best = on.distance_to(flat)
				y = lerpf(w[k - 1].y, w[k].y, a.distance_to(on) / maxf(a.distance_to(b), 0.01))
	return Vector3(p.x, y, p.z)


static func make(cave: CaveNet.Live, field: LandField, where: Array[Vector3]) -> GlowcapGrotto:
	var g := GlowcapGrotto.new()
	g._build(cave, field, where)
	return g


func _build(cave: CaveNet.Live, field: LandField, where: Array[Vector3]) -> void:
	var t := table()
	var dice := RandomNumberGenerator.new()
	dice.seed = 4417
	var caps: Array[Transform3D] = []
	var little: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var motes: Array = []
	var n := 0
	for c: Dictionary in t.GLOWCAPS:
		var at := where[n]
		n += 1
		if not is_finite(at.y):
			continue
		var h: float = c.h
		caps.append(Transform3D(Basis.from_euler(Vector3((dice.randf() - 0.5) * 0.16, dice.randf() * TAU, (dice.randf() - 0.5) * 0.16)) \
				.scaled_local(Vector3(h * 0.95, h, h * 0.95)), at))
		if h > LIT:
			_lamp(at + Vector3(0, h * 0.6, 0), AMBER, 2.7 + h * 1.25, 1.9 + h * 0.8)
		var body := StaticBody3D.new()
		var shape := CollisionShape3D.new()
		var round := CylinderShape3D.new()
		round.radius = 0.16 + h * 0.14
		round.height = h
		shape.shape = round
		body.add_child(shape)
		body.position = at + Vector3(0, h / 2.0, 0)
		add_child(body)
		for k in 4:
			var a := dice.randf() * TAU
			motes.append([at + Vector3(cos(a), 0, sin(a)) * dice.randf_range(0.3, 1.8) + Vector3(0, 0.3 + dice.randf() * h, 0),
				Color(0, dice.randf() * 40.0, dice.randf_range(7, 13), dice.randf_range(0.018, 0.038))])
	for c: Dictionary in t.CAPLETS:
		var at := where[n]
		n += 1
		if is_finite(at.y):
			little.append(Transform3D(Basis(Vector3.UP, dice.randf() * TAU).scaled(Vector3.ONE * float(c.s)), at - Vector3(0, 0.02, 0)))
	# the little ones up the way from the mouth share two lamps
	for pair: int in [0, 2]:
		var i: int = t.GLOWCAPS.size() + pair
		if is_finite(where[i].y) and is_finite(where[i + 1].y):
			_lamp((where[i] + where[i + 1]) / 2.0 + Vector3(0, 0.6, 0), HONEY, 3.6, 1.6)
	var rows: Array = t.DRIPS
	for k in rows.size():
		var at := where[n + k]
		if not is_finite(at.y):
			continue
		var top := at + Vector3(0, 2.0, 0)
		while top.y < at.y + 12.0 and not field.solid_at(top):
			top.y += 0.25
		var size := clampf((top.y - at.y - 2.1) / 2.1, 0.5, 1.5)
		var tip := top.y + 0.3 - STONE * size
		stones.append(_stalactite(Vector3(at.x, tip, at.z), size * 1.15, size, dice))
		for j in 3:
			var a := dice.randf() * TAU
			var by := size * dice.randf_range(0.45, 0.75)
			stones.append(_stalactite(Vector3(at.x, top.y + 0.3 - STONE * by, at.z) + Vector3(cos(a), 0, sin(a)) * dice.randf_range(0.35, 0.65), by * 1.2, by, dice))
		var fall := maxf(0.2, tip - at.y - 0.05)
		_drops.append({"at": at, "fall": sqrt(2.0 * fall / 9.8), "every": float(rows[k].every), "phase": float(rows[k].phase), "last": -1, "r": float(rows[k].r)})
		motes.append([Vector3(at.x, tip, at.z), Color(1, rows[k].phase, rows[k].every, fall)])
	for d in _drops:
		if d.r > 0.0:
			_pool(d, field)
	add_child(_still(CaveKit.many(cap(), _shine(), caps, CaveDress.SEEN)))
	add_child(_still(_tinted(CaveKit.shape("mushroom_a"), little)))
	add_child(CaveKit.many(CaveKit.shape("stalactite_a"), CaveKit.stone(), stones, CaveDress.SEEN))
	_air(motes)


static func _stalactite(at: Vector3, wide: float, tall: float, dice: RandomNumberGenerator) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, dice.randf() * TAU).scaled(Vector3(wide, tall, wide)), at)


## It lies on the floor as that is, as the web's does.
func _pool(d: Dictionary, field: LandField) -> void:
	var n := MeshInstance3D.new()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for ring in 5:
		for k in 18:
			var p := Vector3(cos(k * TAU / 18), 0, sin(k * TAU / 18)) * ring / 4.0
			var y: float = field.floor_at(d.at + p * d.r + Vector3(0, 0.8, 0)) - d.at.y
			st.set_uv(Vector2(p.x, p.z) / 2.0 + Vector2(0.5, 0.5))
			st.add_vertex(p * d.r + Vector3(0, (y if absf(y) < 0.5 else 0.0) + 0.06, 0))
			if ring < 4:
				var a := ring * 18 + k
				var b := ring * 18 + (k + 1) % 18
				for c: int in [a, b, a + 18, b, b + 18, a + 18]:
					st.add_index(c)
	n.mesh = st.commit()
	n.position = d.at
	var paint := ShaderMaterial.new()
	paint.shader = load("res://shaders/grotto_pool.gdshader")
	paint.set_shader_parameter("wide", d.r)
	paint.set_shader_parameter("drip_a", Vector4(0, 0, d.phase, d.every))
	var other := d # a second drop may land in the same water
	for o in _drops:
		if o != d and Vector2(o.at.x - d.at.x, o.at.z - d.at.z).length() < d.r:
			other = o
	paint.set_shader_parameter("drip_b", Vector4(other.at.x - d.at.x, other.at.z - d.at.z, other.phase, other.every))
	paint.set_shader_parameter("falls", Vector2(d.fall, other.fall))
	n.material_override = paint
	n.visibility_range_end = CaveDress.SEEN
	_clocks.append(paint)
	add_child(_still(n))
	if d.r > 1.2:
		_lamp(d.at + Vector3(0, 0.5, 0), POOL, 3.2, 0.7)


func _air(all: Array) -> void:
	var copies := MultiMesh.new()
	copies.transform_format = MultiMesh.TRANSFORM_3D
	copies.use_custom_data = true
	copies.mesh = QuadMesh.new()
	copies.instance_count = all.size()
	for i in all.size():
		copies.set_instance_transform(i, Transform3D(Basis.IDENTITY, all[i][0]))
		copies.set_instance_custom_data(i, all[i][1])
	var n := MultiMeshInstance3D.new()
	n.multimesh = copies
	var p := ShaderMaterial.new()
	p.shader = load("res://shaders/grotto_air.gdshader")
	n.material_override = p
	n.extra_cull_margin = 2.0
	n.visibility_range_end = CaveDress.SEEN
	_clocks.append(p)
	add_child(_still(n))


## Runs only while somebody is near enough to see it, and a note sounds as each drop lands.
func _process(dt: float) -> void:
	var eye := get_viewport().get_camera_3d()
	if eye == null or _drops.is_empty() or eye.global_position.distance_to(_drops[0].at) > CaveDress.SEEN:
		return
	_now += dt
	for p in _clocks:
		p.set_shader_parameter("now", _now)
	for i in _drops.size():
		var d := _drops[i]
		var landed := floori((_now + d.phase - d.fall) / d.every)
		if landed == d.last:
			continue
		var first: bool = d.last < 0
		d.last = landed
		if not first and eye.global_position.distance_to(d.at) < HEARD:
			Sound.cave_drip(620, d.at)


func _lamp(at: Vector3, paint: Color, reach: float, power: float) -> void:
	add_child(CaveDress.lamp(at, paint, reach, power))


static func _still(n: GeometryInstance3D) -> GeometryInstance3D:
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return n


static func _tinted(mesh: Mesh, where: Array[Transform3D]) -> MultiMeshInstance3D:
	var n := CaveKit.many(mesh, _shine(), [] as Array[Transform3D], CaveDress.SEEN)
	var copies := MultiMesh.new()
	copies.transform_format = MultiMesh.TRANSFORM_3D
	copies.use_colors = true
	copies.mesh = mesh
	copies.instance_count = where.size()
	for i in where.size():
		copies.set_instance_transform(i, where[i])
		copies.set_instance_color(i, SKIN)
	n.multimesh = copies
	return n


static func _shine() -> ShaderMaterial:
	if _burn == null:
		_burn = ShaderMaterial.new()
		_burn.shader = load("res://shaders/cave_glow.gdshader")
	return _burn


## A glowcap one metre tall, its gills burning hottest.
static func cap() -> ArrayMesh:
	if _cap:
		return _cap
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(0)
	var around := 14
	for i in around:
		for k in OUTLINE.size() - 1:
			var q: Array[Vector2i] = [Vector2i(i, k), Vector2i(i + 1, k + 1), Vector2i(i, k + 1), Vector2i(i, k), Vector2i(i + 1, k), Vector2i(i + 1, k + 1)]
			for c in q:
				var o := OUTLINE[c.y]
				var a := c.x % around * TAU / around
				var burn := o.z * (0.93 + 0.07 * sin(c.x % around * 2.4 + c.y))
				st.set_color(Color(SKIN.srgb_to_linear() * burn, 1.0).linear_to_srgb())
				st.add_vertex(Vector3(cos(a) * o.x, o.y, sin(a) * o.x))
	st.generate_normals()
	st.index()
	_cap = st.commit()
	return _cap
