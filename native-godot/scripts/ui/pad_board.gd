class_name PadBoard
extends VBoxContainer
## A letter board for a controller: A types, X takes the last letter away, Y is a space, RB changes capitals, LB the signs,
## Menu finishes and B goes back. A real keyboard types into it as well.

signal done(text: String)

const LETTERS := ["1234567890", "qwertyuiop", "asdfghjkl'", "zxcvbnm,.?"]
const SIGNS := "!-:;()&/+\""
const NUMBERS := ["12345", "67890", ".:"]
const GAP := 6
const PLATE := 66.0 ## two lines of what was written
const PLATE_EDGE := 24.0

var text := ""
var most := 120
var finish_word := "Send"

var _lines: Array = LETTERS
var _keys: Array[Button] = []
var _rows: Array = [] ## of Array[Button], for moving about
var _last: Array[Button] = []
var _shown := Label.new()
var _upper := false
var _signs := false
var _wide := 52.0
var _tall := 46.0
var _plate := PLATE
var _enter := false


## All of it is in sight at once, however large the text is: a player who writes must not have to scroll.
static func make(start: String, most_: int, finish: String, room: Vector2, lines: Array = LETTERS) -> PadBoard:
	var b := PadBoard.new()
	b.text = start
	b.most = most_
	b.finish_word = finish
	b._lines = lines
	var across: int = lines[0].length()
	b._wide = minf(64.0 if across < 10 else 54.0, floorf((room.x - 24.0 - GAP * (across - 1)) / across))
	var rows := lines.size() + 1
	var left := room.y - PLATE_EDGE - GAP * rows
	b._plate = PLATE if left - PLATE >= 40.0 * rows else PLATE / 2.0
	b._tall = clampf(floorf((left - b._plate) / rows), 30.0, 46.0)
	return b


func _ready() -> void:
	add_theme_constant_override("separation", GAP)
	var plate := PanelContainer.new()
	_shown.custom_minimum_size.y = _plate
	_shown.autowrap_mode = TextServer.AUTOWRAP_ARBITRARY
	_shown.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_shown.add_theme_font_size_override("font_size", 22)
	plate.add_child(_shown)
	add_child(plate)
	for l: String in _lines:
		var keys: Array[Button] = []
		for c in l:
			var b := _key(c, _wide)
			b.set_meta("key", c)
			b.pressed.connect(func() -> void: type(b.text))
			keys.append(b)
			_keys.append(b)
		_row(keys)
	var low: Array = [["Space", type.bind(" ")]] if _lines == LETTERS else []
	low.append_array([["Delete", take], [finish_word, finish]])
	for l: Array in low:
		var b := _key(l[0], _wide * 2.4)
		b.pressed.connect(l[1])
		_last.append(b)
	_row(_last)
	_join()
	_case(text == "" and _lines == LETTERS)
	_draw_text()
	Pad.also = {2: "erase", 3: "space"}
	(_rows[mini(1, _rows.size() - 1)][0] as Button).grab_focus()


func _exit_tree() -> void:
	Pad.also = {}


func hints() -> Array:
	var out := [[0, "Letters", "Type"], [2, "Backspace", "Delete"]]
	if _lines == LETTERS:
		out.append_array([[3, "Space", "Space"], [5, "Shift", "Capitals"], [Pad.LB, "", "Signs"]])
	out.append_array([[Pad.NAMES.find("Menu"), "Enter", finish_word], [1, "Escape", "Back"]])
	return out


## True if the button meant something here.
func takes(a: String) -> bool:
	match a:
		"erase": take()
		"space": type(" ")
		"hotNext": _case(not _upper)
		"hotPrevious": _sign(not _signs)
		"pause":
			if not Pad.using_pad: # Esc on a keyboard is the way back
				return false
			finish()
		_: return false
	return true


func type(c: String) -> void:
	if text.length() >= most or c == " " and (text == "" or text.ends_with(" ")):
		return
	text += c
	if _upper:
		_case(false)
	_draw_text()


func take() -> void:
	text = text.left(-1)
	if text == "" and _lines == LETTERS:
		_case(true)
	_draw_text()


func finish() -> void:
	done.emit(text.strip_edges())


func _case(up: bool) -> void:
	if _lines != LETTERS:
		return
	_upper = up
	for b in _keys:
		var c: String = b.get_meta("key")
		if c.to_lower() != c.to_upper():
			b.text = c.to_upper() if up else c


func _sign(on: bool) -> void:
	if _lines != LETTERS:
		return
	_signs = on
	for i in SIGNS.length():
		_keys[i].text = SIGNS[i] if on else str(_keys[i].get_meta("key"))


func _draw_text() -> void:
	_shown.text = text + ("_" if text.length() < most else "")
	# the end is what is being written; the board stays where it is under the thumb
	_shown.max_lines_visible = 2 if _plate == PLATE else 1
	_shown.lines_skipped = maxi(0, _shown.get_line_count() - _shown.max_lines_visible)


func _key(words: String, wide: float) -> Button:
	var b := Button.new()
	MenuFocus.at_once(b)
	b.text = words
	b.custom_minimum_size = Vector2(wide, _tall)
	b.add_theme_font_size_override("font_size", 22 if _tall > 40.0 else 20)
	if _tall < 46.0:
		for kind: String in ["normal", "hover", "pressed", "focus"]:
			var box := get_theme_stylebox(kind, "Button").duplicate() as StyleBox
			box.content_margin_top = 0.0
			box.content_margin_bottom = 0.0
			b.add_theme_stylebox_override(kind, box)
	return b


func _row(keys: Array[Button]) -> void:
	var h := HBoxContainer.new()
	h.alignment = BoxContainer.ALIGNMENT_CENTER
	h.add_theme_constant_override("separation", GAP)
	for b in keys:
		h.add_child(b)
	add_child(h)
	_rows.append(keys)


## Every edge leads round to the other side, and up or down to the key nearest above or below.
func _join() -> void:
	for r in _rows.size():
		var row: Array[Button] = _rows[r]
		for i in row.size():
			var b := row[i]
			b.focus_neighbor_left = row[posmod(i - 1, row.size())].get_path()
			b.focus_neighbor_right = row[(i + 1) % row.size()].get_path()
			for way: int in [-1, 1]:
				var next: Array[Button] = _rows[posmod(r + way, _rows.size())]
				var to := next[clampi(roundi((i + 0.5) / row.size() * next.size() - 0.5), 0, next.size() - 1)].get_path()
				if way < 0:
					b.focus_neighbor_top = to
				else:
					b.focus_neighbor_bottom = to


## Letters from a real keyboard, before the menu takes Space and Enter for "choose". Enter finishes when it is let go:
## going down it is also the key that opens the page, and would open it again at once.
func _input(e: InputEvent) -> void:
	if not e is InputEventKey or not is_visible_in_tree():
		return
	var view := get_viewport()
	if e.keycode in [KEY_ENTER, KEY_KP_ENTER]:
		if e.pressed:
			_enter = true
		elif _enter:
			_enter = false
			finish()
	elif not e.pressed:
		return
	elif e.keycode == KEY_BACKSPACE:
		take()
	elif e.unicode >= 32 and (_lines == LETTERS or char(e.unicode) in "".join(_lines)):
		type(char(e.unicode))
	else:
		return
	view.set_input_as_handled()
