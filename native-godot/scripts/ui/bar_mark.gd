class_name BarMark
extends Node
## Put under a bar, it marks it as the web game does (App.tsx Bar, .vm-vbar.low, .winded and .spent): health under three tenths
## turns a deep red, stamina or ember that has run out turns ashen, and the bar breathes until there is enough again.

const LOW := 0.3 ## of full health (web: ui/healthLow.ts)
const BEAT := 1.6
const FAINT := 0.45
const RED := Color("8e2f2f")
const ASH := Color("b3a894")
const MOSS := Color("5e6b45")

var on := false
var _health := false
var _bar: ProgressBar
var _clock := 0.0
var _colour := Color.WHITE ## of the sign, when all is well
var _plain := {}
var _marked := {}


static func under(bar: ProgressBar, health := false) -> void:
	var m := BarMark.new()
	m._health = health
	m._bar = bar
	bar.add_child(m)


## Somebody down has no health at all, which is not low; something nobody has any of cannot run out.
static func is_due(value: float, most: float, health: bool) -> bool:
	if most <= 0.0:
		return false
	return value > 0.0 and value / most < LOW if health else value <= 0.0


func _ready() -> void:
	var edge := RED if _health else ASH
	for part: String in ["fill", "background"]:
		var box := _bar.get_theme_stylebox(part) as StyleBoxFlat
		var new := box.duplicate() as StyleBoxFlat
		if part == "fill":
			new.bg_color = edge
		else:
			new.bg_color = (RED if _health else MOSS).lerp(Ui.SOOT, 0.6)
			new.border_color = edge
			new.set_border_width_all(1)
		_marked[part] = Plate.of(new)


func _sign() -> Control:
	return _bar.get_parent().get_node_or_null(^"Sign")


func _process(dt: float) -> void:
	var due := is_due(_bar.value, _bar.max_value, _health)
	if due != on:
		on = due
		_clock = 0.0
		for part: String in _marked:
			if on: # only now: the HUD has given the bar quicker boxes since
				_plain[part] = _bar.get_theme_stylebox(part)
			_bar.add_theme_stylebox_override(part, _marked[part] if on else _plain[part])
		_bar.modulate.a = 1.0
		var sign_ := _sign()
		if sign_:
			if on:
				_colour = sign_.modulate
			sign_.modulate = (RED if _health else ASH) if on else _colour
	if on:
		_clock = fmod(_clock + dt, BEAT)
		_bar.modulate.a = lerpf(FAINT, 1.0, 0.5 + 0.5 * cos(TAU * _clock / BEAT))
		if _sign():
			_sign().modulate.a = _bar.modulate.a
