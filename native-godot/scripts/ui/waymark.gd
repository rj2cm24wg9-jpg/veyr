class_name Waymark
extends Control
## A gold mark over the place the step is about, with how far it is. Out of view it waits at the side to turn to.

const OVER := 2.6 ## how high above the place it floats
const LOW := 0.7 ## as far down as it goes: under the step card, over the hotbar
const NEAR := 3.0 ## closer than this the prompt says enough

var at: Variant = null ## Vector3, or null for nothing
var from: Node3D
var margin := 0.0 ## what a television may hide at each side

var _side := 0.0
var _text := ""


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false


func follow(camera: Camera3D, open: bool) -> void:
	visible = open and at != null and from != null and from.global_position.distance_to(at) > NEAR
	if not visible:
		return
	var there: Vector3 = at + Vector3.UP * OVER
	var view := get_parent_area_size()
	var local := camera.global_transform.affine_inverse() * there
	var spot := camera.unproject_position(there) * view / get_viewport_rect().size
	var edge := margin + 24.0
	var side := 0.0
	if local.z > -0.1 or spot.x < edge or spot.x > view.x - edge:
		side = 1.0 if local.x > 0.0 else -1.0
		spot = Vector2(view.x - edge if side > 0.0 else edge, view.y * LOW)
	position = Vector2(spot.x, clampf(spot.y, view.y * 0.12, view.y * LOW))
	var text := "%d m" % roundi(from.global_position.distance_to(at))
	# to move it costs nothing; to draw it anew does
	if side != _side or text != _text:
		_side = side
		_text = text
		queue_redraw()


func _draw() -> void:
	var d := PackedVector2Array([Vector2(0, -13), Vector2(10, 0), Vector2(0, 13), Vector2(-10, 0)])
	if _side != 0.0:
		d = PackedVector2Array([Vector2(_side * 15, 0), Vector2(-_side * 7, -13), Vector2(-_side * 7, 13)])
	var rim := PackedVector2Array()
	for p in d:
		rim.append(p * 1.35)
	# not draw_colored_polygon: that makes the graphics card two new buffers every time
	for part: Array in [[rim, Color(Hud.INK, 0.85)], [d, Hud.GOLD]]:
		draw_primitive(part[0], [part[1]], [])
	var f := get_theme_default_font()
	var wide := f.get_string_size(_text, HORIZONTAL_ALIGNMENT_LEFT, -1, HudLayout.TEXT).x
	var to := Vector2(-wide / 2.0, 34)
	draw_string_outline(f, to, _text, HORIZONTAL_ALIGNMENT_LEFT, -1, HudLayout.TEXT, 6, Color(Hud.INK, 0.9))
	draw_string(f, to, _text, HORIZONTAL_ALIGNMENT_LEFT, -1, HudLayout.TEXT, Hud.BONE)
