class_name BuildPanel
extends PanelContainer
## Beside the picture while building: which piece, what it costs, why it may not go there, and the buttons.

const GOOD := Color("9fc27e")
const BAD := Color("e08a6a")
const WIDE := 300.0
## With larger text than this there is only room for what one builds with (Homestead.tsx TV_LEDGER).
const LEDGER_UNTIL := 1.15

var _rows := VBoxContainer.new()
var _keys := VBoxContainer.new()
var _was: Array = []
var _was_keys: Array = []


func _init() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	custom_minimum_size.x = WIDE
	add_theme_stylebox_override("panel", Plate.of(Hud._box(0.82, 0.35, 1, 12, 8)))
	z_index = 1 # over the marks of the quest
	var all := VBoxContainer.new()
	all.add_theme_constant_override("separation", 6)
	_rows.add_theme_constant_override("separation", -2)
	_keys.add_theme_constant_override("separation", 2)
	all.add_child(_rows)
	all.add_child(_keys)
	add_child(all)


func tell(b: Builder) -> void:
	var bag: Inventory = b.main.player.bag
	var lines: Array = [["Homestead   %d / %d" % [b.main.home.plot.pieces.size(), int(HomeView.numbers().BUILD_LIMIT)], StepCard.DIM, HudLayout.TEXT]]
	var stands := b.stands
	var roomy: bool = Settings.part("hud_scale") <= LEDGER_UNTIL
	if roomy:
		lines.append([stands.name + ("   Next: " + stands.next if stands.next else ""), Hud.BRIGHT, HudLayout.TEXT])
		if stands.next:
			var wants: Array = stands.needs.filter(func(n: Dictionary) -> bool: return n.have < n.need)
			lines.append([", ".join(wants.map(func(n: Dictionary) -> String: return "%s %d/%d" % [n.label, n.have, n.need])), StepCard.DIM, HudLayout.TEXT])
	var kind: String = b._piece.get("kind", b.kind) if b.removing else b.kind
	var name_: String = Home.pieces()[kind].name
	var ready_ := b.status == ""
	if b.removing:
		lines.append(["Salvage" + (": " + name_ if not b._piece.is_empty() else ""), Hud.BRIGHT, 24])
		if not b._piece.is_empty():
			var back := Home.price(kind, true)
			for c: Array in back:
				lines.append(["%s +%d" % [GameData.item(c[0]).name, c[1]], GOOD, HudLayout.TEXT])
			if back.is_empty():
				lines.append(["Nothing comes back", StepCard.DIM, HudLayout.TEXT])
	else:
		lines.append([name_, Hud.BONE, 24])
		var fetch := ""
		for c: Array in Home.price(kind):
			var have := bag.count_of(c[0])
			lines.append(["%s %d / %d" % [GameData.item(c[0]).name, have, c[1]], GOOD if have >= c[1] else BAD, HudLayout.TEXT])
			if have < c[1] and fetch == "":
				var from := CraftPage.grows(c[0])
				fetch = "%d more %s%s" % [c[1] - have, GameData.item(c[0]).name, ": " + from if from else ""]
		if fetch:
			lines.append([fetch, StepCard.DIM, HudLayout.TEXT])
		elif roomy and b.unknown > 0 and ready_:
			lines.append(["%d more piece%s to discover: carry new materials to see them." % [b.unknown, "" if b.unknown == 1 else "s"], StepCard.DIM, HudLayout.TEXT])
	lines.append([b.status if not ready_ else ("Ready to salvage" if b.removing else "Ready to place"), GOOD if ready_ else BAD, HudLayout.TEXT])
	if lines != _was:
		_was = lines
		_clear(_rows)
		for l: Array in lines:
			_rows.add_child(_label(l[0], l[1], l[2]))
	var keys: Array = [[[0], "Salvage" if b.removing else "Place"], [[2], "Back to building" if b.removing else "Salvage"], [[3], "Turn"], [[4, 5], "Piece"], [[12, 13], "Further, nearer"], [[1], "Leave"]]
	if keys != _was_keys:
		_was_keys = keys
		_clear(_keys)
		for k: Array in keys:
			var row := HBoxContainer.new()
			row.add_theme_constant_override("separation", 8)
			for code: int in k[0]:
				row.add_child(PadGlyph.fixed(code, {0: "T", 1: "Space", 2: "E", 3: "R", 4: "[", 5: "]", 12: "I", 13: "O"}[code]))
			row.add_child(_label(k[1], Hud.BONE, HudLayout.TEXT))
			_keys.add_child(row)
	reset_size()


static func _clear(box: Control) -> void:
	for c in box.get_children():
		box.remove_child(c)
		c.queue_free()


static func _label(text: String, color: Color, size_: int) -> Label:
	var l := Label.new()
	l.text = text
	l.size.x = WIDE # or its height is first reckoned for a line one letter wide
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.add_theme_color_override("font_color", color)
	l.add_theme_font_size_override("font_size", size_)
	return l
