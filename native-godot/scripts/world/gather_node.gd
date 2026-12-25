class_name GatherNode
extends Node3D
## Something lying about to be picked up: flint in the grass, a fallen limb. The place, the id and how much it holds are
## the live game's (data/gather_nodes.json), and it grows back as fast as it does there. One piece a press.

const REGROW := 75.0 ## seconds after the last piece was taken, as in Realm
const FLINT := Color("77788c")
const LIMB := Color("8a6242")
const FLAX := Color("8f9a5a")

var id := ""
var item := ""
var most := 3
var left := 3

var _wait := 0.0
var _mesh: MeshInstance3D


static func make(row: Dictionary) -> GatherNode:
	var n := GatherNode.new()
	n.id = row.id
	n.item = row.item
	n.most = int(row.max)
	n.left = n.most
	n.name = n.id
	n.position = GameData.from_web(row.x, row.z)
	return n


func _ready() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = hash(id)
	var parts: Array = []
	if item == "mat_flint":
		for i in 6:
			var a := TAU * i / 6.0 + r.randf() * 0.5
			var size := r.randf_range(0.22, 0.42)
			parts.append([Kit.tube(0.02, size * 0.55, size * 1.5, 5), Transform3D(Basis.from_euler(Vector3(r.randf_range(-0.7, 0.7), a, r.randf_range(-0.7, 0.7))), Vector3(cos(a) * 0.42, size * 0.5, sin(a) * 0.42))])
	elif item == "mat_fibre":
		for i in 14:
			var a := TAU * i / 14.0 + r.randf() * 0.4
			var tall := r.randf_range(0.7, 1.15)
			parts.append([Kit.tube(0.005, 0.035, tall, 4), Transform3D(Basis.from_euler(Vector3(r.randf_range(0.1, 0.35), a, 0)), Vector3(sin(a) * 0.22, tall * 0.48, cos(a) * 0.22))])
	else:
		var turn := r.randf() * TAU
		for b: Array in [[2.2, 0.13, 0.0, 0.0], [1.0, 0.07, 0.45, 0.8], [0.8, 0.06, -0.5, -0.9]]:
			var way := Basis(Vector3.UP, turn + b[3]) * Basis(Vector3.RIGHT, PI / 2 - 0.09)
			parts.append([Kit.tube(b[1] * 0.6, b[1], b[0], 7), Transform3D(way, Vector3(sin(turn), 0, cos(turn)) * b[2] + Vector3(0, 0.18, 0))])
	# a soft light of its own, so it is seen in the grass at dusk
	_mesh = Kit.put(self, Kit.merge(parts), Vector3.ZERO, {"mat_flint": FLINT, "mat_fibre": FLAX}.get(item, LIMB), Vector3.ZERO, 0.45)
	_mesh.visibility_range_end = 75.0


func _process(dt: float) -> void:
	if _wait > 0.0:
		_wait -= dt
		if _wait <= 0.0:
			renew()


func words() -> String:
	return "Gather " + str(GameData.item(item).name).to_lower()


func take() -> bool:
	if left <= 0:
		return false
	left -= 1
	_wait = REGROW
	_show()
	return true


func renew() -> void:
	left = most
	_wait = 0.0
	_show()


func _show() -> void:
	_mesh.visible = left > 0
	_mesh.scale = Vector3.ONE * (0.55 + 0.45 * left / most)
