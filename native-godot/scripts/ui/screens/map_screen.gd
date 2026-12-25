extends MenuScreen
## The land the hero is in, painted from its own ground: water, paths and slopes, with the places and people on it. The
## right stick moves over it and LT and RT bring it nearer. North is up.
## args: here, a shrine's id: then the list is the shrines the hero has found, and A says where to go.

const CELLS := 128
const PAINT := {"grass": Color("6f7448"), "path": Color("b39a6c"), "stone": Color("8d8577"), "wood": Color("7d5f41"), "sand": Color("c2a871"),
	"snow": Color("d8d8dc"), "mud": Color("6a5640"), "water": Color("4d6a78"), "ash": Color("7b7480"), "floor": Color("8d8577")}

var _name := Ui.para("", Ui.HEAD + 4, Ui.GOLD)
var _sub := Ui.para("", Ui.BODY, Ui.DUST)
var _list := Ui.column(4)
var _rows: Array[Button] = []
var _field := Control.new()
var _marks: Array[Dictionary] = []
var _picture: ImageTexture
var _painted := ""
var _image: Image
var _next := 0
var _near := 1.0
var _middle := Vector2.ZERO
var _lit := -1
## the shrine the hero stands at, when the map was opened to travel from it
var _here := ""


func _init() -> void:
	title = "Map"
	var row := Ui.row(20)
	add_child(row)
	Ui.fill(row)
	var frame := PanelContainer.new()
	frame.add_theme_stylebox_override("panel", Ui.plate(1.0, 4))
	frame.size_flags_horizontal = SIZE_EXPAND_FILL
	frame.size_flags_stretch_ratio = 1.7
	row.add_child(frame)
	_field.clip_contents = true
	_field.mouse_filter = MOUSE_FILTER_IGNORE
	_field.draw.connect(_paint)
	frame.add_child(_field)
	var side := Ui.column(6)
	side.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(side)
	_name.add_theme_font_override("font", Ui.SERIF)
	side.add_child(_name)
	side.add_child(_sub)
	side.add_child(Ui.scroll(_list))


func open(args: Dictionary) -> void:
	_here = str(args.get("here", ""))
	var z: Dictionary = GameData.table("console").zones.get(Play.zone, {})
	_name.text = str(z.get("name", ""))
	_sub.text = str(z.get("sub", ""))
	if Play.hero:
		_middle = Vector2(Play.hero.global_position.x, Play.hero.global_position.z)
	_near = 1.6
	_mark()
	if _here:
		_sub.text = "Where will you go?" if _marks.size() > 1 else "You have found no other shrine yet."
	if _painted != Play.zone:
		_painted = Play.zone
		_image = Image.create_empty(CELLS, CELLS, false, Image.FORMAT_RGB8)
		_image.fill(Color("5c553f"))
		_picture = ImageTexture.create_from_image(_image)
		_next = 0
	_field.queue_redraw()


func hints() -> Array:
	return ([["accept", "Travel"]] if _here else []) + [["page_next", "Nearer"], ["page_previous", "Farther"]]


## At a shrine, the first place to go to; otherwise the hero.
func first() -> Control:
	return _rows[1] if _here and _marks.size() > 1 else _rows[0]


func on_menu(a: String) -> bool:
	if a in ["page_next", "page_previous"]:
		_near = clampf(_near * (1.6 if a == "page_next" else 1.0 / 1.6), 1.0, 6.6)
		_field.queue_redraw()
		return true
	return false


func _bounds() -> Rect2:
	if Play.world and Play.world.has_method(&"bounds"):
		return Play.world.call(&"bounds")
	return Rect2(-60, -60, 120, 120)


## You, the bosses that are awake here, and everything that can be used or spoken to.
func _mark() -> void:
	_marks.clear()
	if Play.hero:
		_marks.append({"at": Vector2(Play.hero.global_position.x, Play.hero.global_position.z), "words": "You", "color": Ui.BONE, "me": true})
	if _here:
		for s: Dictionary in GameData.table("console").shrines:
			if s.id != _here and (s.id == "hearthfen" or Play.has_flag("sh_" + s.id) or (s.id == "forest" and Play.has_flag("shrine"))):
				_marks.append({"at": Vector2(s.x, s.z), "words": s.name, "color": Ui.AMBER, "shrine": s.id, "away": s.zone != Play.zone})
		_list_marks()
		return
	for f in Play.foes:
		if is_instance_valid(f) and f.get(&"boss_id"):
			_marks.append({"at": Vector2(f.global_position.x, f.global_position.z), "words": str(GameData.bosses[f.get(&"boss_id")].name), "color": Ui.BLOOD})
	for s: Dictionary in GameData.table("console").stations + GameData.table("console").shrines:
		if s.zone == Play.zone and _bounds().has_point(Vector2(s.x, s.z)) and Play.world.has_method(&"shows_station"):
			_marks.append({"at": Vector2(s.x, s.z), "words": s.name, "color": Ui.AMBER})
	for o in Play.offers:
		if o.work or _marks.size() > 40:
			continue
		var words := o.words()
		if words:
			_marks.append({"at": Vector2(o.at.x, o.at.z), "words": words.trim_prefix("Talk to "), "color": Ui.GOLD})
	_list_marks()


func _list_marks() -> void:
	for i in maxi(_marks.size(), _rows.size()):
		if i >= _rows.size():
			var b := Ui.button("", _take.bind(i))
			b.custom_minimum_size.y = 38
			b.clip_text = true
			b.focus_entered.connect(_go.bind(i))
			_rows.append(b)
			_list.add_child(b)
		_rows[i].visible = i < _marks.size()
		if i < _marks.size():
			_rows[i].text = "%s%s" % [_marks[i].words, _far(_marks[i].at) if not _marks[i].get("away", false) else ""]


func _far(at: Vector2) -> String:
	if Play.hero == null:
		return ""
	var d := at - Vector2(Play.hero.global_position.x, Play.hero.global_position.z)
	if d.length() < 2.0:
		return ""
	# +Z is north and +X is east, as the signs in the land have it
	var way: String = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][posmod(roundi(atan2(d.x, d.y) / (PI / 4)), 8)]
	return ",  %d m %s" % [int(d.length()), way]


func _take(i: int) -> void:
	if _marks[i].has("shrine"):
		menus.close()
		Events.travel_wanted.emit(_marks[i].shrine)
	else:
		_go(i)


func _go(i: int) -> void:
	_lit = i
	if i < _marks.size() and not _marks[i].get("away", false):
		_middle = _marks[i].at
	_field.queue_redraw()


func _process(dt: float) -> void:
	if not visible:
		return
	# the ground is read a few rows at a time, so that opening the map is instant
	if _next < CELLS and Play.world:
		var b := _bounds()
		var till := mini(_next + 8, CELLS)
		for y in range(_next, till):
			for x in CELLS:
				var p := b.position + Vector2(1.0 - (x + 0.5) / CELLS, 1.0 - (y + 0.5) / CELLS) * b.size
				_image.set_pixel(x, y, _ground(p))
		_next = till
		_picture.update(_image)
		_field.queue_redraw()
	var v := Input.get_vector("look_left", "look_right", "look_up", "look_down", 0.2)
	if v != Vector2.ZERO:
		var b := _bounds()
		_middle = (_middle + Vector2(-v.x, -v.y) * dt * b.size.y * 0.7 / _near).clamp(b.position, b.end)
		_field.queue_redraw()


func _ground(p: Vector2) -> Color:
	var h: float = Play.world.call(&"height_at", p.x, p.y)
	var c: Color = PAINT.get(str(Play.world.call(&"surface_at", p.x, p.y)), Color("6f7448"))
	var water: float = Play.world.call(&"water_at", p.x, p.y)
	if water > h:
		return PAINT.water.darkened(clampf((water - h) * 0.08, 0.0, 0.35))
	# light from the west, as the evening sun has it, and a little unevenness like paint
	var slope: float = h - float(Play.world.call(&"height_at", p.x - 1.5, p.y))
	c = c.lightened(clampf(slope * 0.18, 0.0, 0.3)) if slope > 0.0 else c.darkened(clampf(-slope * 0.22, 0.0, 0.4))
	return c.darkened(0.06 * absf(sin(p.x * 0.73 + p.y * 0.31) * cos(p.y * 0.47)))


## What is on the hero's right as they walk north is on the right here. In this land that is -X, which its signs call west,
## so east lies on the left of the map, and the map says so.
func _spot(at: Vector2, land: Rect2, k: float) -> Vector2:
	return _field.size * 0.5 + (land.get_center() - at) * k


func _paint() -> void:
	var b := _bounds()
	var k := minf(_field.size.x / b.size.x, _field.size.y / b.size.y) * _near
	# the middle stays where the land still fills the frame
	var half := _field.size * 0.5 / k
	var room := (b.size * 0.5 - half).max(Vector2.ZERO)
	var mid := _middle.clamp(b.get_center() - room, b.get_center() + room)
	var seen := Rect2(mid - b.size * 0.5, b.size)
	_field.draw_rect(Rect2(Vector2.ZERO, _field.size), Color("2a2430"))
	_field.draw_texture_rect(_picture, Rect2(_field.size * 0.5 + (mid - b.end) * k, b.size * k), false)
	for i in range(_marks.size() - 1, -1, -1):
		var m := _marks[i]
		if m.get("away", false):
			continue
		var p := _spot(m.at, seen, k)
		if m.has("me"):
			var way := Vector2(-sin(Play.hero.heading), -cos(Play.hero.heading))
			var side := Vector2(-way.y, way.x)
			var tri := PackedVector2Array([p + way * 14, p - way * 9 + side * 9, p - way * 4, p - way * 9 - side * 9])
			_field.draw_colored_polygon(tri, Ui.BONE)
			tri.append(tri[0])
			_field.draw_polyline(tri, Ui.SOOT, 2.0, true)
		else:
			var r := 9.0 if i == _lit else 7.0
			var d := PackedVector2Array([p + Vector2(0, -r), p + Vector2(r, 0), p + Vector2(0, r), p + Vector2(-r, 0)])
			_field.draw_colored_polygon(d, m.color)
			d.append(d[0])
			_field.draw_polyline(d, Ui.SOOT, 2.0, true)
		if i == _lit and not m.has("me"):
			var words: String = m.words
			var w := Ui.BOLD.get_string_size(words, HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.BODY).x
			var at := Vector2(clampf(p.x - w * 0.5, 6, _field.size.x - w - 6), p.y - 16)
			_field.draw_string_outline(Ui.BOLD, at, words, HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.BODY, 7, Ui.SOOT)
			_field.draw_string(Ui.BOLD, at, words, HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.BODY, Ui.BONE)
	for l: Array in [["N", Vector2(_field.size.x * 0.5 - 8, 26)], ["E", Vector2(12, _field.size.y * 0.5 + 8)], ["W", Vector2(_field.size.x - 34, _field.size.y * 0.5 + 8)]]:
		_field.draw_string_outline(Ui.SERIF, l[1], l[0], HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.HEAD, 7, Ui.SOOT)
		_field.draw_string(Ui.SERIF, l[1], l[0], HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.HEAD, Ui.GOLD)
