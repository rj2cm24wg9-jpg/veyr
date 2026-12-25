class_name SettingRow
extends Button
## One setting: its name, and its value between two arrows or on a track. Left and right change it, and so does A.

var key := ""
var _value := ""


static func make(p_key: String, name_: String) -> SettingRow:
	var r := SettingRow.new()
	r.key = p_key
	r.text = name_
	r.alignment = HORIZONTAL_ALIGNMENT_LEFT
	r.custom_minimum_size.y = 40
	r.add_theme_font_size_override("font_size", Ui.HEAD - 2)
	r.pressed.connect(func() -> void:
		if Settings.CHOICES.has(p_key):
			# past the last choice comes the first again
			var c: Array = Settings.CHOICES[p_key]
			Settings.put(p_key, c[(c.find(Settings._v[p_key]) + 1) % c.size()])
		elif not Settings.RANGES.has(p_key):
			Settings.step(p_key, 1))
	r.refresh()
	return r


func refresh() -> void:
	_value = SettingWords.value(key)
	queue_redraw()


func _draw() -> void:
	var size_ := Ui.HEAD - 2
	var right := size.x - 14.0
	var mid := size.y * 0.5
	var y := mid + 7.0
	if Settings.RANGES.has(key):
		var range_: Array = Settings.RANGES[key]
		var part: float = (Settings.num(key) - range_[0]) / float(range_[1] - range_[0])
		var track := Rect2(right - 290, mid - 3, 190, 6)
		draw_rect(track.grow(1), Color(Ui.COPPER, 0.8), false, 1.0)
		draw_rect(Rect2(track.position, Vector2(track.size.x * part, 6)), Ui.AMBER)
		draw_circle(Vector2(track.position.x + track.size.x * part, mid), 7.0, Ui.GOLD, true, -1.0, true)
		_word(_value, Vector2(right - 92, y), 92, size_)
		return
	_word(_value, Vector2(right - 176, y), 152, size_, HORIZONTAL_ALIGNMENT_CENTER)
	for x: float in [-1.0, 1.0]:
		var at := Vector2(right - 100 + x * 92, mid)
		draw_colored_polygon(PackedVector2Array([at + Vector2(x * 6, 0), at + Vector2(-x * 4, -7), at + Vector2(-x * 4, 7)]), Ui.GOLD)


func _word(text_: String, at: Vector2, wide: float, size_: int, how := HORIZONTAL_ALIGNMENT_RIGHT) -> void:
	draw_string(Ui.BOLD, at, text_, how, wide, size_, Ui.BONE)
