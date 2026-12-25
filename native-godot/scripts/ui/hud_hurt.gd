class_name HudHurt
extends Control
## Where a blow came from: a red arc round the middle of the screen on that side. Gold for a parry, pale for a block.

const SHOWN := 1.1
const R := 150.0

var _from: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO, Vector3.ZERO]
var _left: Array[float] = [0.0, 0.0, 0.0]
var _color: Array[Color] = [Color.RED, Color.RED, Color.RED]
var _next := 0


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func show_blow(_amount: int, how: String, from: Vector3) -> void:
	if how == "dodge":
		return
	_from[_next] = from
	_left[_next] = SHOWN
	_color[_next] = {"parry": Ui.GOLD, "block": Ui.BONE}.get(how, Color("e0452f"))
	_next = (_next + 1) % _left.size()
	queue_redraw()


func _process(dt: float) -> void:
	var any := false
	for i in _left.size():
		if _left[i] > 0.0:
			_left[i] -= dt
			any = true
	if any:
		queue_redraw()


func _draw() -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null or Game.hero == null:
		return
	for i in _left.size():
		if _left[i] <= 0.0:
			continue
		var to := _from[i] - Game.hero.global_position
		var ahead := -cam.global_basis.z
		# the angle on the screen: up is ahead, right is right
		var side := cam.global_basis.x
		var a := atan2(Vector2(to.x, to.z).dot(Vector2(side.x, side.z)), Vector2(to.x, to.z).dot(Vector2(ahead.x, ahead.z).normalized())) - PI / 2
		var c := Color(_color[i], clampf(_left[i] / SHOWN, 0.0, 1.0))
		draw_arc(size * 0.5, R, a - 0.34, a + 0.34, 18, Color(Ui.SOOT, c.a * 0.6), 13.0, true)
		draw_arc(size * 0.5, R, a - 0.32, a + 0.32, 18, c, 8.0, true)
