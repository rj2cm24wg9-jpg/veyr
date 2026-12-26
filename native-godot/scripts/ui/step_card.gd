class_name StepCard
extends PanelContainer
## What to do now, and where: the step, how far along, what is still wanted, and the button when one press does it.
## Once it is read it steps back, so that the picture is the world's again. Anything new, or closing a screen, has it back.

const DONE := Color("a8c070")
const DIM := Color("b9b0a4")
const READ := 12.0 ## seconds in full
const RESTS := 0.55 ## and then this much of it

var _rows := VBoxContainer.new()
var _shown: Dictionary = {}
var _left := READ


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_rows.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_rows.add_theme_constant_override("separation", 0)
	add_child(_rows)
	visible = false
	visibility_changed.connect(func() -> void:
		if is_visible_in_tree():
			_wake())


func _wake() -> void:
	_left = READ
	set_process(true)


func _process(dt: float) -> void:
	# put away while somebody speaks, or behind the picture at the start, it cannot be read: its time waits
	var game := find_parent("Main*")
	if modulate.a < 1.0 or game and game.has_node(^"Curtain"):
		return
	_left -= dt
	_rows.modulate.a = move_toward(_rows.modulate.a, 1.0 if _left > 0.0 else RESTS, dt * 3.0)
	self_modulate.a = _rows.modulate.a
	set_process(_left > 0.0 or not is_equal_approx(_rows.modulate.a, RESTS))


## As FirstLoop.card gives it. Only `title` is needed; {} takes the card away.
func tell(card: Dictionary) -> void:
	if card == _shown:
		return
	_shown = card.duplicate(true)
	_wake()
	visible = not card.is_empty()
	for c in _rows.get_children():
		_rows.remove_child(c)
		c.queue_free()
	if card.is_empty():
		return
	if card.has("step"):
		var row := HBoxContainer.new()
		_rows.add_child(row)
		_say("Step %d of %d  " % [card.step, card.of], HudLayout.TEXT, Hud.BRIGHT, row)
		# drawn, not written: the engine's own font has no such marks, and a console need not lend one
		for i in int(card.of):
			var pip := ColorRect.new()
			pip.custom_minimum_size = Vector2(9, 9)
			pip.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			pip.color = Hud.GOLD if i < int(card.step) else Color(Hud.GOLD, 0.25)
			row.add_child(pip)
	_say(card.title, 22, Hud.BONE)
	if card.get("where", ""):
		_say(card.where, HudLayout.TEXT, DIM)
	for n: Dictionary in card.get("needs", []):
		var full: bool = n.have >= n.n
		_say("•  %s %d / %d%s" % [n.name, n.have, n.n, "   done" if full else ""], HudLayout.TEXT, DONE if full else Hud.BONE)
	if card.get("stage", "") == "make":
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		row.add_child(PadGlyph.of("craft"))
		_rows.add_child(row)
		_say("Crafting", HudLayout.TEXT, Hud.BRIGHT, row)


func _say(text: String, size_: int, color: Color, to: Container = _rows) -> void:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size_)
	l.add_theme_color_override("font_color", color)
	l.add_theme_constant_override("line_spacing", -2)
	if to == _rows:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	to.add_child(l)
