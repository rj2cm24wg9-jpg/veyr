class_name FirstHints
extends PanelContainer
## How to play, once, over a journey that has just begun: the live game's first card (web/src/App.tsx, vm-hint-pad), with the
## buttons as they look and as the player has laid them out. Any button closes it and does what it does; so do twelve seconds.
## The world goes on behind it, because a friend's may. The heavy blow and the steed are named there and not here: they are not in
## this game yet.

signal closed

const STAYS := 12.0

var room := 640.0 ## how wide a line may be

var _left := STAYS
var _rows := VBoxContainer.new()


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_rows.add_theme_constant_override("separation", 6)
	add_child(_rows)
	Pad.device_changed.connect(_write)
	_write()


func _process(dt: float) -> void:
	_left -= dt
	if _left <= 0.0:
		close()


func _input(e: InputEvent) -> void:
	if (e is InputEventJoypadButton or e is InputEventKey or e is InputEventMouseButton) and e.is_pressed() and not e.is_echo():
		close()


## Triggers are no buttons to the engine: the game's own reader knows when one is pulled.
func _on_action(_name: String, down: bool) -> void:
	if down:
		close()


func _enter_tree() -> void:
	Pad.action.connect(_on_action)


func close() -> void:
	if is_queued_for_deletion():
		return
	queue_free()
	closed.emit()


func _write() -> void:
	for c in _rows.get_children():
		_rows.remove_child(c)
		c.queue_free()
	_rows.add_child(_words("How to play", Ui.HEAD, Ui.GOLD, Ui.SERIF))
	var pad := Pad.using_pad
	_row(PadGlyph.fixed(10, "Shift"), "Left stick: move. Press it to run" if pad else "W A S D: move. This to run")
	_row(PadGlyph.of("perspective"), "Right stick: look. Press it to change view" if pad else "Mouse: look. This to change view")
	_row(PadGlyph.of("attack"), "Strike, or mine with the pick")
	_row(PadGlyph.of("block"), "Hold to block; time it to parry")
	_row(PadGlyph.of("dodge"), "Roll through attacks")
	_row(PadGlyph.of("interact"), "Talk, gather, enter")
	if pad:
		_row(PadGlyph.fixed(Pad.LB, ""), "Hold for heal, Ember and building")
	var foot := _words("Press any button to begin", Ui.SMALL, Ui.DUST, Ui.SANS)
	foot.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_rows.add_child(foot)


func _row(button: PadGlyph, says: String) -> void:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	var place := HBoxContainer.new() # the words stand under each other, whatever the button's width
	place.custom_minimum_size.x = 84.0
	place.alignment = BoxContainer.ALIGNMENT_END
	place.add_child(button)
	row.add_child(place)
	var l := _words(says, HudLayout.TEXT, Ui.BONE, Ui.SANS)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = minf(420.0, room - 84.0 - 12.0 - 40.0)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(l)
	_rows.add_child(row)


func _words(text: String, letters: int, color: Color, font: Font) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", letters)
	l.add_theme_color_override("font_color", color)
	l.add_theme_font_override("font", font)
	return l
