class_name MapScreen
extends MenuPage
## The painted map of the land we are in (web/src/ui/PaintedMap.tsx, mapPaint.ts): fog over what has not been walked, a mark for
## everybody and everything known, and what the lit mark is. North is up and east on the right, as on the web game's.

const PAPER := Color("d6b684")
const FOG := Color("b89a6e")
const INK := Color("51422c")
const EDGE := Color("76513b")
const PALETTE := {"over": ["67754a", "8a8c51", "52786e", "b38248"]}
const KINDS := {"me": "You", "goal": "Objective", "npc": "Person", "ally": "Companion"}
const COLORS := {"me": Color("2b1d18"), "goal": Color("a3271f"), "npc": Color("3d5a34"), "ally": Color("2c4f86")}
const APART := 20.0 ## how far one mark keeps from another
const AGAIN := 0.5

## Main says what is to be seen: () -> {zone, survey, marks: [{k, label, x, z, yaw}], caves} in the web game's coordinates,
## ourselves first. The caves found come after the marks, each with the pages of the journal it has (CaveJournal).
var chart: Callable

var _room := Vector2(600, 400)
var _now: Dictionary
var _ids: Array[String] = []
var _told: Array[Dictionary] = [] ## the lines under the marks: a cave, or a page of its journal
var _page := PanelContainer.new() ## a page lies over the map
var _field := Control.new()
var _list := VBoxContainer.new()
var _said := Label.new()
var _caption := Label.new()
var _wash: GradientTexture2D
var _fog: ImageTexture
var _fogged := ""
var _lit := 0
var _clock := 0.0


static func make(chart_: Callable, room: Vector2) -> MapScreen:
	var s := MapScreen.new()
	s.chart = chart_
	s._room = room
	return s


func title() -> String:
	return "Map"


func hints() -> Array:
	return [[12, "Up", ""], [13, "Down", "Look at"], [1, "Escape", "Back"]]


func _ready() -> void:
	custom_minimum_size.y = _room.y
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	add_theme_constant_override("separation", 6)
	add_child(_caption)
	var both := HBoxContainer.new()
	both.size_flags_vertical = Control.SIZE_EXPAND_FILL
	both.add_theme_constant_override("separation", 12)
	add_child(both)
	_field.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_field.clip_contents = true
	_field.draw.connect(_paint)
	both.add_child(_field)
	_field.add_child(_page)
	_page.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_page.hide()
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size.x = _room.x * 0.34
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	both.add_child(scroll)
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_list)
	# two lines are kept for it, so that nothing moves as the marks are gone through
	_said.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_said.max_lines_visible = 2
	_said.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_said.custom_minimum_size.y = 2.0 * _said.get_line_height() + 4.0
	add_child(_said)
	var ink := Gradient.new()
	ink.offsets = [0.12, 0.66, 1.0]
	ink.colors = [Color.WHITE, Color(1, 1, 1, 0.47), Color(1, 1, 1, 0)]
	_wash = GradientTexture2D.new()
	_wash.gradient = ink
	_wash.fill = GradientTexture2D.FILL_RADIAL
	_wash.fill_from = Vector2(0.5, 0.5)
	_wash.fill_to = Vector2(1.0, 0.5)
	drawn.emit(true) # it fits the panel: only the list in it is ever scrolled
	_look()


## Friends walk on while we look.
func _process(dt: float) -> void:
	_clock += dt
	if _clock > AGAIN:
		_clock = 0.0
		_look()


func _look() -> void:
	_now = chart.call()
	var ids: Array[String] = []
	for m: Dictionary in _now.marks:
		ids.append("%s:%s" % [m.k, m.label])
	_told.clear()
	for c: Dictionary in _now.get("caves", []):
		_told.append(c)
		_told.append_array(c.sketches)
	for c in _told:
		ids.append("cave:%s:%s" % [c.id, c.get("name", "")])
	if ids != _ids:
		var was := _ids[_lit] if _lit < _ids.size() else ""
		_ids = ids
		for c in _list.get_children():
			_list.remove_child(c)
			c.queue_free()
		for i in ids.size():
			var words: String
			if i < _now.marks.size():
				var m: Dictionary = _now.marks[i]
				words = KINDS[m.k] if m.k in ["me", "goal"] else m.label
			else:
				var c := _told[i - _now.marks.size()]
				words = c.name if c.has("name") else c.title
				if i == _now.marks.size():
					var head := Label.new()
					head.text = "Caves found"
					head.add_theme_color_override("font_color", Ui.GOLD)
					_list.add_child(head)
			var b := row(words, "", Color.WHITE, _choose.bind(i))
			b.focus_entered.connect(_choose.bind(i))
			_list.add_child(b)
		var rows := MenuFocus.buttons(_list)
		MenuFocus.chain(rows)
		rows[maxi(0, ids.find(was))].grab_focus()
	if _fogged != _now.survey or _fog == null:
		_fogged = _now.survey
		_lift()
	_caption.text = "%s     %d%% explored" % [GameData.table("zones")[_now.zone].name, Survey.percent(Survey.read(_now.survey))]
	_field.queue_redraw()


func _choose(i: int) -> void:
	_lit = i
	_page.hide()
	if i >= _now.marks.size():
		_tell(_told[i - _now.marks.size()])
		return
	var m: Dictionary = _now.marks[i]
	_said.text = "Your position" if m.k == "me" else "%s: %s" % [KINDS[m.k], m.label]
	_field.queue_redraw()


## A cave says where it is and how hard; a page of the journal is laid over the map.
func _tell(c: Dictionary) -> void:
	_said.text = c.about if c.has("about") else "Cave journal: %s" % c.title
	_field.queue_redraw()
	if c.has("about"):
		return
	for n in _page.get_children():
		_page.remove_child(n)
		n.queue_free()
	var paper := StyleBoxFlat.new()
	paper.bg_color = Color("dcc99f")
	paper.border_color = EDGE
	paper.set_border_width_all(1)
	paper.set_content_margin_all(16)
	_page.add_theme_stylebox_override("panel", paper)
	var all := VBoxContainer.new()
	_page.add_child(all)
	var drawing := TextureRect.new()
	drawing.texture = load(CaveJournal.picture(c.id))
	drawing.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	drawing.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	drawing.size_flags_vertical = Control.SIZE_EXPAND_FILL
	all.add_child(drawing)
	for words: String in [c.title, c.note]:
		var l := Label.new()
		l.text = words
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.add_theme_color_override("font_color", Color("3a2a1c"))
		l.add_theme_font_size_override("font_size", Ui.BODY)
		if words == c.title:
			l.add_theme_font_override("font", Ui.BOLD)
		all.add_child(l)
	_page.show()


## One soft dot of paper for each cell that has not been walked.
func _lift() -> void:
	var seen := Survey.read(_fogged)
	var img := Image.create_empty(Survey.SIZE, Survey.SIZE, false, Image.FORMAT_RGBA8)
	for z in Survey.SIZE:
		for x in Survey.SIZE:
			var i := z * Survey.SIZE + x
			img.set_pixel(x, Survey.SIZE - 1 - z, Color(FOG, 0.0 if seen[i >> 3] & (1 << (i & 7)) else 0.96))
	_fog = ImageTexture.create_from_image(img)


## Where the land lies in the frame.
func _land() -> Rect2:
	var b: Dictionary = GameData.table("zones")[_now.zone].bounds
	var wide := Vector2(b.maxX - b.minX, b.maxZ - b.minZ)
	var k := minf((_field.size.x - 24.0) / wide.x, (_field.size.y - 24.0) / wide.y)
	return Rect2(_field.size * 0.5 - wide * k * 0.5, wide * k)


func spot(x: float, z: float) -> Vector2:
	var b: Dictionary = GameData.table("zones")[_now.zone].bounds
	var on := _land()
	return on.position + Vector2(clampf((x - b.minX) / (b.maxX - b.minX), 0.0, 1.0), clampf((b.maxZ - z) / (b.maxZ - b.minZ), 0.0, 1.0)) * on.size


## Marks that would cover one another step aside, the more important ones last.
func pins() -> Array[Vector2]:
	var out: Array[Vector2] = []
	var inside := Rect2(Vector2.ZERO, _field.size).grow(-14.0)
	for m: Dictionary in _now.marks:
		var at := spot(m.x, m.z)
		var to := at
		var n := 0
		while n < 64 and (n > 0 and not inside.has_point(to) or out.any(func(p: Vector2) -> bool: return p.distance_to(to) < APART)):
			n += 1
			to = at + Vector2.from_angle(n * 2.4) * 8.0 * sqrt(n)
		out.append(to)
	return out


func _paint() -> void:
	_field.draw_rect(Rect2(Vector2.ZERO, _field.size), PAPER)
	var on := _land()
	var r := RandomNumberGenerator.new()
	r.seed = hash(_now.zone)
	var colors: Array = PALETTE.get(_now.zone, PALETTE.over)
	for i in 42:
		var at := on.position + Vector2(r.randf(), r.randf()) * on.size
		var half := Vector2(0.11 + r.randf() * 0.28, 0.07 + r.randf() * 0.28) * on.size
		_field.draw_set_transform(at, (r.randf() - 0.5) * 1.7)
		_field.draw_texture_rect(_wash, Rect2(-half, half * 2.0), false, Color(Color(colors[i % colors.size()]), 0.24 + r.randf() * 0.34))
	_field.draw_set_transform(Vector2.ZERO)
	for i in 26:
		var mid := on.position + Vector2(r.randf(), r.randf()) * on.size
		var a := minf(on.size.x, on.size.y) * (0.04 + r.randf() * 0.12)
		var ring := PackedVector2Array()
		for j in 21:
			var t := j / 20.0 * TAU
			var far := a * (1.0 + 0.17 * sin(3.0 * t + i) + 0.1 * cos(5.0 * t + i))
			ring.append(mid + Vector2(cos(t), sin(t) * 0.56) * far)
		_field.draw_polyline(ring, Color(INK, 0.26), 1.0, true)
	_field.draw_texture_rect(_fog, on, false)
	# the paper outside the land, over whatever ran past its edge
	for side: Rect2 in [Rect2(0, 0, _field.size.x, on.position.y), Rect2(0, on.end.y, _field.size.x, _field.size.y - on.end.y),
			Rect2(0, 0, on.position.x, _field.size.y), Rect2(on.end.x, 0, _field.size.x - on.end.x, _field.size.y)]:
		_field.draw_rect(side, PAPER)
	_field.draw_rect(Rect2(Vector2.ZERO, _field.size).grow(-5.0), EDGE, false, 1.0)
	_field.draw_string(Ui.BOLD, Vector2(_field.size.x - 30, 30), "N", HORIZONTAL_ALIGNMENT_CENTER, 20, Ui.BODY, EDGE)
	var at := pins()
	for i in range(at.size() - 1, -1, -1):
		var home := spot(_now.marks[i].x, _now.marks[i].z)
		if home != at[i]:
			_field.draw_line(home, at[i], Color(INK, 0.6), 1.0, true)
	for i in range(at.size() - 1, -1, -1):
		if i != _lit:
			_pin(_now.marks[i], at[i], false)
	if _lit < at.size():
		_pin(_now.marks[_lit], at[_lit], true)


## Told apart by shape as well as by colour.
func _pin(m: Dictionary, at: Vector2, lit: bool) -> void:
	var big := 1.4 if lit else 1.0
	if lit:
		_field.draw_circle(at, 15.0, Color(Ui.GOLD, 0.9))
		_field.draw_arc(at, 15.0, 0.0, TAU, 32, INK, 1.5, true)
	var shape: PackedVector2Array
	match m.k:
		"me": shape = [Vector2(0, -9), Vector2(6, 7), Vector2(0, 4), Vector2(-6, 7)]
		"goal": shape = [Vector2(0, -8), Vector2(7, 0), Vector2(0, 8), Vector2(-7, 0)]
		"ally": shape = [Vector2(-6, -6), Vector2(6, -6), Vector2(6, 6), Vector2(-6, 6)]
		_:
			for i in 12:
				shape.append(Vector2.from_angle(i * TAU / 12.0) * 5.5)
	shape = Transform2D(m.get("yaw", 0.0), Vector2.ONE * big, 0.0, at) * shape
	_field.draw_colored_polygon(shape, COLORS[m.k])
	shape.append(shape[0])
	_field.draw_polyline(shape, Color("fff4d4"), 1.5, true)
