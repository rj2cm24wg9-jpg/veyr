class_name Minimap
extends Control
## The round minimap that turns with the camera (web App.tsx Minimap): foes, people, shrines, friends and the goal
## within the web radar's 46 m, the player an arrow at the middle pointing where the camera looks, north ticked on
## the rim. Main.radar says what stands where, in metres right and ahead of the hero; this only draws it, and only
## anew when what it would draw has changed by half a metre or the camera has turned.

const RANGE := 46.0 ## the web radar's reach, RADAR_R (Game.ts)
const COLORS := {
	"m": Color("d8473a"), "e": Color("ff8a3a"), "b": Color("ff3a2a"), "a": Color("b9a98a"),
	"n": Color("e7c35a"), "s": Color("7fc4e8"), "p": Color("c9b8ff"), "f": Color("7fe08a"),
	"o": Color("ffd66a"), "g": Color("fff3c4"),
}

var _pts: Array = [] ## [right, ahead, kind], metres round the hero, turned with the camera
var _yaw := 0.0 ## the camera's bearing, for the north tick
var _drawn := "" ## what was last drawn, so standing still draws nothing anew


func _init() -> void:
	custom_minimum_size = Vector2(132, 132)
	mouse_filter = Control.MOUSE_FILTER_IGNORE


## What stands round the hero now. Redraws only when a blip has moved half a metre, come or gone, or the
## camera has turned enough for the north tick to move.
func show_radar(pts: Array, yaw: float) -> void:
	var key := "%.2f" % snappedf(yaw, 0.05)
	for p: Array in pts:
		key += "|%s,%.1f,%.1f" % [p[2], snappedf(float(p[0]), 0.5), snappedf(float(p[1]), 0.5)]
	if key == _drawn:
		return
	_drawn = key
	_pts = pts
	_yaw = yaw
	queue_redraw()


func _draw() -> void:
	var c := size * 0.5
	var r := minf(size.x, size.y) * 0.5
	var k := (r - 7.0) / RANGE
	draw_circle(c, r - 1.5, Color(18.0 / 255, 15.0 / 255, 12.0 / 255, 0.62))
	for f: float in [0.33, 0.66]:
		draw_arc(c, (r - 7.0) * f, 0, TAU, 48, Color(231.0 / 255, 220.0 / 255, 200.0 / 255, 0.08), 1.0, true)
	# north, where it stands round the rim as the camera turns
	var north := c + Vector2(-sin(_yaw), -cos(_yaw)) * (r - 8.0)
	draw_string(Ui.SERIF, north + Vector2(-6, 5), "N", HORIZONTAL_ALIGNMENT_CENTER, 12, 13,
		Color(231.0 / 255, 220.0 / 255, 200.0 / 255, 0.75))
	for p: Array in _pts:
		var at := c + Vector2(float(p[0]) * k, -float(p[1]) * k)
		var kind := str(p[2])
		var color: Color = COLORS.get(kind, Color.WHITE)
		if kind == "o": # the goal, a diamond
			draw_colored_polygon([at + Vector2(0, -5), at + Vector2(4, 0), at + Vector2(0, 5), at + Vector2(-4, 0)], color)
		elif kind in ["s", "p"]: # a shrine or a road out, square
			draw_rect(Rect2(at - Vector2(2.5, 2.5), Vector2(5, 5)), color)
		else:
			draw_circle(at, 4.5 if kind == "b" else 3.4 if kind == "e" else 1.8 if kind == "a" else 2.5, color)
	# the player: an arrow pointing where the camera looks, which is up the disc
	draw_colored_polygon([c + Vector2(0, -6), c + Vector2(4.5, 4.5), c + Vector2(0, 2), c + Vector2(-4.5, 4.5)],
		Color("f4ead8"))
	draw_arc(c, r - 1.5, 0, TAU, 64, Color(207.0 / 255, 164.0 / 255, 90.0 / 255, 0.4), 1.5, true)
