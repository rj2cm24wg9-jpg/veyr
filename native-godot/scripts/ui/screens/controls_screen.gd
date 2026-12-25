extends MenuScreen
## Puts actions on other buttons: choose one, then press the new button, alone or with LB held. Two actions never share a
## button; the one that was there takes the old place, and the page says so.

const WAIT := 6.0

var _rows: Dictionary = {}
var _glyphs: Dictionary = {}
var _say := Ui.para("", Ui.HEAD, Ui.BONE)
## the action waiting for its new button, or ""
var _asking := ""
var _left := 0.0
var _shift := false
var _back: Button


func _init() -> void:
	title = "Buttons"
	var col := Ui.column(8)
	add_child(col)
	Ui.fill(col)
	_say.custom_minimum_size.y = 58
	col.add_child(_say)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 5)
	for a: String in GameData.pad:
		var b := Ui.button(str(GameData.pad[a].label), _ask.bind(a))
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		b.custom_minimum_size.y = 44
		var g := Glyph.make(a, "play", 28)
		b.add_child(g)
		b.resized.connect(func() -> void: _place(b, g))
		g.minimum_size_changed.connect(func() -> void: _place(b, g))
		_rows[a] = b
		_glyphs[a] = g
		grid.add_child(b)
	_back = Ui.button("Put every button back", func() -> void:
		Settings.put("pad", {})
		_tell("Every button is back where it came."))
	grid.add_child(_back)
	col.add_child(Ui.scroll(grid))


func _place(b: Button, g: Glyph) -> void:
	g.size = g.custom_minimum_size
	g.position = Vector2(b.size.x - g.size.x - 12, (b.size.y - g.size.y) * 0.5)


func _ready() -> void:
	set_process(false)
	set_process_input(false)


func open(_args: Dictionary) -> void:
	_tell("Choose what to move, then press the button it should be on.")


func close() -> void:
	_stop()


func hints() -> Array:
	return [["back", ""]] if _asking else [["accept", "Change"]]


func _tell(words: String, color := Ui.BONE) -> void:
	_say.text = words
	_say.add_theme_color_override("font_color", color)


func _ask(a: String) -> void:
	_asking = a
	_left = WAIT
	_shift = false
	_tell("Press the new button for %s. Hold LB with it for a second set. Wait to leave it as it is." % GameData.pad[a].label, Ui.GOLD)
	_listen.call_deferred()
	menus.rehint()


func _listen() -> void:
	if _asking:
		set_process(true)
		set_process_input(true)


func _stop() -> void:
	_asking = ""
	set_process(false)
	set_process_input(false)


func _process(dt: float) -> void:
	_left -= dt
	if _left <= 0.0:
		_stop()
		_tell("Nothing was changed.")
		menus.rehint()


## While it is asking, buttons come here before anything else sees them.
func _input(e: InputEvent) -> void:
	var code := -1
	var down := false
	if e is InputEventJoypadButton:
		for c: int in Pad.BUTTONS:
			if Pad.BUTTONS[c] == e.button_index:
				code = c
		down = e.pressed
	elif e is InputEventJoypadMotion:
		for c: int in Pad.TRIGGERS:
			if Pad.TRIGGERS[c] == e.axis and e.axis_value > 0.6:
				code = c
				down = true
	if code < 0:
		return
	if down:
		get_viewport().set_input_as_handled()
		if code == Pad.LB:
			_shift = true
		else:
			_take(code + (Pad.SHIFT if _shift else 0))
	elif code == Pad.LB and _shift:
		# LB let go with nothing else: LB itself is the button
		_take(Pad.LB)


func _take(code: int) -> void:
	var a := _asking
	var other := ""
	for o: String in GameData.pad:
		if o != a and Pad.code_of(o) == code:
			other = o
	var old := Pad.code_of(a)
	_stop()
	var why := Pad.rebind(a, code)
	if why:
		_tell(why, Ui.WORSE)
	elif other:
		_tell("%s is on %s now. %s was there, so it moved to %s." % [GameData.pad[a].label, Pad.name_of(code), GameData.pad[other].label, Pad.name_of(old)], Ui.BETTER)
	else:
		_tell("%s is on %s now." % [GameData.pad[a].label, Pad.name_of(code)], Ui.BETTER)
	menus.rehint()
