class_name FoeShot
extends Node3D
## An arrow, a web, a gob of ooze or a curse on its way to where it was aimed. It only shows: the blow lands by the foe's
## own clock, on the marked ground. Kept in Pool under "foe_shot".

var _from := Vector3.ZERO
var _to := Vector3.ZERO
var _for := 0.2
var _gone := 0.0
var _arrow := MeshInstance3D.new()
var _orb := MeshInstance3D.new()

static var _shaft: ArrayMesh
static var _ball: SphereMesh


func _init() -> void:
	top_level = true
	if _ball == null:
		_ball = Kit.ball(0.16)
		var along := Basis.from_euler(Vector3(PI / 2, 0, 0))
		_shaft = FoeShapes._mesh([
			[Kit.tube(0.014, 0.014, 0.8, 5), Transform3D(along, Vector3.ZERO), Kit.TIMBER],
			[Kit.tube(0.0, 0.035, 0.12, 5), Transform3D(along, Vector3(0, 0, 0.44)), Kit.STONE],
			[Kit.box(Vector3(0.09, 0.01, 0.14)), Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.36)), Kit.BONE],
		])
	_arrow.mesh = _shaft
	_orb.mesh = _ball
	add_child(_arrow)
	add_child(_orb)


func fly(from: Vector3, to: Vector3, seconds: float, attack: Dictionary) -> void:
	_from = from
	_to = to
	_for = seconds
	_gone = 0.0
	var arrow: bool = attack.name == "arrow"
	_arrow.visible = arrow
	_orb.visible = not arrow
	if not arrow:
		_orb.material_override = Kit.paint(Color.hex(int(attack.get("color", 0xd9663a)) * 256 + 255), 2.2)
		_orb.scale = Vector3.ONE
	global_position = from
	if from.distance_to(to) > 0.2:
		look_at(to, Vector3.UP, true)


func _physics_process(dt: float) -> void:
	_gone += dt
	var k := _gone / _for
	if k < 1.0:
		global_position = _from.lerp(_to, k) + Vector3(0, sin(k * PI) * 0.35, 0)
	elif _orb.visible and k < 2.2:
		_orb.scale = Vector3(1.0 + (k - 1.0) * 5.0, 0.3, 1.0 + (k - 1.0) * 5.0) # it bursts flat over the ground
	else:
		Pool.give(self)
