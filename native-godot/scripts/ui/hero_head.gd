class_name HeroHead
extends HBoxContainer
## Who we are, over the bars: the web game's emblem, the same for every hero, the name friends read, and the level
## (web: App.tsx .vm-id, ui/HudParts.tsx Portrait).

const ACROSS := 36.0
const SIGN := 18.0
const BESIDE := 23.0 ## how far a bar stands in, for its sign
const PICTURE: Texture2D = preload("res://art/ui/vitals.svg")
## Where in the picture each sign is, and its colour (web: styles.css --sign-c).
const SIGNS := {"hp": [0, Color("e0604e")], "stam": [1, Color("e8c060")], "mana": [2, Color("ff9a50")], "food": [3, Color("9cbf55")]}

var _name := Label.new()


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	add_theme_constant_override("separation", 8)
	add_child(_part(Rect2(0, 0, 48, 48), ACROSS))
	_name.add_theme_font_override("font", Ui.SERIF)
	_name.add_theme_font_size_override("font_size", HudLayout.TEXT)
	_name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_name.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	add_child(_name)


## The level has its place here, and still turns gold with its bar.
func take(level: Label) -> void:
	level.reparent(self, false)
	level.size_flags_horizontal = Control.SIZE_SHRINK_END


func _process(_dt: float) -> void:
	_name.text = Net.my_name


## A bar with its sign to the left. It is one thing: hide what this gives back, not the bar.
static func beside(bar: ProgressBar, what: String) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_theme_constant_override("separation", int(BESIDE - SIGN))
	var sign_ := _part(Rect2(48, int(SIGNS[what][0]) * 16, 16, 16), SIGN)
	sign_.name = "Sign"
	sign_.modulate = SIGNS[what][1]
	row.add_child(sign_)
	bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(bar)
	return row


static func _part(of: Rect2, across: float) -> TextureRect:
	var at := AtlasTexture.new()
	# the picture is drawn finer than it is written, for a large screen
	var fine := PICTURE.get_width() / 64.0
	at.atlas = PICTURE
	at.region = Rect2(of.position * fine, of.size * fine)
	var t := TextureRect.new()
	t.texture = at
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	t.custom_minimum_size = Vector2(across, across)
	t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t
