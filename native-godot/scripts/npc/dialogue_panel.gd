class_name DialoguePanel
extends CanvasLayer
## What is said, at the bottom of the screen: the speaker, a line at a time, and up to four answers. The stick or D-pad
## moves, A goes on or chooses, B leaves. The camera turns gently to whoever is speaking.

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
var _who := Ui.words("", Ui.HEAD, Ui.GOLD, Ui.SERIF)
var _text := Ui.para("", Ui.HEAD, Ui.BONE)
var _rows: Array[Label] = []
var _keys := Ui.row(8)
var _words: Array[Label] = []
var _page := Control.new()
var _plate := PanelContainer.new()


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	# inside the safe area, at the player's size, like the rest of the television's words
	_page.theme = Ui.theme()
	_page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_page)
	_plate.add_theme_stylebox_override("panel", Ui.plate(0.94, 18))
	_plate.custom_minimum_size = Vector2(900, 0)
	_plate.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_plate.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_plate.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_page.add_child(_plate)
	var box := Ui.column(6)
	_plate.add_child(box)
	box.add_child(_who)
	box.add_child(_text)
	_text.custom_minimum_size.x = 860
	for i in ROWS:
		var l := Ui.words("", 21)
		box.add_child(l)
		_rows.append(l)
	_keys.alignment = BoxContainer.ALIGNMENT_END
	box.add_child(_keys)
	for a: String in ["accept", "back"]:
		_keys.add_child(Glyph.make(a))
		var l := Ui.words("", Ui.BODY, Ui.DUST)
		_keys.add_child(l)
		_words.append(l)
	_words[1].text = "Leave"
	_fit()
	Settings.changed.connect(func(_key: String) -> void: _fit())
	get_viewport().size_changed.connect(_fit)
	Pad.menu.connect(_on_menu)
	Events.hero_struck.connect(func(_n: int, _how: String, _from: Vector3) -> void: close())


func _fit() -> void:
	var r := Ui.safe_rect(get_viewport().get_visible_rect().size)
	var k := clampf(Settings.num("hud_scale") / 100.0, 0.8, minf(1.3, r.size.x / 920.0))
	_page.scale = Vector2(k, k)
	_page.position = r.position
	_page.size = r.size / k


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
			_rows[i].add_theme_color_override("font_color", Ui.GOLD if i == at else Ui.BONE)
	var more := not _lines.is_empty()
	_words[0].text = ("Choose" if ask else ("Continue" if more else "Done")) + "     "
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
	if not open or face == null or not is_instance_valid(face) or Play.hero == null:
		return
	turn_to(face.global_position, dt)


## Turns the camera gently so that whoever is at `at` stands beside the hero, not hidden behind them.
static func turn_to(at: Vector3, dt: float) -> void:
	var to := at - Play.hero.global_position
	var turn := wrapf(atan2(to.x, to.z) + 0.3 - Play.hero.heading, -PI, PI)
	Play.hero.look(turn * (1.0 - exp(-3.0 * dt)), 0.0)
