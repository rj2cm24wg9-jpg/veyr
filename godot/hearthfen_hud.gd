extends PanelContainer

# Draw at the canvas resolution even when Low downscales the quarry.
const GOLD := Color("efbd77")
const IVORY := Color("f7ead4")
const SOFT := Color("ccc3cf")
const ACTIVE := Color("99e2c3")

var body := Label.new()
var title := Label.new()
var status := Label.new()
var actions := Label.new()
var mic := Label.new()
var header := HBoxContainer.new()
var footer := HBoxContainer.new()
var keyboard := false
var xbox := false

func _ready():
	set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	offset_left = 64
	offset_right = -64
	offset_top = -36
	offset_bottom = -36
	grow_vertical = Control.GROW_DIRECTION_BEGIN
	var panel := StyleBoxFlat.new()
	panel.bg_color = Color("191724f2")
	panel.border_width_left = 4
	panel.border_color = GOLD
	panel.set_content_margin_all(16)
	panel.content_margin_left = 24
	panel.content_margin_right = 24
	add_theme_stylebox_override("panel",panel)
	var rows := VBoxContainer.new()
	rows.add_theme_constant_override("separation",7)
	add_child(rows)
	rows.add_child(header)
	header.add_child(title)
	header.add_child(status)
	rows.add_child(body)
	rows.add_child(footer)
	footer.add_child(actions)
	footer.add_child(mic)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	actions.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_color_override("font_color",GOLD)
	status.add_theme_color_override("font_color",SOFT)
	body.add_theme_color_override("font_color",IVORY)
	body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	actions.add_theme_color_override("font_color",SOFT)
	for caption in [title,status,actions,mic]:
		caption.add_theme_font_size_override("font_size",19)
	body.add_theme_font_size_override("font_size",19)
	header.hide()
	footer.hide()

func show_game(text: String):
	if header.visible:
		header.hide()
		footer.hide()
		body.add_theme_font_size_override("font_size",19)
	body.text = text

func show_turn(village, swapped: bool, online: bool):
	if not header.visible:
		header.show()
		footer.show()
		body.add_theme_font_size_override("font_size",27)
	var series: Array = village.lines[village.speaker]
	var entry: Dictionary = series[village.line]
	title.text = "%s    /    %s" % [entry.name,entry.role]
	status.text = "%s     %d / %d" % [village.clip_status,village.line + 1,series.size()]
	body.text = entry.subtitle
	var next := "E" if keyboard else ("A" if xbox or not swapped else "X")
	actions.text = "%s  Next      %s  Repeat      %s  Close" % [
		next, "Minus" if keyboard else "D-pad left", "Space" if keyboard else "B"]
	var button := "I" if keyboard else "Y"
	var hint: String = village.reply
	if village.controller_only:
		hint = "Controller only • Mic off"
	elif village.consent and not village.holding and hint.begins_with("Mic enabled"):
		hint = "Hold %s and say hello or repeat" % button
	elif hint.is_empty() and village.bridge and not online:
		hint = "%s  Enable local mic" % button
	mic.text = hint
	mic.modulate = ACTIVE if village.holding else GOLD
