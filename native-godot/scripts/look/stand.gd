class_name Stand
extends Node3D
## The things that grow on one square of the ground, each shown in the detail its own distance asks for: a tree is drawn
## once, in one of its shapes. The squares draw nothing themselves. All that show the same shape, wherever they stand,
## are one draw between them (Pool), and so are all the shadows of one shape.

## How far a tree shows its finest and its middle shape on Balanced; a coarser preset takes both nearer.
const FINE := 22.0
const MIDDLE := 70.0
## Undergrowth: the same, and there is none past MIDDLE_LOW, where it has shrunk away.
const FINE_LOW := 13.0
const MIDDLE_LOW := 54.0
const STEP := 2.0 ## the eye goes this far before a square is looked at again
const NONE := 255 ## the detail of a thing that is not drawn


## One shape and all that show it now. Whoever puts something in gets a ticket for it. The places in use are always the
## first ones, so taking one thing out moves only the last into its place.
class Pool:
	extends RefCounted
	## Any land and the air above it. With a box of its own the engine need not go over the trees after every change.
	const ROOM := AABB(Vector3(-2048, -512, -2048), Vector3(4096, 1024, 4096))
	const FIRST := 64 ## places to begin with; twice as many each time they run out

	var shape: Mesh
	var shade := false ## throws the shadow of the shape and is not seen
	var used := 0
	var at: Array[Transform3D] = [] ## what stands in each place. The first `used` count. Without a screen the engine keeps none.
	var _squares := 0 ## that have a hold on this
	var _all := MultiMesh.new()
	var _drawn: RID
	var _place := PackedInt32Array() ## by ticket
	var _ticket := PackedInt32Array() ## by place; past `used` stand the tickets nobody has

	func _init(shape_: Mesh, shade_: bool, scenario: RID) -> void:
		shape = shape_
		shade = shade_
		_all.transform_format = MultiMesh.TRANSFORM_3D
		_all.mesh = shape
		_all.custom_aabb = ROOM
		_grow()
		_drawn = RenderingServer.instance_create2(_all.get_rid(), scenario)
		RenderingServer.instance_geometry_set_material_override(_drawn, Look.grown().get_rid())
		RenderingServer.instance_geometry_set_cast_shadows_setting(_drawn, RenderingServer.SHADOW_CASTING_SETTING_SHADOWS_ONLY if shade else RenderingServer.SHADOW_CASTING_SETTING_OFF)
		RenderingServer.instance_set_visible(_drawn, false)

	func _notification(what: int) -> void:
		if what == NOTIFICATION_PREDELETE and _drawn.is_valid():
			RenderingServer.free_rid(_drawn)

	func put(t: Transform3D) -> int:
		if used == at.size():
			_grow()
		var ticket := _ticket[used]
		at[used] = t
		_all.set_instance_transform(used, t)
		used += 1
		_all.visible_instance_count = used
		if used == 1:
			RenderingServer.instance_set_visible(_drawn, true)
		return ticket

	func move(ticket: int, t: Transform3D) -> void:
		var i := _place[ticket]
		at[i] = t
		_all.set_instance_transform(i, t)

	func take(ticket: int) -> void:
		var i := _place[ticket]
		used -= 1
		if i != used:
			var last := _ticket[used]
			at[i] = at[used]
			_all.set_instance_transform(i, at[i])
			_ticket[i] = last
			_place[last] = i
			_ticket[used] = ticket
			_place[ticket] = used
		_all.visible_instance_count = used
		if used == 0:
			RenderingServer.instance_set_visible(_drawn, false)

	func _grow() -> void:
		var n := maxi(FIRST, at.size() * 2)
		for i in range(at.size(), n):
			_place.append(i)
			_ticket.append(i)
		at.resize(n)
		_all.instance_count = n # which forgets what stood there
		for i in used:
			_all.set_instance_transform(i, at[i])
		_all.visible_instance_count = used


static var _all: Array[Stand] = []
static var _turn := 0
static var _eye := Vector3.INF ## where it was last
static var _pools: Dictionary = {} ## [world, shape, whether it is the shadow] -> Pool

var wood := true
var middle := Vector3.ZERO
var span := 24.0 ## from the middle to the farthest thing that grows here

var _kinds: Array = [] ## [places, [shape by detail], shape of the shadow, [how each of these is turned and stretched]]
var _from := Vector3.INF
var _shown := false ## in the tree, and nothing above it is hidden
# one for each thing, kind after kind
var _at: Array[Transform3D] = [] ## in the world
var _flat := PackedVector2Array() ## the same from above
var _of := PackedByteArray() ## its kind
var _is := PackedByteArray() ## the detail it shows
var _seen := PackedInt32Array() ## its ticket in the pool of that shape
var _shade := PackedInt32Array() ## and its shadow's; -1 without
var _size := PackedFloat32Array() ## undergrowth: what is left of it at this distance
var _to: Array[Array] = [] ## kind -> [pool by detail, and last the shadows']


## How far a tree shows its finest shape, and how far its middle one, on the preset in use.
static func near() -> float:
	return FINE / sqrt(float(Settings.preset().lod))


static func middle_reach() -> float:
	return MIDDLE / sqrt(float(Settings.preset().lod))


## Everything that is drawn for all the squares there are.
static func pools() -> Array:
	return _pools.values()


## Which shapes, and where each stands: [places, [shape by detail], shape of the shadow, [a Basis for each of these]].
## `wood_` false: undergrowth.
static func make(kinds: Array, wood_: bool) -> Stand:
	var s := Stand.new()
	s.wood = wood_
	var lo := Vector3.INF
	var hi := -Vector3.INF
	for k: Array in kinds:
		var at: Array[Transform3D] = k[0]
		if at.is_empty():
			continue
		for t in at:
			lo = lo.min(t.origin)
			hi = hi.max(t.origin)
			s._of.append(s._kinds.size())
			s._is.append(NONE)
			s._seen.append(-1)
			s._shade.append(-1)
			s._size.append(1.0)
		s._kinds.append(k)
	s.middle = (lo + hi) / 2.0
	s.span = (hi - lo).length() / 2.0
	return s


func count() -> int:
	return _of.size()


## Where each thing stands and which of its shapes it shows: [place, 0 fine, 1 middle, 2 plain].
func showing() -> Array:
	var out: Array = []
	for i in _at.size():
		out.append([_at[i].origin, _is[i]])
	return out


func _enter_tree() -> void:
	_all.append(self)
	_from = Vector3.INF
	_at.clear()
	_flat.clear()
	var here := global_transform
	var world := get_world_3d().scenario
	for k: Array in _kinds:
		for t: Transform3D in k[0]:
			_at.append(here * t)
			_flat.append(Vector2(_at[-1].origin.x, _at[-1].origin.z))
		var to: Array = k[1].map(func(m: Mesh) -> Pool: return _hold(world, m, false))
		to.append(_hold(world, k[2], true))
		_to.append(to)
	_show(is_visible_in_tree())


func _exit_tree() -> void:
	_show(false)
	for k in _to.size():
		for d in _to[k].size():
			_let_go(_to[k][d])
	_to.clear()
	_all.erase(self)


func _notification(what: int) -> void:
	if what == NOTIFICATION_VISIBILITY_CHANGED and not _to.is_empty():
		_show(is_visible_in_tree())


static func _hold(world: RID, shape: Mesh, shade: bool) -> Pool:
	var key := [world, shape, shade]
	var p: Pool = _pools.get(key)
	if p == null:
		p = Pool.new(shape, shade, world)
		_pools[key] = p
	p._squares += 1
	return p


static func _let_go(p: Pool) -> void:
	p._squares -= 1
	if p._squares == 0:
		_pools.erase(_pools.find_key(p))


## Puts everything here among what is drawn, or takes it out.
func _show(on: bool) -> void:
	if on == _shown:
		return
	_shown = on
	if on:
		if _eye != Vector3.INF:
			refresh(_eye, float(Settings.preset().shadow_far))
		return
	_from = Vector3.INF
	for i in _of.size():
		_put(i, NONE)
		_throw(i, false)


## A few squares a frame, all of them within a quarter of a second or so. The nearest thing never waits longer than that.
static func look_round(eye: Vector3, many := 6) -> void:
	_eye = eye
	for i in mini(many, _all.size()):
		_turn = (_turn + 1) % _all.size()
		var s := _all[_turn]
		if s._shown and s._from.distance_to(eye) > STEP:
			s.refresh(eye, float(Settings.preset().shadow_far))


## Gives everything here the detail it has from `eye`.
func refresh(eye: Vector3, shadow_far: float) -> void:
	if not _shown:
		return
	_from = eye
	var here := Vector2(eye.x, eye.z)
	var coarse := 1.0 / sqrt(float(Settings.preset().lod))
	var fine := (FINE if wood else FINE_LOW) * coarse
	var mid := (MIDDLE if wood else MIDDLE_LOW) * coarse
	# everything whose shadow the sun's map can hold throws one
	var dark := (shadow_far if wood else minf(shadow_far, 22.0)) + 12.0
	for i in _flat.size():
		var far := here.distance_to(_flat[i])
		if not wood and far < mid:
			var left := clampf((mid - far) / 8.0, 0.02, 1.0)
			if left != _size[i]:
				_size[i] = left
				if _is[i] < 2:
					(_to[_of[i]][_is[i]] as Pool).move(_seen[i], _placed(i, _is[i]))
		var is_ := 0 if far < fine else (1 if far < mid else 2)
		if is_ != _is[i]:
			_put(i, is_)
		if (far < dark) != (_shade[i] >= 0):
			_throw(i, far < dark)


## Shows a thing in another of its shapes. Undergrowth has no plain one: that far off it is not drawn.
func _put(i: int, is_: int) -> void:
	var to: Array = _to[_of[i]]
	var plain := to.size() - 1
	if _is[i] < plain:
		(to[_is[i]] as Pool).take(_seen[i])
	_is[i] = is_
	if is_ < plain:
		_seen[i] = (to[is_] as Pool).put(_placed(i, is_))


func _throw(i: int, on: bool) -> void:
	var p: Pool = _to[_of[i]][-1]
	if _shade[i] >= 0:
		p.take(_shade[i])
		_shade[i] = -1
	if on:
		_shade[i] = p.put(_placed(i, _to[_of[i]].size() - 1))


## Where a thing's shape goes, borrowed ones turned and stretched to be like its own.
func _placed(i: int, shape: int) -> Transform3D:
	var t := _at[i] * Transform3D(_kinds[_of[i]][3][shape], Vector3.ZERO)
	return t if wood or _size[i] == 1.0 else t.scaled_local(Vector3.ONE * _size[i])
