extends MenuScreen
## Who the journey is about: a name written with the controller, and a look. Left and right change what is chosen, and the
## figure on the hill changes with it.

const ROWS := [["body", "Build"], ["skin", "Skin"], ["hair", "Hair"], ["hairColor", "Hair colour"], ["beard", "Beard"], ["coat", "Coat"]]
const START := {"body": 1, "skin": 1, "hair": 0, "hairColor": 1, "coat": 0, "beard": 0}

var look: Dictionary = START.duplicate()
var name_ := ""

var _rows: Array[Button] = []
var _name: Button
var _keys := PadKeys.new()
var _page := Ui.column(8)


func _init() -> void:
	title = "Who are you?"
	_page.custom_minimum_size.x = 470
	add_child(_page)
	_name = Ui.button("", _write)
	_name.custom_minimum_size = Vector2(470, 52)
	_page.add_child(_name)
	for r: Array in ROWS:
		var b := Ui.button(r[1], func() -> void: _turn(r[0], 1))
		b.custom_minimum_size = Vector2(470, 48)
		b.draw.connect(_paint.bind(b, r[0]))
		_page.add_child(b)
		_rows.append(b)
	var go := Ui.button("Begin", _begin)
	go.custom_minimum_size = Vector2(470, 52)
	_page.add_child(go)
	for b: Control in _page.get_children():
		b.add_theme_font_size_override("font_size", Ui.HEAD)
		b.add_theme_stylebox_override("normal", Ui.box(Color(Ui.SOOT, 0.8), Color(Ui.COPPER, 0.5), 1, 10))
		b.size_flags_horizontal = SIZE_SHRINK_BEGIN
	add_child(_keys)
	_keys.visible = false
	_keys.done.connect(func(text: String) -> void:
		name_ = text
		_shut_keys()
		_show())


func open(args: Dictionary) -> void:
	if not args.has("again"):
		look = START.duplicate()
		name_ = ""
	_shut_keys()
	_show()


func _show() -> void:
	_name.text = "Name:  " + (name_ if name_ else "press to write it")
	for b in _rows:
		b.queue_redraw()
	var scene := menus.get_parent() as TitleScene
	if scene:
		scene.come_close(true)
		scene.wear(look)


func hints() -> Array:
	if _keys.visible:
		return _keys.hints()
	return [["other", "Surprise me"], ["accept", "Choose"]]


func on_menu(a: String) -> bool:
	if _keys.visible:
		if a == "back" and _keys.text == "":
			_shut_keys()
			return true
		return _keys.on_menu(a)
	var at := get_viewport().gui_get_focus_owner()
	var i := _rows.find(at)
	match a:
		"left", "right":
			if i >= 0:
				_turn(ROWS[i][0], 1 if a == "right" else -1)
			return true
		"other":
			for r: Array in ROWS:
				look[r[0]] = randi() % _choices(r[0]).size()
			_show()
			return true
	return false


func first() -> Control:
	return _keys.first() if _keys.visible else _name


func _choices(key: String) -> Array:
	return GameData.table("console").look[key]


func _turn(key: String, way: int) -> void:
	look[key] = posmod(int(look[key]) + way, _choices(key).size())
	_show()


## A row shows its choices: words between arrows, or the colours themselves with a ring round the one taken.
func _paint(b: Button, key: String) -> void:
	var some := _choices(key)
	var mid := b.size.y * 0.5
	if str(some[0]).begins_with("#"):
		for i in some.size():
			var at := Vector2(b.size.x - 24.0 - (some.size() - 1 - i) * 36.0, mid)
			if i == int(look[key]):
				b.draw_circle(at, 16, Ui.GOLD, true, -1.0, true)
				b.draw_circle(at, 13.5, Ui.SOOT, true, -1.0, true)
			b.draw_circle(at, 12, Color(Ui.DUST, 0.6), true, -1.0, true)
			b.draw_circle(at, 11, Color(str(some[i])), true, -1.0, true)
		return
	b.draw_string(Ui.BOLD, Vector2(b.size.x - 210, mid + 8), str(some[int(look[key])]), HORIZONTAL_ALIGNMENT_CENTER, 180, Ui.HEAD, Ui.BONE)
	for x: float in [-1.0, 1.0]:
		var at := Vector2(b.size.x - 120 + x * 100, mid)
		b.draw_colored_polygon(PackedVector2Array([at + Vector2(x * 6, 0), at + Vector2(-x * 4, -7), at + Vector2(-x * 4, 7)]), Ui.GOLD)


func _write() -> void:
	_page.visible = false
	_keys.start(name_, int(GameData.table("console").nameLimit))
	_keys.visible = true
	menus.refocus()
	menus.rehint()


func _shut_keys() -> void:
	var was := _keys.visible
	_keys.visible = false
	_page.visible = true
	if was:
		menus.refocus()
		menus.rehint()


func _begin() -> void:
	if name_.strip_edges() == "":
		Game.say("Give your character a name.", "bad")
		_name.grab_focus()
		return
	menus.open("slots", {"for": "new", "who": {"name": name_.strip_edges(), "look": look.duplicate()}})
