extends MenuScreen
## A question before something that cannot be taken back. The safe answer is the one already chosen.
## args: title, text, yes (the words on the button), act (what it does)

var _text := Ui.para("", Ui.HEAD, Ui.BONE)
var _yes := Ui.button("", func() -> void: _act.call())
var _no := Ui.button("No, go back", func() -> void: menus.back())
var _act: Callable


func _init() -> void:
	var col := Ui.column(14)
	col.custom_minimum_size.x = 560
	var mid := CenterContainer.new()
	add_child(mid)
	Ui.fill(mid)
	mid.add_child(col)
	_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_text)
	for b: Button in [_no, _yes]:
		b.custom_minimum_size.y = 50
		b.alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.add_theme_font_size_override("font_size", Ui.HEAD)
		col.add_child(b)


func open(args: Dictionary) -> void:
	title = str(args.get("title", ""))
	_text.text = str(args.get("text", ""))
	_yes.text = str(args.get("yes", "Yes"))
	_act = args.get("act", Callable())


func first() -> Control:
	return _no
