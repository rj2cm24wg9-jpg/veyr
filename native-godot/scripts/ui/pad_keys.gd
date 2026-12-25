class_name PadKeys
extends VBoxContainer
## A keyboard for a controller: A types, X takes the last letter away, Y is a space, LB or RB changes capitals, Menu or
## Done finishes. A real keyboard types into it as well.

signal done(text: String)

const LINES := ["1234567890", "QWERTYUIOP", "ASDFGHJKL'", "ZXCVBNM-"]

var text := ""
var limit := 18
var _upper := true
var _keys: Array[Button] = []
var _shown := Ui.words("", Ui.TITLE, Ui.BONE, Ui.SERIF)


func _init() -> void:
	add_theme_constant_override("separation", 8)
	var plate := PanelContainer.new()
	_shown.custom_minimum_size = Vector2(560, 48)
	plate.add_child(_shown)
	add_child(plate)
	for l: String in LINES:
		var row := Ui.row(6)
		for c in l:
			row.add_child(_key(c))
		add_child(row)
	var last := Ui.row(6)
	for b: Array in [["Capitals", _capitals, 128], ["Space", type.bind(" "), 150], ["Delete", take, 116], ["Done", finish, 154]]:
		var k := Ui.button(b[0], b[1])
		k.custom_minimum_size = Vector2(b[2], 50)
		k.alignment = HORIZONTAL_ALIGNMENT_CENTER
		last.add_child(k)
	add_child(last)


func _key(c: String) -> Button:
	var b := Button.new()
	b.text = c
	b.set_meta("key", c)
	b.custom_minimum_size = Vector2(52, 50)
	b.add_theme_font_size_override("font_size", Ui.HEAD + 2)
	b.add_theme_stylebox_override("normal", Ui.box(Color(Ui.SOOT, 0.85), Color(Ui.COPPER, 0.5), 1, 4))
	b.pressed.connect(func() -> void: type(b.text))
	_keys.append(b)
	return b


func start(p_text: String, p_limit: int) -> void:
	text = p_text
	limit = p_limit
	_case(text == "")
	_draw_text()


func first() -> Control:
	return _keys[10]


func hints() -> Array:
	return [["accept", "Type"], ["use", "Delete"], ["other", "Space"], ["section_next", "Capitals"], ["pause", "Done"], ["back", "Delete" if text else "Back"]]


func on_menu(a: String) -> bool:
	match a:
		"use", "back": take()
		"other": type(" ")
		"section_next", "section_previous": _capitals()
		"pause": finish()
		_: return false
	return true


func type(c: String) -> void:
	if text.length() >= limit or (c == " " and (text == "" or text.ends_with(" "))):
		return
	text += c
	# a name begins with a capital, and so does each word in it
	_case(c == " ")
	_draw_text()


func take() -> void:
	text = text.left(-1)
	_case(text == "" or text.ends_with(" "))
	_draw_text()


func finish() -> void:
	done.emit(text.strip_edges())


func _capitals() -> void:
	_case(not _upper)


func _case(up: bool) -> void:
	_upper = up
	for b in _keys:
		b.text = str(b.get_meta("key")) if up else str(b.get_meta("key")).to_lower()


func _draw_text() -> void:
	_shown.text = text + "_" if text.length() < limit else text


## Letters from a real keyboard, before they are taken for menu buttons.
func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or not e is InputEventKey or not e.pressed:
		return
	if e.keycode in [KEY_ENTER, KEY_KP_ENTER]:
		finish()
	elif e.keycode == KEY_BACKSPACE:
		take()
	elif e.unicode >= 32:
		var c := char(e.unicode)
		if c.to_upper() in "".join(LINES) or c == " ":
			type(c)
	else:
		return
	get_viewport().set_input_as_handled()
