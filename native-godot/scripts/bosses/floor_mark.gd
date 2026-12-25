class_name FloorMark
extends MeshInstance3D
## A warning on the floor, drawn before a blow lands: the rim is where it will hit, and it fills as the blow comes. All
## of them share one mesh and one shader, and are lent out by the Spare.

const DANGER := Color("ff5a2c")
const HELP := Color("4fbf9a") ## a ring you want to stand in
const POOL := "boss_mark"
const LIFT := 0.09

static var _square: PlaneMesh
static var _paint: ShaderMaterial


static func stock() -> void:
	Spare.stock(POOL, FloorMark.new, 16)


static func lend() -> FloorMark:
	return Spare.take(POOL) as FloorMark


func _init() -> void:
	if _square == null:
		_square = PlaneMesh.new()
		_square.size = Vector2(2, 2)
		_paint = ShaderMaterial.new()
		_paint.shader = preload("res://scripts/bosses/floor_mark.gdshader")
	mesh = _square
	material_override = _paint
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	tone(DANGER)


## The Spare calls this when the mark comes back.
func rest() -> void:
	tone(DANGER)


func tone(c: Color) -> void:
	set_instance_shader_parameter(&"tint", c.lightened(0.25) if Settings.on("high_contrast") else c)


func circle(at: Vector3, r: float, full: float) -> void:
	_put(at, 0.0, Vector3(r, 1, r), Vector4(0, r, 0, full))


func fan(at: Vector3, yaw: float, r: float, half: float, full: float) -> void:
	_put(at, yaw, Vector3(r, 1, r), Vector4(1, r, half, full))


func lane(at: Vector3, yaw: float, length: float, half: float, full: float) -> void:
	_put(at + Vector3(sin(yaw), 0, cos(yaw)) * length * 0.5, yaw, Vector3(half, 1, length * 0.5), Vector4(2, length, half, full))


func ring(at: Vector3, r: float) -> void:
	_put(at, 0.0, Vector3(r, 1, r), Vector4(3, r, 0, 1))


func _put(at: Vector3, yaw: float, size: Vector3, form: Vector4) -> void:
	global_transform = Transform3D(Basis(Vector3.UP, yaw).scaled_local(size), at + Vector3.UP * LIFT)
	set_instance_shader_parameter(&"form", form)
