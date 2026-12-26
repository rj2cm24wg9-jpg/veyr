class_name Grass
extends Node3D
## The sward round the eye: the browser game's own (web/src/game/look/grass-field.ts), as far and as thick as the preset says.
## The graphics card works out each blade (shaders/look/grass.gdshader) from the metre it stands on and its number there.
## What is laid out here is a fixed set of square patches of ground, each with as many blades as may be seen at its distance.
## The shader keeps the set round the eye and mirrors it to the way the eye looks, so neither walking nor looking round makes
## work. This script tells it how the ground lies, what to keep clear and who wades through.

const SWARD := 430.0 ## blades to a square metre at density 1, before they thin out
const NEAR := 6.0 ## metres: where that starts
const THIN := 1.45
const PRESETS: Dictionary[String, Vector2] = {"performance": Vector2(0.6, 40.0), "balanced": Vector2(1.0, 60.0), "quality": Vector2(1.35, 85.0)} ## density and metres
const FINE_TO := 6.5 ## metres: as far as this a blade has a knee
const STOUT := 0.286 ## a blade of one triangle is so much wider at the foot that it covers as much as one with a bow
const PATCH := 32 ## blades to a patch further off, laid again and again; with lots of 64 too many are laid for nothing
const FLOWERS := 7 ## to a square metre at most
const FLOWERS_TO := 14.5 ## metres: past it they are too small to be seen
const FRONDS := 7
const LEAFLETS := 6 ## pairs of them on a frond
const PLANTS_TO := 46.0
const SQUARE := 32.0 ## metres: the leafy plants on such a square are one draw
const TALLEST := 2.4
const LOW := 0.1 ## metres: grass over things to be seen
const MOST_LOW := 32
const EYE := 1.9 ## metres: whoever stands in the grass sees it with knees and flowers
const HIGH_EYE := 5.0 ## metres: a camera above the hero that looks down sees plain blades at the edges of the picture
const SPLIT_TO := 40.0 ## metres: further off a patch of 4 m is never dearer than its quarters
const AGAIN := 10.0 ## metres the eye goes before the ground round it is looked at afresh
const MID := Vector2(0.5, 0.5)
const NOWHERE := Vector2i(1 << 20, 1 << 20)
const BRUSH: Array[StringName] = [&"brush_hero", &"brush_wake", &"brush_tail"]
const LAG: Array[float] = [0.0, 0.28, 0.75] ## seconds each point of the brush takes to catch up
const JUMP := 6.0 ## metres in one frame: not a walk, but another place

## How high the ground is round a place, a metre to a dot, and how it slopes. Filled on a worker thread.
class Survey:
	extends RefCounted
	var from: Vector2i
	var side: int
	var picture: Image
	var base := 0.0
	var lowest := INF
	var highest := -INF
	var task := -1

	func run(shape_: WildsShape) -> void:
		var wide := side + 2
		var h := PackedFloat32Array()
		h.resize(wide * wide)
		for i in h.size():
			h[i] = Grass.height(shape_, from.x + i % wide - 1, from.y + i / wide - 1)
			lowest = minf(lowest, h[i])
			highest = maxf(highest, h[i])
		# counted from the middle, so that half precision is enough
		base = (lowest + highest) / 2.0
		var dots := PackedFloat32Array()
		dots.resize(side * side * 4)
		for i in side * side:
			var k := (i / side + 1) * wide + i % side + 1
			dots[i * 4] = h[k] - base
			dots[i * 4 + 1] = (h[k + 1] - h[k - 1]) / 2.0
			dots[i * 4 + 2] = (h[k + wide] - h[k - wide]) / 2.0
		picture = Image.create_from_data(side, side, false, Image.FORMAT_RGBAF, dots.to_byte_array())
		picture.convert(Image.FORMAT_RGBAH)

var shape: WildsShape
## Places to keep clear so that they are seen: things to pick up, things to read. x, z, radius.
var clear: Array[Vector3] = []
## Hole in the floor where digging is: no grass over it.
var hole := Rect2()
## Whoever wades through it; may be nobody.
var hero: Node3D
## How much the hero stirs the grass, 0 to 1.
var stir := 0.0
## How often the set has been taken to another metre.
var moves := 0

var _set: Dictionary[String, MultiMeshInstance3D] = {}
var _plants: Dictionary[Vector2i, MultiMeshInstance3D] = {}
var _places: Dictionary[Vector2i, PackedVector3Array] = {}
var _fitted := Vector3.ZERO
var _side := 0
var _metre := NOWHERE
var _surveyed := NOWHERE
var _survey: Survey ## being made
var _ground: Survey ## in use; none on the flat floor
var _lie: ImageTexture
var _flat := ImageTexture.create_from_image(Image.create_empty(1, 1, false, Image.FORMAT_RGBAH))
var _wake: Array[Vector3] = [Vector3(0, -1e4, 0), Vector3(0, -1e4, 0), Vector3(0, -1e4, 0)]


func _init() -> void:
	name = "Grass"


func _ready() -> void:
	# without a screen nobody looks, and tests take the steps themselves
	set_process(DisplayServer.get_name() != "headless")
	var m := Look.material("grass")
	m.set_shader_parameter("growth", Over.growth())
	m.set_shader_parameter("over_ground", Over.ground())
	m.set_shader_parameter("hole", Vector4(hole.position.x, hole.position.y, hole.end.x, hole.end.y))
	for what: String in ["near", "far", "flowers"]:
		_set[what] = _drawn()
	_plant()
	_fit()
	Settings.changed.connect(func(id: String) -> void:
		if id in ["preset", "fov"]:
			_fit())
	get_viewport().size_changed.connect(_fit)


func _exit_tree() -> void:
	if _survey:
		WorkerThreadPool.wait_for_task_completion(_survey.task)
		_survey = null


func _process(dt: float) -> void:
	var eye := get_viewport().get_camera_3d()
	if eye:
		step(Vector2(eye.global_position.x, eye.global_position.z))
	wade(dt)


## Lays the set out for the preset and the width of the picture.
func _fit() -> void:
	var p := PRESETS[Settings.preset_name()]
	var picture := get_viewport().get_visible_rect().size
	var half := half_view(float(Settings.value("fov")) + 3.0, picture.x / picture.y) # a runner's view is 3 degrees wider
	if _fitted.is_equal_approx(Vector3(p.x, p.y, half)):
		return
	_fitted = Vector3(p.x, p.y, half)
	var laid := lay(p.x, p.y, half)
	_set.near.multimesh = _strewn(blades(laid.fine, true), laid.near)
	_set.far.multimesh = _strewn(blades(PATCH, false), laid.far)
	_set.flowers.multimesh = _strewn(cups(), laid.flowers)
	var m := Look.material("grass")
	m.set_shader_parameter("sward", SWARD * p.x)
	m.set_shader_parameter("reach", p.y)
	_side = ceili((p.y + 24.0) / 8.0) * 16
	_metre = NOWHERE
	_surveyed = NOWHERE


## Share of the sward that still stands `d` metres from the eye. The shader's `share` is the same.
static func standing(d: float) -> float:
	return minf(1.0, pow(NEAR / maxf(d, 0.01), THIN))


## Half the angle a picture is wide.
static func half_view(fov: float, aspect: float) -> float:
	return atan(tan(deg_to_rad(fov / 2.0)) * aspect)


## The set for an eye in the metre at 0, 0 that looks between x and the diagonal; every other way to look is a mirror of it.
## Four numbers a patch: x and z of its corner, the number of its first blade, metres across. Patches are stacked until no
## blade is missing that the shader would show at the nearest point of them.
static func lay(density: float, reach: float, half: float) -> Dictionary:
	var sward := SWARD * density
	var fine := ceili(sward / roundf(sward / 64.0)) # so that a few lots make up the whole sward of a metre
	var near := PackedFloat32Array()
	var far := PackedFloat32Array()
	var flowers := PackedFloat32Array()
	for r in _patches(sward, reach, half):
		var size := int(r.size.x)
		if _has_knees(r, half):
			for k in ceili(sward * standing(_gap(r)) / fine):
				near.append_array(PackedFloat32Array([r.position.x, r.position.y, k * fine, 1]))
		else:
			for k in _layers(r, sward):
				far.append_array(PackedFloat32Array([r.position.x, r.position.y, k * PATCH / (size * size), size]))
		for m in size * size:
			var one := Rect2(r.position + Vector2(m % size, m / size), Vector2.ONE)
			if _gap(one) < FLOWERS_TO and _may_be_seen(one, half, EYE):
				flowers.append_array(PackedFloat32Array([one.position.x, one.position.y, 0, 1]))
	return {"near": near, "far": far, "flowers": flowers, "fine": fine}


## Squares of 1, 2 and 4 m as far as the grass reaches. The nearest first: they hide the rest.
static func _patches(sward: float, reach: float, half: float) -> Array[Rect2]:
	var out: Array[Rect2] = []
	var n := ceili(reach / 4.0) + 1
	for j in range(-n, n + 1):
		for i in range(-n, n + 1):
			out.append_array(_cheapest(Rect2(i * 4 - 2, j * 4 - 2, 4, 4), sward, reach, half))
	out.sort_custom(func(a: Rect2, b: Rect2) -> bool: return _gap(a) < _gap(b))
	return out


## A square as one patch or as its quarters, whichever takes fewer blades: a large patch has as many everywhere as it needs
## at its nearest point, a small one is only to be had in whole lots.
static func _cheapest(r: Rect2, sward: float, reach: float, half: float) -> Array[Rect2]:
	var far := _gap(r)
	var out: Array[Rect2] = []
	if far >= reach * 0.98 or not _may_be_seen(r, half, HIGH_EYE):
		return out
	if r.size.x > 1.0 and far < SPLIT_TO:
		var many := 0
		for k in 4:
			out.append_array(_cheapest(Rect2(r.position + r.size / 2.0 * Vector2(k & 1, k >> 1), r.size / 2.0), sward, reach, half))
		for q in out:
			many += _layers(q, sward)
		if far < FINE_TO or many < _layers(r, sward):
			return out
		out.clear()
	out.append(r)
	return out


## How many times a lot of blades is laid on a patch, so that all are there which stand at its nearest point.
static func _layers(r: Rect2, sward: float) -> int:
	return ceili(sward * standing(_gap(r)) * r.get_area() / PATCH)


static func _has_knees(r: Rect2, half: float) -> bool:
	return r.size.x == 1.0 and r.get_center().distance_to(MID) < FINE_TO and _may_be_seen(r, half, EYE)


## The least an eye anywhere in its own metre can be away from a patch.
static func _gap(r: Rect2) -> float:
	return maxf(0.0, MID.distance_to(MID.clamp(r.position, r.end)) - 0.75)


## Whether a patch can be in the picture of an eye `high` over the ground that looks between x and the diagonal, however far
## up or down.
static func _may_be_seen(r: Rect2, half: float, high: float) -> bool:
	var wide := r.grow(0.8) # the eye is anywhere in its metre, and blades lean out of theirs
	for k in 4:
		var p := wide.position + wide.size * Vector2(k & 1, k >> 1) - MID
		# an eye that looks down sees further round at its feet than the angle of its picture
		var most := sin(half) * sqrt(1.0 + pow(high / maxf(p.length(), 0.01), 2.0))
		var a := p.angle()
		if most >= 1.0 or (a >= 0.0 and a <= PI / 4.0) or minf(absf(a), absf(angle_difference(a, PI / 4.0))) <= asin(most):
			return true
	return false


## `n` blades of one triangle, or of three with a knee.
static func blades(n: int, knee: bool) -> ArrayMesh:
	var at := PackedVector3Array()
	var own := PackedVector2Array()
	var order := PackedInt32Array()
	var stout := 0.0 if knee else STOUT
	for b in n:
		var a := at.size()
		at.append_array(PackedVector3Array([Vector3(-1, 0, stout), Vector3(1, 0, stout)]))
		if knee:
			at.append_array(PackedVector3Array([Vector3(-1, 0.52, 0), Vector3(1, 0.52, 0)]))
			order.append_array(PackedInt32Array([a, a + 1, a + 3, a, a + 3, a + 2]))
		order.append_array(PackedInt32Array([at.size() - 2, at.size() - 1, at.size()]))
		at.append(Vector3(0, 1, stout))
		for k in at.size() - a:
			own.append(Vector2(b, 0))
	return _mesh(at, own, order)


## The flowers of a square metre: small cups of six petals, one for each of its first blades.
static func cups() -> ArrayMesh:
	var at := PackedVector3Array()
	var own := PackedVector2Array()
	var order := PackedInt32Array()
	for f in FLOWERS:
		var a := at.size()
		at.append(Vector3.ZERO)
		own.append(Vector2(f, 1))
		for k in 6:
			at.append(Vector3(cos(TAU * (k + 1) / 6.0), sin(TAU * (k + 1) / 6.0), 1))
			own.append(Vector2(f, 1))
			order.append_array(PackedInt32Array([a, a + k + 1, a + (k + 1) % 6 + 1]))
	return _mesh(at, own, order)


## The fronds of a leafy plant, each a rib with toothed leaflets either side.
static func fronds() -> ArrayMesh:
	var at := PackedVector3Array()
	var own := PackedVector2Array()
	var order := PackedInt32Array()
	for f in FRONDS:
		var a := at.size()
		for k in LEAFLETS + 1:
			at.append(Vector3(0, float(k) / LEAFLETS, 0))
		for k in LEAFLETS:
			at.append_array(PackedVector3Array([Vector3(-1, (k + 0.85) / LEAFLETS, 0), Vector3(1, (k + 0.85) / LEAFLETS, 0)]))
			var teeth := a + LEAFLETS + 1 + k * 2
			order.append_array(PackedInt32Array([a + k, a + k + 1, teeth, a + k, teeth + 1, a + k + 1]))
		for k in at.size() - a:
			own.append(Vector2(f, 2))
	return _mesh(at, own, order)


static func _mesh(at: PackedVector3Array, own: PackedVector2Array, order: PackedInt32Array) -> ArrayMesh:
	var all := []
	all.resize(Mesh.ARRAY_MAX)
	all[Mesh.ARRAY_VERTEX] = at
	all[Mesh.ARRAY_TEX_UV] = own
	all[Mesh.ARRAY_INDEX] = order
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, all)
	return m


## Many of a mesh: four numbers for each that only the shader reads, and where each stands, if that is not among them.
static func _strewn(mesh: ArrayMesh, own: PackedFloat32Array, at := PackedVector3Array()) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = mesh
	mm.instance_count = own.size() / 4
	var all := PackedFloat32Array()
	all.resize(own.size() * 4)
	for i in mm.instance_count:
		for k in 3:
			all[i * 16 + k * 5] = 1.0
			if not at.is_empty():
				all[i * 16 + k * 4 + 3] = at[i][k]
		for k in 4:
			all[i * 16 + 12 + k] = own[i * 4 + k]
	mm.buffer = all
	return mm


func _drawn() -> MultiMeshInstance3D:
	var n := MultiMeshInstance3D.new()
	n.material_override = Look.material("grass")
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(n)
	return n


## Ferns, docks and reeds, where the original's own dice put them (art/world/land.json).
func _plant() -> void:
	var squares: Dictionary[Vector2i, Array] = {}
	for p: Array in (load("res://art/world/land.json") as JSON).data.plants:
		var c := Vector2i((Vector2(p[0], p[1]) / SQUARE).floor())
		if not squares.has(c):
			squares[c] = []
		squares[c].append(p)
	var mesh := fronds()
	for c in squares:
		var ground := Rect2(Vector2(c) * SQUARE, Vector2.ONE * SQUARE)
		var keep := clear.filter(func(k: Vector3) -> bool: return ground.grow(k.z).has_point(Vector2(k.x, k.y)))
		var at := PackedVector3Array()
		var own := PackedFloat32Array()
		for p: Array in squares[c]:
			var here := Vector2(p[0], p[1])
			if hole.has_point(here) or keep.any(func(k: Vector3) -> bool: return here.distance_to(Vector2(k.x, k.y)) < k.z):
				continue
			at.append(Vector3(here.x, height(shape, here.x, here.y), here.y))
			own.append_array(PackedFloat32Array([p[2], p[4], p[3], 0]))
		if at.is_empty():
			continue
		var n := _drawn()
		n.multimesh = _strewn(mesh, own, at)
		n.visible = false
		var box := AABB(at[0], Vector3.ZERO)
		for a in at:
			box = box.expand(a)
		n.custom_aabb = box.grow(1.6)
		_plants[c] = n
		_places[c] = at


## Takes the set to the eye. There is work only when the eye enters another metre.
func step(here: Vector2) -> void:
	if _survey and WorkerThreadPool.is_task_completed(_survey.task):
		_take_in()
	var metre := Vector2i(here.floor())
	if metre == _metre:
		return
	_metre = metre
	moves += 1
	for n: MultiMeshInstance3D in _set.values():
		n.position = Vector3(metre.x, 0, metre.y)
	for c in _plants:
		var from := Vector2(c) * SQUARE
		_plants[c].visible = here.distance_to(here.clamp(from, from + Vector2.ONE * SQUARE)) < PLANTS_TO
	_keep_low(here)
	_look_round()


func is_settled() -> bool:
	return _survey == null and _metre != NOWHERE


## Tells the shader the nearest of the places to keep clear.
func _keep_low(here: Vector2) -> void:
	var far := func(c: Vector3) -> float: return here.distance_squared_to(Vector2(c.x, c.y))
	var near := clear.filter(func(c: Vector3) -> bool: return far.call(c) < _fitted.y * _fitted.y)
	if near.size() > MOST_LOW:
		near.sort_custom(func(a: Vector3, b: Vector3) -> bool: return far.call(a) < far.call(b))
		near.resize(MOST_LOW)
	var low := PackedVector4Array()
	for c: Vector3 in near:
		low.append(Vector4(c.x, c.y, c.z, LOW))
	Look.material("grass").set_shader_parameter("low", low)
	Look.material("grass").set_shader_parameter("lows", low.size())


## The village's own floor is flat; the hills round it are the land's.
static func height(shape_: WildsShape, x: float, z: float) -> float:
	return 0.0 if maxf(absf(x), absf(z)) < WildsShape.INNER else shape_.height(x, z)


## Has the ground round the eye looked at, in good time before the grass reaches the end of what is known.
func _look_round() -> void:
	if _survey or Vector2(_metre - _surveyed).length() < AGAIN:
		return
	var round_ := Rect2i(_metre - Vector2i.ONE * (_side / 2), Vector2i.ONE * _side)
	if Rect2(Vector2.ONE * -WildsShape.INNER, Vector2.ONE * WildsShape.INNER * 2.0).encloses(Rect2(round_)):
		_surveyed = _metre
		_stand_on(null)
		return
	_survey = Survey.new()
	_survey.from = round_.position
	_survey.side = _side
	_survey.task = WorkerThreadPool.add_task(_survey.run.bind(shape), false, "the ground under the grass")


func _take_in() -> void:
	WorkerThreadPool.wait_for_task_completion(_survey.task)
	var made := _survey
	_survey = null
	if made.side == _side: # not for a preset that has gone since
		_surveyed = made.from + Vector2i.ONE * (_side / 2)
		_stand_on(made)
	if _metre != NOWHERE:
		_look_round()


func _stand_on(ground: Survey) -> void:
	_ground = ground
	var m := Look.material("grass")
	if ground == null:
		m.set_shader_parameter("lie", _flat)
		m.set_shader_parameter("lie_at", Vector4(0, 0, 1, 0))
	else:
		if _lie and _lie.get_width() == ground.side:
			_lie.update(ground.picture)
		else:
			_lie = ImageTexture.create_from_image(ground.picture)
		m.set_shader_parameter("lie", _lie)
		m.set_shader_parameter("lie_at", Vector4(ground.from.x, ground.from.y, ground.side, ground.base))
	var lowest := ground.lowest if ground else 0.0
	var highest := ground.highest if ground else 0.0
	for n: MultiMeshInstance3D in _set.values():
		n.custom_aabb = AABB(Vector3(-_fitted.y, lowest - 0.5, -_fitted.y), Vector3(_fitted.y * 2.0, highest - lowest + 0.5 + TALLEST, _fitted.y * 2.0))


## Moves the wake after the hero (web/src/game/engine/brush.ts): plants lean off whoever wades through, shiver while they are
## stirred, and close again behind.
func wade(dt: float) -> void:
	if not is_instance_valid(hero):
		return
	var to := hero.global_position
	if stir < 0.001 and to == _wake[0] and to.is_equal_approx(_wake[2]):
		return
	var gone := Vector2(to.x - _wake[0].x, to.z - _wake[0].z).length()
	var jumped := gone >= JUMP or absf(to.y - _wake[0].y) > JUMP
	var want := 0.0 if dt <= 0.0 else minf(1.0, gone / dt / 5.0)
	# quick to start, slow to settle
	stir = 0.0 if jumped else lerpf(stir, want, 1.0 - exp(-dt * (12.0 if want > stir else 2.2)))
	for i in 3:
		_wake[i] = to if jumped or i == 0 else _wake[i].lerp(to, 1.0 - exp(-dt / LAG[i]))
		RenderingServer.global_shader_parameter_set(BRUSH[i], Vector4(_wake[i].x, _wake[i].z, _wake[i].y, stir))


## For the tests, as the renderer without a screen keeps nothing: where the plants of each square stand,
func plants() -> Dictionary[Vector2i, PackedVector3Array]:
	return _places


## whether a square's are shown,
func shows(square: Vector2i) -> bool:
	return _plants[square].visible


## where the hero's wake is,
func wake() -> Array[Vector3]:
	return _wake


## and how high the ground is that the blades stand on, and how it slopes along x and z.
func ground_at(x: float, z: float) -> Vector3:
	if _ground == null:
		return Vector3.ZERO
	var at := Vector2(x, z) - Vector2(_ground.from)
	var i := Vector2i(at.floor())
	var f := at - Vector2(i)
	var dot := func(dx: int, dz: int) -> Color: return _ground.picture.get_pixel(i.x + dx, i.y + dz)
	var c := (dot.call(0, 0) as Color).lerp(dot.call(1, 0), f.x).lerp((dot.call(0, 1) as Color).lerp(dot.call(1, 1), f.x), f.y)
	return Vector3(c.r + _ground.base, c.g, c.b)
