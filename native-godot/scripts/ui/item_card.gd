class_name ItemCard
extends VBoxContainer
## Everything about one item: picture, name, rarity, numbers, better or worse than what is worn, and its line of story.

var _icon := ItemIcon.make(72)
var _name := Ui.para("", Ui.HEAD + 2, Ui.BONE)
var _kind := Ui.words("", Ui.SMALL, Ui.DUST)
var _facts := Ui.para("", Ui.BODY, Ui.BONE)
var _versus := Ui.para("", Ui.BODY, Ui.BETTER)
var _special := Ui.para("", Ui.BODY, Ui.GOLD)
var _about := Ui.para("", Ui.BODY, Ui.DUST)


func _init() -> void:
	size_flags_horizontal = SIZE_EXPAND_FILL
	add_theme_constant_override("separation", 8)
	var head := Ui.row(12)
	head.add_child(_icon)
	var names := Ui.column(0)
	names.size_flags_horizontal = SIZE_EXPAND_FILL
	_name.add_theme_font_override("font", Ui.BOLD)
	names.add_child(_name)
	names.add_child(_kind)
	head.add_child(names)
	add_child(head)
	for l: Label in [_facts, _versus, _special, _about]:
		add_child(l)


## `worn` says that this very piece is the one in use.
func show_item(id: String, worn := false, nothing := "") -> void:
	var d := GameData.item(id)
	_icon.show_item(id)
	_icon.visible = not d.is_empty()
	_name.text = str(d.get("name", nothing))
	_name.add_theme_color_override("font_color", Ui.rarity(d) if not d.is_empty() else Ui.DUST)
	_kind.text = "" if d.is_empty() else "%s%s" % [str(d.rarity).capitalize(), "  tier %d" % int(d.tier) if int(d.tier) > 0 else ""]
	_facts.text = "\n".join(GearMath.facts(d))
	_facts.visible = _facts.text != ""
	var c := GearMath.compare(id, Play.items()) if not worn else {}
	var mark: String = {"up": "Better: ", "down": "Worse: "}.get(c.get("tone", ""), "")
	_versus.text = "In use" if worn else (mark + str(c.get("text", "")))
	_versus.add_theme_color_override("font_color", Ui.GOLD if worn else GearMath.tone(c.get("tone", "")))
	_versus.visible = _versus.text != ""
	_special.text = str(d.get("passive", ""))
	_special.visible = _special.text != ""
	_about.text = Ui.about(id)
