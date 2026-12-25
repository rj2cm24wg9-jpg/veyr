class_name Stand
extends Node3D
## The things that grow on one square of the ground, each shown in the detail its own distance asks for: a tree is drawn
## once, in one of its shapes. A square costs one draw for each shape in use, and one for the shadows of each kind.

## How far a tree shows its finest and its middle shape on Balanced; a coarser preset takes both nearer.
const FINE := 22.0
const MIDDLE := 70.0
## Undergrowth: the same, and there is none past MIDDLE_LOW, where it has shrunk away.
const FINE_LOW := 13.0
const MIDDLE_LOW := 54.0
const STEP := 2.0 ## the eye goes this far before a square is looked at again

static var _all: Array[Stand] = []
static var _turn := 0

var wood := true
var middle := Vector3.ZERO
var span := 24.0 ## from the middle to the farthest thing that grows here

var _kinds: Array = [] ## [places, [shape by detail], [node by detail], shadow node, detail of each place]
var _from := Vector3.INF


## How far a tree shows its finest shape, and how far its middle one, on the preset in use.
static func near() -> float:
	return FINE / sqrt(float(Settings.preset().lod))


static func middle_reach() -> float:
	return MIDDLE / sqrt(float(Settings.preset().lod))


## Which shapes, and where each stands. `wood_` false: undergrowth.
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
		var was := PackedByteArray()
		was.resize(at.size())
		was.fill(255)
		var nodes: Array = []
		for m: Mesh in k[1]:
			nodes.append(s._many(m, at.size(), GeometryInstance3D.SHADOW_CASTING_SETTING_OFF))
		var shade := s._many(k[1][1], at.size(), GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY)
		s._kinds.append([at, k[1], nodes, shade, was])
	s.middle = (lo + hi) / 2.0
	s.span = (hi - lo).length() / 2.0
	return s


func _many(m: Mesh, most: int, shadow: GeometryInstance3D.ShadowCastingSetting) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = m
	mm.instance_count = most
	mm.visible_instance_count = 0
	var n := Look.shown(mm, Look.grown())
	n.cast_shadow = shadow
	n.visible = false
	add_child(n)
	return n


func count() -> int:
	return _kinds.reduce(func(sum: int, k: Array) -> int: return sum + k[0].size(), 0)


## Where each thing stands and which of its shapes it shows: [place, 0 fine, 1 middle, 2 plain].
func showing() -> Array:
	var out: Array = []
	for k: Array in _kinds:
		for i in (k[0] as Array).size():
			out.append([to_global((k[0][i] as Transform3D).origin), (k[4] as PackedByteArray)[i]])
	return out


func _enter_tree() -> void:
	_all.append(self)
	_from = Vector3.INF


func _exit_tree() -> void:
	_all.erase(self)


## A few squares a frame, all of them within a quarter of a second or so. The nearest thing never waits longer than that.
static func look_round(eye: Vector3, many := 6) -> void:
	for i in mini(many, _all.size()):
		_turn = (_turn + 1) % _all.size()
		var s := _all[_turn]
		if s._from.distance_to(eye) > STEP:
			s.refresh(eye, float(Settings.preset().shadow_far))


## Gives everything here the detail it has from `eye`.
func refresh(eye: Vector3, shadow_far: float) -> void:
	_from = eye
	var here := to_local(eye)
	var coarse := 1.0 / sqrt(float(Settings.preset().lod))
	var fine := (FINE if wood else FINE_LOW) * coarse
	var mid := (MIDDLE if wood else MIDDLE_LOW) * coarse
	for k: Array in _kinds:
		var at: Array[Transform3D] = k[0]
		var was: PackedByteArray = k[4]
		var changed := not wood
		var used := [0, 0, 0]
		for i in at.size():
			var d := Vector2(at[i].origin.x - here.x, at[i].origin.z - here.z).length()
			var is_ := 0 if d < fine else (1 if d < mid else 2)
			changed = changed or was[i] != is_
			was[i] = is_
		if changed:
			k[4] = was
			for i in at.size():
				var d: int = was[i]
				if d >= (k[2] as Array).size():
					continue # undergrowth so far off is not drawn
				var t := at[i]
				if not wood:
					var far := Vector2(t.origin.x - here.x, t.origin.z - here.z).length()
					t = t.scaled_local(Vector3.ONE * clampf((mid - far) / 8.0, 0.02, 1.0))
				(k[2][d] as MultiMeshInstance3D).multimesh.set_instance_transform(used[d], t)
				used[d] += 1
			for d in (k[2] as Array).size():
				var n: MultiMeshInstance3D = k[2][d]
				n.visible = used[d] > 0
				n.multimesh.visible_instance_count = used[d]
		_shade(k, here, shadow_far if wood else minf(shadow_far, 22.0))


## Everything whose shadow the sun's map can hold throws one, in the middle shape: a fifth of the triangles, the same shade.
func _shade(k: Array, here: Vector3, far: float) -> void:
	var n: MultiMeshInstance3D = k[3]
	var used := 0
	for t: Transform3D in k[0]:
		if Vector2(t.origin.x - here.x, t.origin.z - here.z).length() < far + 12.0:
			n.multimesh.set_instance_transform(used, t)
			used += 1
	n.visible = used > 0
	n.multimesh.visible_instance_count = used
