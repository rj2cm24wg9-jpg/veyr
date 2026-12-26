class_name BarFigures
extends Node
## What is left and how much there can be, written on the bars (web: App.tsx Bar, .vm-vbar-num). A full bar needs no telling: a
## little later its figures go and it is a shade calmer, unless there is a fight.

const LATER := 1.4
const GOING := 0.6
const COMING := 0.2
const CALM := 0.86
const AFTER := 3.0 ## seconds a fight goes on being one (Game.ts combatT)

## Whether something is after us now.
var fight: Callable
var _bars: Array[ProgressBar] = []
var _words: Array[Label] = []
var _full: Array[float] = [] ## seconds each has been full
var _fought := 0.0


static func on(bars: Array[ProgressBar], is_fight: Callable) -> BarFigures:
	var f := BarFigures.new()
	f.fight = is_fight
	# digits as tall as capitals and all of one width: the font's own go up and down, and a small 0 is not read from a sofa
	var digits := FontVariation.new()
	digits.base_font = Ui.SANS
	digits.opentype_features = {"lnum": 1, "tnum": 1}
	for b in bars:
		var l := Label.new()
		l.add_theme_font_override("font", digits)
		l.add_theme_font_size_override("font_size", HudLayout.TEXT)
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		# as if it took no room: a line of text is taller than the bar, its digits are not
		l.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
		l.offset_right = -6.0
		l.offset_left = -6.0
		l.grow_horizontal = Control.GROW_DIRECTION_BEGIN
		l.grow_vertical = Control.GROW_DIRECTION_BOTH
		l.modulate.a = 0.0
		b.add_child(l)
		f._bars.append(b)
		f._words.append(l)
		f._full.append(LATER + GOING)
	return f


static func told(value: float, most: float) -> String:
	return "%d/%d" % [ceili(value - 0.001), roundi(most)] # a bar keeps its value in steps, a hair over at times


func _process(dt: float) -> void:
	_fought = AFTER if fight.call() else maxf(0.0, _fought - dt)
	for i in _bars.size():
		var b := _bars[i]
		_words[i].text = told(b.value, b.max_value)
		_full[i] = _full[i] + dt if b.value >= b.max_value and _fought <= 0.0 else 0.0
		var rests := _full[i] > LATER
		_words[i].modulate.a = move_toward(_words[i].modulate.a, 0.0 if rests else 1.0, dt / (GOING if rests else COMING))
		b.self_modulate.a = lerpf(CALM, 1.0, _words[i].modulate.a)
