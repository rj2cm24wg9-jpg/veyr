class_name MenuPage
extends VBoxContainer
## A screen with rows and buttons of its own, shown in the HUD's panel.

## Another view, with another title or other buttons.
signal turned
## It is being drawn anew (true), and stands again with a row lit (false).
signal drawn(anew: bool)


func title() -> String:
	return ""


## The buttons at the foot of the panel: [joypad button, key, word].
func hints() -> Array:
	return [[0, "Enter", "Choose"], [1, "Escape", "Back"]]


## True if the button meant something in here.
func takes(_a: String) -> bool:
	return false


## A row with words on the left and a smaller answer on the right.
static func row(words: String, answer: String, color: Color, act: Callable) -> Button:
	var b := Button.new()
	b.text = words
	b.custom_minimum_size.y = 46
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.clip_text = true
	b.pressed.connect(act)
	if answer:
		var l := Label.new()
		l.text = answer
		l.add_theme_color_override("font_color", color)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		l.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		l.offset_right = -14
		b.add_child(l)
	return b
