class_name ChatLog
extends VBoxContainer
## What friends wrote, on the left of the screen while playing. A line stays long enough to be read from a sofa.

const STAY := 14.0
const FADE := 1.0
const GOLD := Color("c79a45")
const PALE := Color("a79fae")

const MOST := 6

## How high it may grow before it meets what stands above it. The newest line is always shown.
var room := 400.0


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	alignment = BoxContainer.ALIGNMENT_END
	add_theme_constant_override("separation", 4)


func add(who: String, text: String) -> void:
	var plate := PanelContainer.new()
	plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var ink := StyleBoxFlat.new()
	ink.bg_color = Color("1c1720", 0.72)
	ink.set_corner_radius_all(4)
	ink.set_content_margin_all(6)
	plate.add_theme_stylebox_override("panel", Plate.of(ink))
	# colours are pushed, never written into the text: what a friend writes is only ever letters
	var l := RichTextLabel.new()
	l.bbcode_enabled = false
	l.fit_content = true
	l.scroll_active = false
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.push_color(GOLD if who else PALE)
	l.add_text(who + ": " if who else text)
	l.pop()
	if who:
		l.push_color(Color("e8e0d0"))
		l.add_text(text)
		l.pop()
	plate.add_child(l)
	plate.set_meta("left", STAY)
	plate.set_meta("words", (who + ": " if who else "") + text)
	add_child(plate)
	while get_child_count() > MOST:
		var old := get_child(0)
		remove_child(old)
		old.queue_free()


## The clock stands still while a screen covers it, so nothing is missed.
func _process(dt: float) -> void:
	if not is_visible_in_tree():
		return
	for c: Control in get_children():
		var left: float = c.get_meta("left") - dt
		c.set_meta("left", left)
		c.modulate.a = clampf(left / FADE, 0.0, 1.0)
		if left <= 0.0:
			c.queue_free()
	var high := 0.0
	for i in range(get_child_count() - 1, -1, -1):
		var c := get_child(i) as Control
		high += c.get_combined_minimum_size().y + get_theme_constant("separation")
		c.visible = high <= room or i == get_child_count() - 1


## Where the highest line to be seen begins, on the canvas; far below everything when there is none.
func top() -> float:
	for c: Control in get_children():
		if c.visible and not c.is_queued_for_deletion():
			return c.global_position.y
	return INF
