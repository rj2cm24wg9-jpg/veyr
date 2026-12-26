class_name Ui
## The look of the interface in one place: soot panels, bone words, thin copper and old-gold lines. Sizes are in the
## game's own 1280x720 units, so 18 is 27 pixels on a 1080 television: nothing a player reads is smaller. Colours, letters and
## sizes are the Systems page's (Notion, section 4.1).

const SOOT := Color("17131b")
const SOOT_LIT := Color("35293a")
const BONE := Color("ece4d3")
const DUST := Color("b9ad9c")
const GOLD := Color("d9ac55")
const COPPER := Color("9a6440")
const BLOOD := Color("b5473d")
const MOSS := Color("93a557")
const AMBER := Color("d98b3f")
const VIOLET := Color("6b5a8c")
const BETTER := Color("a9c46c")
const WORSE := Color("e07b66")

const SMALL := HudLayout.TEXT
const BODY := 18
const HEAD := 22
const TITLE := 34
## the smallest word in play: still 24 pixels at 1080 when the player shrinks the HUD to 80%
const HUD := 20

const SERIF: FontFile = preload("res://scripts/ui/fonts/cinzel-600.woff2")
const SANS: FontFile = preload("res://scripts/ui/fonts/alegreya-sans-500.woff2")
const BOLD: FontFile = preload("res://scripts/ui/fonts/alegreya-sans-700.woff2")

static var _theme: Theme


static func theme() -> Theme:
	if _theme:
		return _theme
	var t := Theme.new()
	# a friend may be called something these have no letters for
	for f: FontFile in [SERIF, SANS, BOLD]:
		f.fallbacks = [ThemeDB.fallback_font]
	t.default_font = SANS
	t.default_font_size = BODY
	t.set_stylebox("panel", "PanelContainer", plate())
	t.set_stylebox("normal", "Button", box(Color(SOOT, 0.55), Color(COPPER, 0.35), 1, 10))
	for state: String in ["hover", "pressed", "hover_pressed"]:
		t.set_stylebox(state, "Button", box(Color(SOOT_LIT, 0.9), Color(GOLD, 0.6), 1, 10))
	t.set_stylebox("disabled", "Button", box(Color(SOOT, 0.35), Color(COPPER, 0.18), 1, 10))
	var ring := box(Color(GOLD, 0.16), GOLD, 3, 10)
	ring.set_expand_margin_all(2)
	t.set_stylebox("focus", "Button", ring)
	for state: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		t.set_color(state, "Button", BONE)
	t.set_color("font_disabled_color", "Button", Color(DUST, 0.7))
	t.set_color("font_color", "Label", BONE)
	t.set_constant("separation", "VBoxContainer", 6)
	t.set_constant("separation", "HBoxContainer", 8)
	var rail := box(Color(BONE, 0.08), Color.TRANSPARENT, 0, 3)
	var grab := box(Color(GOLD, 0.55), Color.TRANSPARENT, 0, 3)
	t.set_stylebox("scroll", "VScrollBar", rail)
	for g: String in ["grabber", "grabber_highlight", "grabber_pressed"]:
		t.set_stylebox(g, "VScrollBar", grab)
	_theme = t
	return t


static func box(fill: Color, line: Color, width: int, pad: int) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = fill
	b.border_color = line
	b.set_border_width_all(width)
	b.set_corner_radius_all(3)
	b.set_content_margin_all(pad)
	b.content_margin_top = pad * 0.6
	b.content_margin_bottom = pad * 0.6
	return b


## A soot panel with a copper line round it.
static func plate(alpha := 0.9, pad := 14) -> StyleBoxFlat:
	var b := box(Color(SOOT, alpha), Color(COPPER, 0.8), 1, pad)
	b.shadow_color = Color(0, 0, 0, 0.35)
	b.shadow_size = 5
	return b


static func words(text := "", size := BODY, color := BONE, font: Font = null) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if font:
		l.add_theme_font_override("font", font)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


## Words that stand on the world itself, so they carry a dark edge.
static func bare(text := "", size := HUD, color := BONE, font: Font = null) -> Label:
	var l := words(text, size, color, font)
	l.add_theme_color_override("font_outline_color", Color(SOOT, 0.92))
	l.add_theme_constant_override("outline_size", 7)
	return l


## A paragraph: it wraps, and takes the width it is given.
static func para(text := "", size := BODY, color := DUST) -> Label:
	var l := words(text, size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


## A thin copper line with a small gold diamond in the middle.
static func rule() -> Control:
	var c := Control.new()
	c.custom_minimum_size.y = 12
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(func() -> void:
		var y := c.size.y * 0.5
		var x := c.size.x * 0.5
		c.draw_line(Vector2(0, y), Vector2(x - 10, y), Color(COPPER, 0.8), 1.0)
		c.draw_line(Vector2(x + 10, y), Vector2(c.size.x, y), Color(COPPER, 0.8), 1.0)
		c.draw_colored_polygon(PackedVector2Array([Vector2(x, y - 4), Vector2(x + 4, y), Vector2(x, y + 4), Vector2(x - 4, y)]), GOLD))
	return c


static func button(text: String, act: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = 42
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.pressed.connect(act)
	return b


static func column(gap := 6) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v


static func row(gap := 8) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", gap)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return h


static func scroll(inside: Control) -> ScrollContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.follow_focus = true
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inside.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	# room for the ring round what is chosen
	var room := MarginContainer.new()
	room.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for side: String in ["left", "top", "bottom"]:
		room.add_theme_constant_override("margin_" + side, 4)
	room.add_theme_constant_override("margin_right", 12)
	room.add_child(inside)
	s.add_child(room)
	return s


static func fill(c: Control) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return c


static func rarity(def: Dictionary) -> Color:
	var table: Dictionary = GameData.table("game_data").rarityColor
	return Color(str(table.get(def.get("rarity", "common"), "#e8e0d0")))


static func about(id: String) -> String:
	return str(GameData.table("game_data").descriptions.get(id, ""))


## The part of the screen that is the interface's own: inside the safe area.
static func safe_rect(view: Vector2) -> Rect2:
	var k := Settings.part("safe_area")
	return Rect2(view * k, view * (1.0 - 2.0 * k)).grow(-6.0)
