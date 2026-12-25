class_name DialoguePanel
extends CanvasLayer
## What is said, at the bottom of the screen: the speaker, a line at a time, and up to four answers. The stick or D-pad
## moves, A goes on or chooses, B leaves. The camera turns gently to whoever is speaking.

const INK := Color("1c1720")
const BONE := Color("e8e0d0")
const GOLD := Color("c79a45")
const ROWS := 4

var open := false
var speaker := ""
var line := ""
var choices: Array = []
var at := 0
var face: Node3D

var _lines: Array = []
var _end := Callable()
var _chosen := Callable()
var _who := Label.new()
var _text := Label.new()
var _rows: Array[Label] = []
var _hint := Label.new()
var _plate := PanelContainer.new()


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	_plate.add_theme_stylebox_override("panel", plate(Color(INK, 0.95), 18))
	_plate.custom_minimum_size = Vector2(900, 0)
	_plate.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_plate.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_plate.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_plate.offset_bottom = -36
	_plate.offset_top = -36
	add_child(_plate)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 6)
	_plate.add_child(box)
	words(_who, 22, GOLD, box)
	words(_text, 23, BONE, box)
	_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_text.custom_minimum_size.x = 860
	for i in ROWS:
		var l := Label.new()
		words(l, 21, BONE, box)
		_rows.append(l)
	words(_hint, 18, Color(BONE, 0.7), box)
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	Pad.menu.connect(_on_menu)
	Events.hero_struck.connect(func(_n: int, _how: String, _from: Vector3) -> void: close())


## Says some lines. After the last one come the answers, if any, else `end` is called as the talk closes.
## `chosen` gets the number of the answer taken.
func say(p_speaker: String, role: String, lines: Array, end := Callable(), p_choices: Array = [], chosen := Callable()) -> void:
	speaker = p_speaker
	_who.text = p_speaker if role == "" else "%s   ·   %s" % [p_speaker, role]
	_lines = lines.duplicate()
	_end = end
	_chosen = chosen
	choices = p_choices.slice(0, ROWS)
	at = 0
	if not open:
		open = true
		visible = true
		Pad.mode = "menu"
		Events.screen_opened.emit("talk")
	_next()


func close() -> void:
	if not open:
		return
	open = false
	visible = false
	face = null
	_lines.clear()
	_end = Callable()
	Pad.mode = "play"
	Events.screen_closed.emit("talk")


## Whether the answers are showing.
func asking() -> bool:
	return open and _lines.is_empty() and not choices.is_empty()


func _next() -> void:
	line = str(_lines.pop_front()) if not _lines.is_empty() else ""
	_text.text = line
	if line:
		Events.subtitle.emit(speaker, line, maxf(3.0, line.length() * 0.06))
	_draw()


func _draw() -> void:
	var ask := asking()
	for i in ROWS:
		_rows[i].visible = ask and i < choices.size()
		if _rows[i].visible:
			_rows[i].text = ("▶  " if i == at else "     ") + str(choices[i])
			_rows[i].add_theme_color_override("font_color", GOLD if i == at else BONE)
	var more := not _lines.is_empty()
	_hint.text = "%s  %s      %s  Leave" % [button("accept"), "Choose" if ask else ("Continue" if more else "Done"), button("back")]
	_plate.reset_size.call_deferred()


func _on_menu(a: String, down: bool) -> void:
	if not down or not open:
		return
	match a:
		"back", "pause": close()
		"up", "down":
			if asking():
				at = posmod(at + (1 if a == "down" else -1), choices.size())
				_draw()
		"accept":
			if asking():
				_chosen.call(at)
			elif not _lines.is_empty():
				_next()
			else:
				var end := _end
				close()
				if end.is_valid():
					end.call()


func _process(dt: float) -> void:
	if not open or face == null or not is_instance_valid(face) or Game.hero == null:
		return
	turn_to(face.global_position, dt)


## Turns the camera gently so that whoever is at `at` stands beside the hero, not hidden behind them.
static func turn_to(at: Vector3, dt: float) -> void:
	var to := at - Game.hero.global_position
	var turn := wrapf(atan2(to.x, to.z) + 0.3 - Game.hero.heading, -PI, PI)
	Game.hero.look(turn * (1.0 - exp(-3.0 * dt)), 0.0)


## A menu button's name, for the hint line.
static func button(word: String) -> String:
	if Pad.method == "keys":
		return OS.get_keycode_string(Pad.MENU_KEYS[word][0])
	return Pad.name_of(Pad.codes_for(word, "menu")[0])


static func plate(fill: Color, margin: int) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fill
	s.border_color = Color(GOLD, 0.7)
	s.set_border_width_all(2)
	s.set_corner_radius_all(5)
	s.set_content_margin_all(margin)
	return s


static func words(l: Label, size: int, color: Color, into: Node) -> void:
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	into.add_child(l)
