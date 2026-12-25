extends MenuScreen
## The first page: go on, begin, load, settings, credits. B does nothing here; only Leave the game leaves.

var _rows: Array[Button] = []
var _last := Ui.bare("", Ui.HEAD, Ui.BONE)
var _on: Button
var _load: Button
var _latest: Dictionary = {}


func _init() -> void:
	var col := Ui.column(8)
	col.custom_minimum_size.x = 400
	add_child(col)
	col.set_anchors_and_offsets_preset(PRESET_CENTER_LEFT)
	col.grow_vertical = GROW_DIRECTION_BOTH
	col.add_child(Ui.bare("Veyrmarch", 68, Ui.GOLD, Ui.SERIF))
	var line := Ui.rule()
	line.custom_minimum_size.x = 400
	line.size_flags_horizontal = SIZE_SHRINK_BEGIN
	col.add_child(line)
	col.add_child(_last)
	_on = _row(col, "Continue", func() -> void: Journeys.go_on(get_tree(), _latest.slot))
	_row(col, "New journey", func() -> void: menus.open("create"))
	_load = _row(col, "Load a journey", func() -> void: menus.open("slots", {"for": "load"}))
	_row(col, "Settings", func() -> void: menus.open("settings"))
	_row(col, "Credits", func() -> void: menus.open("credits"))
	_row(col, "Leave the game", func() -> void:
		menus.open("confirm", {"title": "Leave the game?", "text": "Your journeys are kept.", "yes": "Leave", "act": func() -> void: get_tree().quit()}))


func _row(col: Control, text: String, act: Callable) -> Button:
	var b := Ui.button(text, act)
	b.custom_minimum_size = Vector2(400, 48)
	b.size_flags_horizontal = SIZE_SHRINK_BEGIN
	b.add_theme_font_size_override("font_size", Ui.HEAD)
	b.add_theme_stylebox_override("normal", Ui.box(Color(Ui.SOOT, 0.74), Color(Ui.COPPER, 0.55), 1, 10))
	col.add_child(b)
	_rows.append(b)
	return b


func open(_args: Dictionary) -> void:
	_latest = Journeys.latest()
	_on.visible = not _latest.is_empty()
	_load.visible = _on.visible
	_last.text = Journeys.words(_latest) if _on.visible else "A dark road, a warm lamp"
	var scene := menus.get_parent() as TitleScene
	if scene:
		scene.come_close(false)
		scene.wear({"body": 1, "skin": 1, "hair": 0, "hairColor": 1, "coat": 0, "beard": 0})


func hints() -> Array:
	return [["accept", "Choose"], ["back", ""]]


func on_menu(a: String) -> bool:
	return a in ["back", "pause"]
