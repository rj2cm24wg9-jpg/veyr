class_name Radar
extends Control
## The round map at the top right (web: Game.ts radar(), App.tsx Minimap): foes, people, friends and the goal within 46 m, turned
## with the camera, and the hour of the world under it. It is told ten times a second, as on the web. The marks are pictures
## that move, which costs the graphics card nothing; to draw the map anew would.

const REACH := 46.0
const ACROSS := 124.0
const RIM := 7.0 ## how far inside the edge the 46 metres end
const EVERY := 0.1
const COLORS := {"foe": Color("d8473a"), "elite": Color("ff8a3a"), "boss": Color("ff3a2a"), "animal": Color("b9a98a"), "person": Color("e7c35a"),
	"friend": Color("7fe08a"), "goal": Color("ffd66a")}
const SIZES := {"foe": 2.5, "elite": 3.4, "boss": 4.5, "animal": 1.8, "person": 2.5, "friend": 2.5}
const ELITES: Array[String] = ["kennelmaster", "horse", "standard_bearer", "grave_confessor", "witch"]
const PALE := Color("f4ead8")
const CLOCK := 26.0 ## the line under it

## Main says who is about: () -> [[kind, where], ...]
var about: Callable
var from: Player
var across := ACROSS
## What is on it: [kind, right, ahead], in metres.
var points: Array[Array] = []

var _wait := 0.0
var _turn := 0.0
var _marks: Array[TextureRect] = []
var _gem := Polygon2D.new()
var _north := Label.new()
var _hour := Label.new()
var _stood := -1.0 ## the hour when it was first looked at: a clock that never moves is not shown

static var _disc: GradientTexture2D
static var _dot: GradientTexture2D


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false
	if _disc == null:
		# made by the engine, and the same two for every drawing: circles of our own would be new buffers every time
		var r := (ACROSS / 2.0 - RIM) / (ACROSS / 2.0)
		var ground := Color(18 / 255.0, 15 / 255.0, 12 / 255.0, 0.62)
		_disc = _round(248, [[0.0, ground], [r * 0.33, Color("4a433b", 0.68), 0.012], [r * 0.66, Color("4a433b", 0.68), 0.012], [0.965, Color(Ui.GOLD, 0.55), 0.02]], ground)
		_dot = _round(32, [[0.0, Color.WHITE]], Color.WHITE)
	_north.text = "N"
	_north.modulate.a = 0.75
	_hour.visible = false
	for l: Label in [_north, _hour]:
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		l.add_theme_font_size_override("font_size", HudLayout.TEXT)
		add_child(l)
	_gem.polygon = [Vector2(0, -7), Vector2(5.5, 0), Vector2(0, 7), Vector2(-5.5, 0)]
	_gem.color = COLORS.goal
	_gem.visible = false
	add_child(_gem)
	var me := Polygon2D.new()
	me.polygon = [Vector2(0, -8), Vector2(6, 6), Vector2(0, 2.5), Vector2(-6, 6)]
	me.color = PALE
	me.name = "Me"
	add_child(me)
	fit(across)


## A disc with thin rings in it: [how far out, colour, how wide].
static func _round(size_: int, rings: Array, ground: Color) -> GradientTexture2D:
	var at: PackedFloat32Array = [0.0]
	var ink: PackedColorArray = [ground]
	for r: Array in rings.slice(1):
		var half: float = r[2] / 2.0
		at.append_array([r[0] - half * 1.6, r[0] - half * 0.6, r[0] + half * 0.6, r[0] + half * 1.6])
		ink.append_array([ground, r[1], r[1], ground])
	at.append_array([0.985 - 1.5 / size_, 0.995])
	ink.append_array([ground, Color(ground, 0.0)])
	var g := Gradient.new()
	g.offsets = at
	g.colors = ink
	var t := GradientTexture2D.new()
	t.gradient = g
	t.width = size_
	t.height = size_
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	return t


## The day is the shared world's; who plays alone is told the time only (web: ui/hudClock.ts).
static func clock(hour: float, day := 0) -> String:
	var minutes := int(fposmod(hour, 24.0) * 60.0)
	return ("Day %d – " % day if day > 0 else "") + "%02d:%02d" % [minutes / 60, minutes % 60]


## How wide it may be here.
func fit(wide: float) -> void:
	across = wide
	size = Vector2(wide, wide + CLOCK)
	($Me as Node2D).position = Vector2(wide, wide) / 2.0
	queue_redraw()
	_place()


## `open`: whether the HUD is to be seen, and no boss is being fought.
func follow(open: bool, dt: float) -> void:
	visible = open and about.is_valid()
	_wait -= dt
	if not visible or _wait > 0.0:
		return
	_wait = EVERY
	if _stood < 0.0:
		_stood = Game.hour
	elif Game.hour != _stood:
		_hour.visible = true
	var turn := from.yaw.global_rotation.y
	var now: Array[Array] = []
	for a: Array in about.call():
		var to: Vector3 = (a[1] - from.global_position).rotated(Vector3.UP, -turn)
		var flat := Vector2(to.x, -to.z)
		if flat.length() > REACH:
			if a[0] != "goal":
				continue
			flat = flat.normalized() * REACH
		now.append([a[0], snappedf(flat.x, 0.1), snappedf(flat.y, 0.1)])
	points = now
	_turn = turn
	_place()


func _place() -> void:
	var c := Vector2(across, across) / 2.0
	var k := (across / 2.0 - RIM) / REACH
	var goal := false
	var n := 0
	for p: Array in points:
		var at := c + Vector2(p[1], -p[2]) * k
		if p[0] == "goal":
			goal = true
			_gem.position = at
			continue
		if n == _marks.size():
			var t := TextureRect.new()
			t.mouse_filter = Control.MOUSE_FILTER_IGNORE
			t.texture = _dot
			t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			t.size = Vector2(16, 16)
			add_child(t)
			move_child(t, 0)
			_marks.append(t)
		# half as large again as on a desk: this is seen from a sofa
		var r: float = SIZES[p[0]] * 1.5
		_marks[n].visible = true
		_marks[n].scale = Vector2(r, r) / 8.0
		_marks[n].position = at - Vector2(r, r)
		_marks[n].modulate = COLORS[p[0]]
		n += 1
	_gem.visible = goal
	for i in range(n, _marks.size()):
		_marks[i].visible = false
	# north is -Z here
	_north.position = c + Vector2(sin(_turn), -cos(_turn)) * (across / 2.0 - 13.0) - _north.get_minimum_size() / 2.0
	_hour.text = clock(Game.hour, Game.day if Net.is_host() or Net.state == Net.GUEST else 0)
	var long := _hour.get_minimum_size().x
	_hour.position = Vector2(minf(c.x - long / 2.0, across - long), across + 1.0)


func _draw() -> void:
	draw_texture_rect(_disc, Rect2(0, 0, across, across), false)
