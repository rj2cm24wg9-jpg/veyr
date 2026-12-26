class_name SpoilTub
extends Node3D
## The spoil tub on the Lanternvein rails (web world/seam-tub.ts). It rolls up to the seam being worked; every seam broken
## throws its waste rock in; the fifth load fills it, and it runs to the nearer of the two tips, is turned over there in
## sight, and comes back empty. Each tip keeps its heap, higher by every tub. What a seam pays goes to the bag as ever: this
## is the stone around it, and each hero has their own. It lies in the mine's own metres (MineShape.place).

static var WORK: Dictionary = GameData.table("seam_work").seam_tub
static var RIDE: Dictionary = GameData.table("seam_work").seam_ride
static var FULL := int(WORK.FULL)
static var START: float = RIDE.ENDS[0]
static var STOP: float = RIDE.ENDS[1]
static var ROLL: float = RIDE.ROLL
static var TIPS: Array = MineShape.line.TIPS
static var HEAP := int(MineShape.line.HEAP)
const WIDE_AT := 2.25 ## how far from the rails the middle of a heap lies

var z := 10.4
var v := 0.0
var goal := 10.4
var ridden := func() -> bool: return false
var changed := Callable() ## called when there is something new to keep
var light := func(_at: Vector3) -> Vector3: return Vector3(0.2, 0.19, 0.26)
var loads: Array[String] = []
var due: Array[Array] = [] ## [ore, where it broke or null]
var heaps: Array[Array] = [[], []]
var out := false ## on its way to the tip and back
var body := AnimatableBody3D.new()

var _next := 10.4 ## where it is wanted when it comes back
var _face := -1.0 ## the seam that is being worked, or -1
var _thrown := 60.0
var _turned := 0.0
var _tip := 0
var _tipping := 0.0
var _risen := 1.0
var _trodden: Array = []
var _fast := ROLL
var _paint: ShaderMaterial
var _hull := CollisionShape3D.new()
var _piles: Array[ShaderMaterial] = []
var _mounds: Array[CollisionShape3D] = []
var _mesh: MeshInstance3D
var _sound := preload("res://scripts/audio/tub_sound.gd").new()

static var _shapes: Dictionary[String, Mesh] = {}


## The tub, a length of track, the buffer stop, a tip and a board (tools/models/tub.mjs).
static func shape(what: String) -> Mesh:
	if _shapes.is_empty():
		var kit := Models.open("res://art/mine/tub.glb")
		for n in Models.meshes(kit):
			_shapes[n.name] = n.mesh
		kit.free()
	return _shapes[what]


## A tub to be seen, and what its shader is told.
static func looks(on: Node3D) -> MeshInstance3D:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/mine_tub.gdshader")
	var n := MeshInstance3D.new()
	n.mesh = shape("tub")
	n.material_override = m
	n.lod_bias = 128.0
	n.custom_aabb = AABB(Vector3(-4, -1, -4), Vector3(8, 7, 8)) # room for a load in the air
	n.visibility_range_end = 70.0
	on.add_child(n)
	return n


static func berth(at: float) -> float:
	return clampf(at - WORK.BESIDE, START, STOP)


## Where it waits for a seam. One that comes from deeper in stops on that side, and never rolls through whoever is at work.
static func beside(from: float, at: float) -> float:
	return minf(STOP, at + WORK.BESIDE) if from > at else berth(at)


## One step along the rails toward `to`: gathers way, and brakes in time to stop there. [where, how fast]
static func roll(from: float, way: float, to: float, dt: float, fast := ROLL) -> Array[float]:
	var away := to - from
	var brake := sqrt(2.0 * Haul.PULL * absf(away)) * signf(away)
	var want := brake if absf(brake) < fast else fast * signf(away)
	var next := way + clampf(want - way, -Haul.PULL * 1.5 * dt, Haul.PULL * 1.5 * dt)
	var at := from + next * dt
	var there := absf(away) < 0.03 or (to - at) * away <= 0.0
	return [to if there else at, 0.0 if there else next]


static func tip_of(at: float) -> int:
	return 0 if at < MineShape.line.DEEP else 1


func _ready() -> void:
	_mesh = looks(self)
	_paint = _mesh.material_override
	body.sync_to_physics = false
	var prow := ConvexPolygonShape3D.new()
	var points := PackedVector3Array()
	for y: float in [0.05, 1.05]:
		for p: Vector2 in [Vector2(0, -0.98), Vector2(-0.41, -0.74), Vector2(0.41, -0.74), Vector2(0, 0.98), Vector2(-0.41, 0.74), Vector2(0.41, 0.74)]:
			points.append(Vector3(p.x, y, p.y))
	prow.points = points
	_hull.shape = prow
	body.add_child(_hull)
	add_child(body)


## The rails below the old ones, the stop at their end and the two tips. `on` is the mine.
func lay_line(on: Node3D) -> void:
	var line := MineShape.line
	var track: Array[Transform3D] = []
	var at: float = line.TURNOUT + 1.3
	while at < line.END - 0.6:
		track.append(MineShape.on_rails(at, 0.012 if at < line.CLEAR else 0.0))
		at += line.STEP
	var last: Array[Transform3D] = [MineShape.on_rails(line.END)]
	var pieces := {"track": track, "stop": last}
	for what: String in pieces:
		var where: Array[Transform3D] = pieces[what]
		var many := MultiMesh.new()
		many.transform_format = MultiMesh.TRANSFORM_3D
		many.use_custom_data = true
		many.use_colors = true
		many.mesh = shape(what)
		many.instance_count = where.size()
		for i in where.size():
			var l: Vector3 = light.call(where[i].origin)
			many.set_instance_transform(i, where[i])
			many.set_instance_color(i, Color(2.2, 2.0, 1.8))
			many.set_instance_custom_data(i, Color(l.x, l.y, l.z))
		var n := MultiMeshInstance3D.new()
		n.multimesh = many
		n.material_override = MineRock.paint(false)
		n.layers = 2
		on.add_child(n)
	var still := StaticBody3D.new()
	on.add_child(still)
	var end := CollisionShape3D.new()
	end.shape = BoxShape3D.new()
	(end.shape as BoxShape3D).size = Vector3(1.5, 1.1, 0.7)
	end.transform = MineShape.on_rails(line.END, 0.55)
	still.add_child(end)
	for i in TIPS.size():
		var m := ShaderMaterial.new()
		m.shader = load("res://shaders/mine_heap.gdshader")
		var n := MeshInstance3D.new()
		n.mesh = shape("tip")
		n.material_override = m
		n.lod_bias = 128.0
		n.visibility_range_end = 60.0
		n.transform = MineShape.on_rails(TIPS[i].z, 0.0, int(TIPS[i].side))
		on.add_child(n)
		m.set_shader_parameter("baked", light.call(n.position + Vector3(0, 0.6, 0)))
		_piles.append(m)
		var mound := CollisionShape3D.new()
		var round_ := CylinderShape3D.new()
		round_.height = 0.9
		mound.shape = round_
		mound.disabled = true
		mound.position = n.transform * Vector3(WIDE_AT, 0.45, 0)
		still.add_child(mound)
		_mounds.append(mound)
		_heap(i)


# ------------------------------------------------------------------ what is kept

func to_data() -> Dictionary:
	var all := [] if out else loads.duplicate()
	for d in due:
		all.append(d[0])
	return {"z": _next, "face": _face, "loads": all, "heaps": [heaps[0].duplicate(), heaps[1].duplicate()]}


func from_data(d: Dictionary) -> void:
	v = 0.0
	_tipping = 0.0
	out = false
	_thrown = 60.0
	_risen = 1.0
	_trodden = []
	_fast = ROLL
	_face = float(SaveGame.part(d, "face", -1.0))
	z = clampf(float(SaveGame.part(d, "z", berth(12.0))), START, STOP)
	goal = z
	_next = z
	loads.clear()
	due.clear()
	var known := func(o: Variant) -> bool: return o is String and GameData.ores.has(o)
	for ore: String in (SaveGame.part(d, "loads", []) as Array).filter(known).slice(0, FULL * 2):
		if loads.size() < FULL:
			_take(ore, null)
		else:
			due.append([ore, null])
	var kept: Array = SaveGame.part(d, "heaps", [])
	for i in heaps.size():
		heaps[i] = (kept[i] as Array).filter(known).slice(0, HEAP) if i < kept.size() and kept[i] is Array else []
		if _piles:
			_heap(i)
	if _paint:
		_place()
		_show()


func _keep() -> void:
	if changed.is_valid():
		changed.call()


# ------------------------------------------------------------------ work

## A blow lands on the seam at `at`: the tub is wanted beside it.
func come(at: float) -> void:
	_face = at
	if ridden.call():
		return
	_next = beside(z, at)
	if not out and loads.size() < FULL:
		goal = _next


## The seam at that place broke: its waste goes in when the tub is there to take it.
func load(ore: String, from: Vector3) -> void:
	due.append([ore, from])
	_keep()


func _take(ore: String, from: Variant) -> void:
	loads.append(ore)
	# one that broke as the tub was ridden away is simply in it: nothing is thrown the length of the mine
	if from == null or absf((from as Vector3).z - z) > 6.0:
		return
	_thrown = 0.0
	if _paint:
		_paint.set_shader_parameter("thrown_from", (transform.affine_inverse() * (from as Vector3)).limit_length(6.0))


## Standing idle, with room in it: nobody rides off with a load still in the air, nor on a full tub.
func idle() -> bool:
	return still() and not out and due.is_empty() and loads.size() < FULL and _thrown > WORK.THROWN


func still() -> bool:
	return z == goal and v == 0.0


func drive(to: float, fast: float) -> void:
	goal = to
	_fast = fast
	if absf(z - _next) > 8.0: # as it goes, so that it is found near where it was
		_next = z


## Let go of: it rolls to a stop and stays there.
func leave() -> void:
	goal = clampf(z + signf(v) * v * v / (2.0 * Haul.PULL), START, STOP)
	_next = goal
	_fast = ROLL
	_keep()


func foot(surface: String) -> void:
	_sound.foot(surface)


func heaped(tip: int) -> bool:
	return not heaps[tip].is_empty()


## Does nothing at all while the tub stands idle.
func move(dt: float) -> void:
	_hull.disabled = ridden.call()
	if still() and _thrown > 3.0 and not out and due.is_empty() and loads.size() < FULL:
		return
	if loads and _thrown < 0.75 and _thrown + dt >= 0.75:
		_sound.land(loads.size())
	_thrown += dt
	if out and _trodden:
		_risen = maxf(0.0, _risen - dt / 1.6)
		_heap(_tip, _trodden, _risen)
		if _risen == 0.0:
			_trodden = []
	if not still():
		var was := z
		var on := roll(z, v, goal, dt, _fast)
		z = on[0]
		v = on[1]
		_turned += (z - was) / float(WORK.WHEEL)
		_place()
		_sound.roll(was, z, v, float(loads.size()) / FULL)
	elif ridden.call() or out and _trodden:
		pass # nothing is thrown at whoever stands on it, and it waits at the tip until there is room on the heap
	elif out and _tipping < WORK.OVER[3]:
		_sound.tip(_tipping, _tipping + dt)
		_tipping += dt
		_heap(_tip, heaps[_tip], smoothstep(1.1, 2.0, _tipping))
	elif out:
		_tipping = 0.0
		out = false
		loads.clear()
		if _face >= 0.0:
			_next = beside(z, _face)
		goal = _next
		_keep()
	elif loads.size() >= FULL:
		if _thrown > WORK.THROWN + WORK.REST:
			out = true
			_tip = tip_of(_face if _face >= 0.0 else _next + float(WORK.BESIDE))
			goal = TIPS[_tip].z
			# a full heap is trodden down while the tub is on its way, so that every tub raises it
			_trodden = heaps[_tip] if heaps[_tip].size() >= HEAP else []
			_risen = 1.0 if _trodden else 0.0
			heaps[_tip] = heaps[_tip].slice(0, HEAP - 1) + [loads[FULL - 1]]
			_keep()
	elif due and _thrown > WORK.THROWN:
		var d: Array = due.pop_front()
		_take(d[0], d[1])
	_show()


func _place() -> void:
	transform = MineShape.on_rails(z)
	_paint.set_shader_parameter("baked", light.call(position + Vector3(0, 0.8, 0)))
	_sound.at = global_position


func _show() -> void:
	var rock := absf(_thrown - 0.75)
	var sway := 0.09 * sin((_thrown - 0.75) * 17.0) * exp(-3.5 * rock) if _thrown > 0.7 and _thrown < 3.0 else 0.0
	_paint.set_shader_parameter("tub", Vector4(_turned, loads.size(), _thrown, sway))
	var o: Array = WORK.OVER
	var side: float = TIPS[_tip].side
	var over := side * 1.75 * (smoothstep(o[0], o[1], _tipping) - smoothstep(o[2], o[3], _tipping))
	_paint.set_shader_parameter("tip", Vector3(over, maxf(0.001, _tipping - o[0]), side) if _tipping > 0.0 else Vector3(0, 0, side))
	_paint.set_shader_parameter("ores", _colours(loads, FULL))


static func _colours(all: Array, n: int) -> PackedVector3Array:
	var out_ := PackedVector3Array()
	for i in n:
		var c := Color.WHITE
		if i < all.size():
			c = Color.hex((int(GameData.ores[all[i]].color) << 8) | 0xff).srgb_to_linear()
		out_.append(Vector3(c.r, c.g, c.b) * 1.15)
	return out_


## A heap as these tubs left it, the last of them only so far up.
func _heap(at: int, tubs: Array = heaps[at], risen := 1.0) -> void:
	var high := maxf(0.0, tubs.size() - 1 + risen)
	_piles[at].set_shader_parameter("ores", _colours(tubs, HEAP))
	_piles[at].set_shader_parameter("heap", high)
	var wide: Array = MineShape.line.WIDE
	var i := mini(HEAP - 1, int(high))
	(_mounds[at].shape as CylinderShape3D).radius = maxf(0.05, lerpf(wide[i], wide[i + 1], high - i))
	_mounds[at].disabled = high <= 0.0


func height(at: int) -> float:
	return _piles[at].get_shader_parameter("heap")
