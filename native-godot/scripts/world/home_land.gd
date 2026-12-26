class_name HomeLand
extends Node3D
## Hearthfen as `Land` knows a land: how high the ground is, what stops a step. The village, the copper hill and the hills
## outside are physics bodies, so the floor and the walls are asked of the physics server, here and nowhere else. How high,
## how wet and what underfoot is the village's own answer. Coordinates are the running world's.

## Part of what a land has. This one stands as soon as it is made, so nobody is ever told.
@warning_ignore("unused_signal")
signal settled

const ZONE := "over"
## The world and the rock that is dug. People and foes are no wall.
const SOLID := 1 | 2
const STEP := Hero.STEP_UP
## A body from above a step to the crown of the head.
const HEAD := 1.7
## Smaller than this is no body but a point in the air: the camera, a bolt.
const SMALL := 0.3
const LOW := -60.0
const ROUNDS := 4
## Wider than this is a beast: it is flat below, or it would roll up onto whatever is knee high.
const WIDE := 0.5
## Under this share of a push that is level, what is touched is a floor or a roof; for a beast also a slope it can walk.
const LEVEL := 0.25
const LEVEL_WIDE := 0.7
## What is touched this near the bare ground is the ground, which stops nobody however steep it is.
const ON_GROUND := 0.3
const TOUCH := 0.0005
## Deeper under the grass than this one is in a cave or a pit (LandSite.is_below).
const UNDER := 0.6
const SLIP := Vector3(0.013, 0, 0.007)

## Beside the bedroll, and which way one looks there: who fell wakes here, and a journey begins here (web/src/game/Game.ts).
const WAKE := Realm.BED + Vector2(0, 0.6)
const WAKE_YAW := 0.4

var is_settled := true
var data: HomeLand
var anchors: Dictionary = {}
var village: Hearthfen

var _site: DigSite
## The box the diggable hill lies in, in the world.
var _hill := AABB()
var _space: PhysicsDirectSpaceState3D
var _ray := PhysicsRayQueryParameters3D.new()
var _body := PhysicsShapeQueryParameters3D.new()
## Radius -> body; minus radius -> ball.
var _shapes: Dictionary[float, Shape3D] = {}


## Makes it for a village that stands in the tree, and has everybody walk on it. Main calls the land's foes.
static func under(village_: Hearthfen, root: Node3D) -> HomeLand:
	var h := HomeLand.new()
	h.name = "HomeLand"
	h.data = h
	h.village = village_
	h._learn()
	root.add_child(h)
	Land.floors.clear()
	Land.walls.clear()
	Near.clear()
	Land.root = root
	Land.scene = h
	Land.data = h
	Land.zone = ZONE
	Foes.at_home = true
	Land.floors.append(h._floor)
	return h


func _init() -> void:
	_ray.collision_mask = SOLID
	_body.collision_mask = SOLID


func _enter_tree() -> void:
	_space = get_world_3d().direct_space_state


func _exit_tree() -> void:
	_space = null
	if Land.scene != self:
		return
	Foes.clear()
	Foes.at_home = false
	Land.scene = null
	Land.data = null
	Land.root = null
	Land.zone = ""
	Land.floors.clear()
	Land.walls.clear()
	Near.clear()


func _learn() -> void:
	_site = village.site
	_hill = AABB(_site.global_position, Vector3(_site.field.size - Vector3i.ONE) * DigField.CELL)
	# the web's names for what stands here, on our ground or on the deck above it, then the prototype's own
	var places: Dictionary = GameData.table("hearthfen_anchors").anchors
	for id: String in places:
		var at := village.ground(Vector2(places[id][0], places[id][2]))
		at.y = maxf(at.y, places[id][1])
		anchors[id] = at
	anchors.merge({
		"spawn": village.spawn, "board": village.board, "tanic": village.tanic, "ring": village.ring, "digging": village.digging,
		"lid": village.lid, "wake": village.ground(WAKE),
	})


# ------------------------------------------------------------------ what a land answers

## The bare ground, with nothing built on it and nothing dug out of it.
func height_at(x: float, z: float) -> float:
	return village.height_at(x, z)


## Whether a place lies on the land that is built.
func holds(at: Vector3) -> bool:
	return WildsShape.BOUNDS.has_point(Vector2(at.x, at.z))


func surface_at(x: float, z: float) -> StringName:
	return village.surface_at(x, z)


## What a step at `at` falls on: in the hill, the rock or the earth of the tunnel.
func underfoot(at: Vector3) -> StringName:
	var under := _under()
	if under and (_site as DigLand).is_below(at):
		return &"dirt" if under.of_land().material_near(at) in [DeepRock.SOIL, DeepRock.SKY] else &"stone"
	return StringName(VillageSound.ground(village, at))


func water_at(x: float, z: float) -> float:
	return village.water_at(x, z)


## Everything that stops a step here is a body.
func barred_at(_x: float, _z: float) -> bool:
	return false


## No roof is known here yet (GB-GODOT-10): the hero asks the hill's rock himself.
func cover_at(_x: float, _z: float) -> float:
	return 0.0


## A circle pushed out of what it touches. A body is an upright capsule from above a step to its head; without a `y` it
## stands on the ground there. A small circle with a `y` is a ball in the air.
func push_out(x: float, z: float, r: float, y: float) -> Vector2:
	_harden(x, z)
	if y > -1e8 and r < SMALL:
		return _push_ball(Vector3(x, y, z), r)
	var at := Vector3(x, y if y > -1e8 else _floor(x, z, INF, height_at(x, z)), z)
	var tall := HEAD - STEP
	var share := LEVEL if r <= WIDE else LEVEL_WIDE
	if not _shapes.has(r):
		var c: Shape3D = CapsuleShape3D.new() if r <= WIDE else CylinderShape3D.new()
		c.set(&"radius", r)
		c.set(&"height", tall)
		_shapes[r] = c
	_body.shape = _shapes[r]
	at.y += STEP + tall * 0.5
	var looked := false
	for i in ROUNDS:
		_body.transform.origin = at
		var met := _space.collide_shape(_body)
		if met.is_empty():
			break
		if not looked:
			# somebody who jumps under a low roof is stopped by the walls he stands between, not by the roof
			looked = true
			var low := _stoop(at.x, at.z, at.y - STEP - tall * 0.5)
			if low > 0.0:
				at.y -= low
				continue
		var out := _level(met, r, share)
		if out == Vector2.ZERO:
			out = _out_of_box(at, r, tall * 0.5)
		if out == Vector2.ZERO:
			break
		at.x += out.x
		at.z += out.y
	return Vector2(at.x, at.z)


## Whether somebody who stands at `at` is shut in rock nobody has dug, in the hill or under the land: whoever has to be freed.
func is_deep_in_rock(at: Vector3) -> bool:
	for up: float in [0.3, 1.0, 1.6]:
		if _rock(at + Vector3(0, up, 0)) > 0.0:
			return true
	return false


# ------------------------------------------------------------------ how it is asked

## The floor under feet at `y`, no higher than a step above them. Without a `y`: what can be stood on there, the top of
## the hill, the planks of a bridge, or anything lower than a person.
func _floor(x: float, z: float, y: float, ground: float) -> float:
	_harden(x, z)
	var from := Vector3(x, y + STEP, z)
	var hill := x > _hill.position.x and x < _hill.end.x and z > _hill.position.z and z < _hill.end.z
	var dug := hill or _is_open(x, z, y)
	if not dug and _site is DigLand and _under() == null:
		dug = y < ground - UNDER # a journey opens before its rock is laid: who was kept in a pit is not lifted out of it
	if not is_finite(y):
		from.y = _hill.end.y if hill else maxf(ground, _planks(x, z)) + HEAD
		y = from.y - STEP
	elif dug:
		# in the roof of a tunnel, as when somebody jumps in it: the floor is under the first room below
		while _rock(from) > 0.0:
			from.y -= STEP * 0.5
			if from.y < y - HEAD:
				# shut in: no floor, and no fall. Who only sank into whole ground, as on a slope, is lifted out of it
				return ground if not hill and not _is_open(x, z, INF) else y
	_ray.from = from
	_ray.to = Vector3(x, minf(LOW, from.y + LOW), z)
	var hit := _space.intersect_ray(_ray)
	# where the land is dug and nothing lies below yet, the rock is still being laid: nobody is lifted to the grass for that
	var h: float = hit.position.y if hit else minf(ground, y) if dug and not hill else ground
	if dug and h < y - STEP and from.y > y:
		# a ray may slip through where two of the rock's faces meet: a drop is asked for twice
		_ray.from += SLIP
		_ray.to += SLIP
		hit = _space.intersect_ray(_ray)
		if hit:
			h = maxf(h, hit.position.y)
		# or it set out a hair under the skin and found the next cave down: the rock we stand on holds
		if h < y - STEP and _rock(Vector3(x, y - STEP * 0.5, z)) > 0.0:
			return y
	return h


## How high the planks lie where a bridge is, else far below everything.
static func _planks(x: float, z: float) -> float:
	for k: Array in GameData.table("over_land").decks:
		if -x >= k[0] and -x <= k[1] and -z >= k[2] and -z <= k[3]:
			return k[4]
	return LOW


## How far a body must stoop to have room over its head, never under the floor it stands on. 0: it has room.
func _stoop(x: float, z: float, y: float) -> float:
	_ray.from = Vector3(x, y + 0.05, z)
	_ray.to = Vector3(x, y + HEAD + 0.02, z)
	var hit := _space.intersect_ray(_ray)
	if hit.is_empty():
		return 0.0
	var need: float = y + HEAD + 0.02 - hit.position.y
	return clampf(need, 0.0, maxf(0.0, y - _floor(x, z, y, 0.0)))


func _push_ball(at: Vector3, r: float) -> Vector2:
	if not _shapes.has(-r):
		var s := SphereShape3D.new()
		s.radius = r
		_shapes[-r] = s
	_body.shape = _shapes[-r]
	for i in ROUNDS:
		_body.transform.origin = at
		var met := _space.collide_shape(_body)
		var out := Vector2.ZERO
		if not met.is_empty():
			out = _level(met, r, LEVEL)
			if out == Vector2.ZERO:
				out = _out_of_box(at, r, 0.0)
		if out == Vector2.ZERO:
			break
		at.x += out.x
		at.z += out.y
	# deep in the rock there is no skin to touch
	if _rock(at) > 0.0:
		var e := DigField.CELL
		var way := Vector2(_rock(at - Vector3(e, 0, 0)) - _rock(at + Vector3(e, 0, 0)), _rock(at - Vector3(0, 0, e)) - _rock(at + Vector3(0, 0, e)))
		return Vector2(at.x, at.z) + (way.normalized() if way != Vector2.ZERO else Vector2.RIGHT) * e
	return Vector2(at.x, at.z)


## The longest way out along the ground that any touch asks for. `met`: pairs, a point of ours and one of theirs.
func _level(met: Array[Vector3], r: float, share: float) -> Vector2:
	var best := TOUCH
	var out := Vector2.ZERO
	for i in range(0, met.size() - 1, 2):
		var push := met[i + 1] - met[i]
		var flat := Vector2(push.x, push.z)
		var level := flat.length()
		var deep := push.length()
		if level < deep * share or deep < TOUCH:
			continue
		# out of a slanting wall along the ground is further than straight out of it
		var far := minf(deep * deep / level, maxf(r, level))
		if far > best and not _is_ground(met[i + 1]):
			best = far
			out = flat * (far / level)
	return out


## Whether a point somebody touches is the land itself. Rock that is dug is none of it, and may be a wall.
func _is_ground(at: Vector3) -> bool:
	return not _hill.has_point(at) and not _is_open(at.x, at.z, INF) and absf(at.y - height_at(at.x, at.z)) < ON_GROUND


## The shortest way out of a house may be over its roof. The web's way instead: along the ground, from the middle out by the
## shorter side. `below`: how far down from `at` the body still counts.
func _out_of_box(at: Vector3, r: float, below: float) -> Vector2:
	for hit in _space.intersect_shape(_body, 8):
		var b := hit.collider as CollisionObject3D
		if b == null:
			continue
		var box := b.shape_owner_get_owner(b.shape_find_owner(hit.shape)) as CollisionShape3D
		if box == null or not box.shape is BoxShape3D or not box.global_basis.y.is_equal_approx(Vector3.UP):
			continue
		var half := (box.shape as BoxShape3D).size * 0.5
		var p := box.global_transform.affine_inverse() * at
		if p.y - below >= half.y or p.y + below <= -half.y:
			continue
		var out := Vector3(p.x - clampf(p.x, -half.x, half.x), 0, p.z - clampf(p.z, -half.z, half.z))
		var far := out.length()
		if far >= r:
			continue
		var x := half.x - absf(p.x)
		var z := half.z - absf(p.z)
		if far > 1e-5:
			out *= (r - far) / far
		elif x < z:
			out = Vector3((x + r) * (1.0 if p.x >= 0.0 else -1.0), 0, 0)
		else:
			out = Vector3(0, 0, (z + r) * (1.0 if p.z >= 0.0 else -1.0))
		out = box.global_basis * out
		return Vector2(out.x, out.z)
	return Vector2.ZERO


## The rock under the land, once Digging has opened it.
func _under() -> LandSite:
	return (_site as DigLand).land if _site is DigLand else null


## Whether the land has rock to stand in at a place, and not only its skin: it is open there, or `y` lies under the grass.
func _is_open(x: float, z: float, y: float) -> bool:
	var under := _under()
	if under == null:
		return false
	return under.of_land().is_open(CaveLand.column(x, z)) or y < height_at(x, z) - UNDER


## How far inside rock that can be dug a point is, in the field's own measure: over 0 is rock, its skin lies at 0.
func _rock(at: Vector3) -> float:
	if not _hill.has_point(at):
		return _under().of_land().thick(at) - (DeepRock.SURFACE - 0.5) if _is_open(at.x, at.z, at.y) else -float(DigField.SURFACE)
	var f := _site.field
	var p := (at - _hill.position) / DigField.CELL
	var c := Vector3i(p.floor())
	if c.x < 0 or c.y < 0 or c.z < 0 or c.x > f.size.x - 2 or c.y > f.size.y - 2 or c.z > f.size.z - 2:
		return -float(DigField.SURFACE)
	p -= Vector3(c)
	var d := f.density
	var i := f.index(c)
	var u := f.size.x
	var v := f.size.x * f.size.z
	var low := lerpf(lerpf(d[i], d[i + 1], p.x), lerpf(d[i + u], d[i + u + 1], p.x), p.z)
	i += v
	var high := lerpf(lerpf(d[i], d[i + 1], p.x), lerpf(d[i + u], d[i + u + 1], p.x), p.z)
	return lerpf(low, high, p.y) - (DigField.SURFACE - 0.5)


## The ground is only solid near whoever the village follows. Anybody near that one stands on real ground at once; further
## off its shape alone has to do, or squares would be made and thrown away every frame.
func _harden(x: float, z: float) -> void:
	var w := village.wilds
	var size := TerrainLod.LEAF
	var k := Vector3i(floori(x / size) * size, floori(z / size) * size, size)
	if w.solid.has(k) or w.shape.hidden(k.x, k.y, size):
		return
	if is_instance_valid(w.focus) and Vector2(w.focus.global_position.x - x, w.focus.global_position.z - z).length() > TerrainStream.SOLID_NEAR:
		return
	w.make_solid(Vector3(x, 0, z))
