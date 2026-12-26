extends Node3D
## What was dug and found no room in the pack lies on the ground, to be picked up again within five minutes (the web's
## vm_terrain_overflow and play/terrain-pickups.ts). Each console keeps its own hero's heaps.

const REACH := 2.6
const LIES := 300.0 ## seconds
const ONE_HEAP := 1.0 ## metres within which more of the same thing goes on the same heap
const MOST := 40 ## heaps at once; the oldest goes first
const LOOK_EVERY := 0.2
const LUMPS := 5
const SEEN := 45.0

var main: Main
var heaps: Array[Heap] = []
var _wait := 0.0
var _mark: OctahedronMark


class Heap extends Node3D:
	var def: String
	var count := 0
	var left := LIES
	var _lumps: Array[Node3D] = []

	func more(n: int) -> void:
		count += n
		left = LIES
		for i in _lumps.size():
			_lumps[i].visible = i < count


## The web's own mark: an amber stone with eight sides.
class OctahedronMark extends SphereMesh:
	func _init() -> void:
		radius = 0.13
		height = 0.3
		radial_segments = 4
		rings = 1
		var amber := StandardMaterial3D.new()
		amber.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		amber.albedo_color = Color("ffbd68")
		material = amber


func _ready() -> void:
	main = get_parent()
	_mark = OctahedronMark.new()
	main.player.mined.connect(_on_mined)
	main.world.site.land.replaced.connect(clear) # another world, or a new journey


func clear() -> void:
	for h in heaps:
		h.queue_free()
	heaps.clear()


func _on_mined(r: Dictionary, _where: Vector3) -> void:
	var over: Dictionary = r.get("over", {})
	for id: String in over:
		drop(id, int(over[id]), main.player.global_position)
		main.player.said.emit("Your pack is full. %s dropped on the ground." % GameData.item(id).name)


func drop(def: String, n: int, at: Vector3) -> void:
	for h in heaps:
		if h.def == def and h.global_position.distance_to(at) < ONE_HEAP:
			h.more(n)
			return
	if heaps.size() >= MOST:
		_forget(heaps[0])
	var h := Heap.new()
	h.def = def
	add_child(h)
	h.global_position = at
	_build(h)
	h.more(n)
	heaps.append(h)
	_settle(h)


func _forget(h: Heap) -> void:
	heaps.erase(h)
	h.queue_free()


## A few lumps of what it is, and the mark over them.
func _build(h: Heap) -> void:
	var coat := CaveKit.stone()
	for ore: String in GameData.ores:
		if GameData.ores[ore].item == h.def and ore != "stone":
			var paint := StandardMaterial3D.new()
			paint.albedo_color = Color.hex((int(GameData.ores[ore].color) << 8) | 255)
			paint.roughness = 0.6
			coat = paint
			break
	var dice := RandomNumberGenerator.new()
	dice.seed = hash(h.def)
	for i in LUMPS:
		var turn := i * TAU / (LUMPS - 1)
		var out := 0.0 if i == LUMPS - 1 else 0.15
		var size := dice.randf_range(0.3, 0.38)
		var lump := _part(h, CaveKit.boulder(), Vector3(cos(turn) * out, 0.13 if out == 0.0 else -0.06, sin(turn) * out))
		lump.material_override = coat
		lump.scale = Vector3.ONE * size
		lump.rotation.y = dice.randf() * TAU
		h._lumps.append(lump)
	_part(h, _mark, Vector3(0, 0.62, 0)).name = "Mark"


func _part(h: Heap, mesh: Mesh, at: Vector3) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = mesh
	n.position = at
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.visibility_range_end = SEEN
	h.add_child(n)
	return n


## Down onto the ground, also when that was dug away from under it.
func _settle(h: Heap) -> void:
	var from := h.global_position + Vector3.UP * 0.5
	var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + Vector3.DOWN * 12.0, 3, [main.player.get_rid()]))
	if hit:
		h.global_position.y = hit.position.y


func _physics_process(dt: float) -> void:
	for h in heaps:
		h.left -= dt
		h.get_node(^"Mark").rotation.y += dt
	_wait += dt
	if _wait < LOOK_EVERY:
		return
	_wait = 0.0
	for h: Heap in heaps.duplicate():
		if h.left <= 0.0:
			_forget(h)
		elif h.global_position.distance_to(main.player.global_position) < SEEN: # further off there is no ground to lie on
			_settle(h)


## What X would do here (Main._near).
func near(here: Vector3) -> Dictionary:
	var best: Heap = null
	for h in heaps:
		if here.distance_to(h.global_position) <= (REACH if best == null else here.distance_to(best.global_position)):
			best = h
	if best == null:
		return {}
	return {"at": best.global_position, "tall": 0.35, "wide": 0.28, "act": _pick_up.bind(best),
		"label": "Pick up %d × %s" % [best.count, GameData.item(best.def).name]}


func _pick_up(h: Heap) -> void:
	var hero := main.player
	if not heaps.has(h):
		return
	if hero.bag.room_for(h.def) < 1:
		hero.said.emit("Make room before picking this up.")
		Sound.play(&"deny")
		return
	if not hero.reach_down():
		return
	var got := hero.bag.add(h.def, h.count)
	Sound.play(&"pickup")
	hero.said.emit("Picked up %d × %s" % [got, GameData.item(h.def).name])
	if got >= h.count:
		_forget(h)
	else:
		h.more(-got)
