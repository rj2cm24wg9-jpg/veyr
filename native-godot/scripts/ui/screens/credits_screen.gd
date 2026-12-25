extends MenuScreen
## Who made what: this build's own, then the shipping game's CREDITS.md. Up and down turn the page.

const HERE := [
	["head", "Veyrmarch"],
	["line", "A game by Charlie."],
	["head", "Engine and letters"],
	["line", "Made with Godot Engine (godotengine.org), MIT licence, by Juan Linietsky, Ariel Manzur and contributors."],
	["line", "Cinzel, by the Cinzel Project Authors, SIL Open Font License 1.1."],
	["line", "Alegreya Sans, by the Alegreya Sans Project Authors, SIL Open Font License 1.1."],
]

var _scroll: ScrollContainer
var _text := RichTextLabel.new()
var _hold: Button


func _init() -> void:
	title = "Credits"
	var col := Ui.column(6)
	add_child(col)
	Ui.fill(col)
	_text.fit_content = true
	_text.scroll_active = false
	_text.mouse_filter = MOUSE_FILTER_IGNORE
	_text.add_theme_font_size_override("normal_font_size", Ui.BODY)
	_text.add_theme_color_override("default_color", Ui.BONE)
	_scroll = Ui.scroll(_text)
	col.add_child(_scroll)
	_hold = Ui.button("Done", func() -> void: menus.back())
	_hold.alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_hold)


func open(_args: Dictionary) -> void:
	_scroll.scroll_vertical = 0
	if _text.get_parsed_text():
		return
	for l: Array in HERE + GameData.table("console").credits:
		if l[0] == "head":
			_text.push_font(Ui.SERIF, Ui.HEAD)
			_text.push_color(Ui.GOLD)
			_text.add_text("\n" + l[1] + "\n")
			_text.pop()
			_text.pop()
		else:
			_text.add_text(l[1] + "\n")


func hints() -> Array:
	return [["up", ""], ["down", "Turn the page"]].filter(func(h: Array) -> bool: return h[1] != "")


func on_menu(a: String) -> bool:
	if a in ["up", "down", "page_next", "page_previous"]:
		_scroll.scroll_vertical += int((1 if a in ["down", "page_next"] else -1) * _scroll.size.y * (0.3 if a in ["up", "down"] else 0.9))
		return true
	return false
