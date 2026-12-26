class_name GatherNode
extends Node3D
## Something lying about to be picked up: flint in the grass, a fallen limb, nettles for cord, and copper for whoever has a pick.
## The place, the id and how much it holds are the live game's (data/gather_nodes.json), and it grows back as fast as it
## does there. One piece a press.

const REGROW := 75.0 ## seconds after the last piece was taken, as in Realm
## What has no look of its own yet lies there as a limb.
const LOOKS := {"mat_flint": "gather/over_rock_flint_a", "mat_wood": "gather/over_prop_limb_a", "mat_fibre": "gather/over_plant_nettle_a", "mat_copper": "gather/over_rock_copper_a"}
const GLOW := {"mat_flint": 0.4, "mat_wood": 0.3, "mat_fibre": 0.9, "mat_copper": 0.25}

static var _paints := {}

var id := ""
var item := ""
var tier := 0 ## the pick or axe it takes
var most := 3
var left := 3

var _wait := 0.0
var _mesh: MeshInstance3D
var _size := 1.0


static func make(row: Dictionary) -> GatherNode:
	var n := GatherNode.new()
	n.id = row.id
	n.item = row.item
	n.tier = int(row.get("tier", 0))
	n.most = int(row.max)
	n.left = n.most
	n.name = n.id
	n.position = GameData.from_web(row.x, row.z)
	return n


func _ready() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = hash(id)
	_mesh = MeshInstance3D.new()
	_mesh.mesh = Models.mesh(LOOKS.get(item, LOOKS.mat_wood))
	_mesh.material_override = _paint(item)
	_mesh.rotation.y = r.randf() * TAU
	_size = r.randf_range(0.9, 1.15)
	_mesh.scale = Vector3.ONE * _size
	_mesh.visibility_range_end = 75.0
	if item == "mat_fibre":
		_mesh.lod_bias = 128.0 # the distance meshes made on import drop whole leaves
	add_child(_mesh)


## The model's own colours, with a soft light in them so it is seen in the grass at dusk. One material for each kind.
static func _paint(kind: String) -> StandardMaterial3D:
	if not _paints.has(kind):
		var m := Models.mesh(LOOKS.get(kind, LOOKS.mat_wood)).surface_get_material(0).duplicate() as StandardMaterial3D
		m.emission_enabled = true
		m.emission = Color.WHITE
		m.emission_texture = m.albedo_texture
		m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
		m.emission_energy_multiplier = GLOW.get(kind, GLOW.mat_wood)
		if kind == "mat_fibre":
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			m.alpha_scissor_threshold = 0.5
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
		_paints[kind] = m
	return _paints[kind]


func _process(dt: float) -> void:
	if _wait > 0.0:
		_wait -= dt
		if _wait <= 0.0:
			renew()


func words() -> String:
	return "Gather " + GameData.item(item).name


func take() -> bool:
	if left <= 0:
		return false
	left -= 1
	_wait = REGROW
	_show()
	return true


## As the journey has it: so many are left, and so long until it has grown back.
func keep(count: int, wait: float) -> void:
	left = clampi(count, 0, most)
	_wait = wait
	_show()


func renew() -> void:
	left = most
	_wait = 0.0
	_show()


func _show() -> void:
	_mesh.visible = left > 0
	_mesh.scale = Vector3.ONE * _size * (0.55 + 0.45 * left / most)
