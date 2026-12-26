class_name PlacePlate
extends PanelContainer
## The small plate at the top that names the land we come into (web: .vm-place): the name, and its words beside it.

const LONG := 4.2
const SIDE := 12
const GAP := 10
const FULL := 0.92

## How wide it may be here.
var room := 440.0

var _left := 0.0
var _row := BoxContainer.new()
var _name := Label.new()
var _words := Label.new()


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	visible = false
	_row.alignment = BoxContainer.ALIGNMENT_CENTER
	add_child(_row)
	var wide := FontVariation.new()
	wide.base_font = Ui.SERIF
	wide.spacing_glyph = 2
	var leaning := FontVariation.new()
	leaning.base_font = Ui.SANS
	leaning.variation_transform = Transform2D(Vector2(1, 0.2), Vector2(0, 1), Vector2.ZERO)
	_name.uppercase = true
	for l: Array in [[_name, wide, Ui.BONE], [_words, leaning, Ui.GOLD]]:
		l[0].horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l[0].add_theme_font_override("font", l[1])
		l[0].add_theme_font_size_override("font_size", HudLayout.TEXT)
		l[0].add_theme_color_override("font_color", l[2])
		_row.add_child(l[0])


func tell(place: String, words: String) -> void:
	_name.text = place
	_words.text = words
	_left = LONG
	fit(room)


## Beside each other where there is room, else the words go under the name, and what is longer still takes a second line.
func fit(wide: float) -> void:
	room = wide
	for l: Label in [_name, _words]:
		l.autowrap_mode = TextServer.AUTOWRAP_OFF
		l.custom_minimum_size.x = 0.0
	_row.vertical = _name.get_minimum_size().x + GAP + _words.get_minimum_size().x + SIDE * 2.0 > room
	_row.add_theme_constant_override("separation", 0 if _row.vertical else GAP)
	for l: Label in [_name, _words]:
		if l.get_minimum_size().x > room - SIDE * 2.0:
			l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			l.custom_minimum_size.x = room - SIDE * 2.0


func hush() -> void:
	_left = 0.0


## `open`: whether nothing else is being read there. It comes and goes softly.
func follow(open: bool, dt: float) -> void:
	_left = maxf(0.0, _left - dt)
	visible = open and _left > 0.0
	var gone := 1.0 - _left / LONG
	modulate.a = FULL * clampf(minf(gone / 0.18, (1.0 - gone) / 0.22), 0.0, 1.0)
