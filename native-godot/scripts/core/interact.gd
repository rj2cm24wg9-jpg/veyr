class_name Interact
extends "res://scripts/play/near.gd".Thing
## One thing the interact button can do somewhere. Make one, hand it to Play.offer(), and take it back with
## Play.withdraw() (or let it go with its `owner`).

## how near the hero must be
var r: float:
	get: return reach
	set(v): reach = v
## what the button does here, in a word or two: "Talk to Aldric", "Chop". A Callable returning String may change it;
## an empty answer means there is nothing to do here just now.
var label: Variant:
	get: return words
	set(v): words = v
## higher wins when two are in reach
var rank := 0:
	set(v):
		rank = v
		weight = v * 10.0
## when set, `at` follows it
var node: Node3D:
	get: return on
	set(v): on = v
## work done with the hands or a tool: the attack trigger does it too, and keeps on while it is held
var work := false
var owner: Object:
	set(v):
		owner = v
		_owned = v != null
var _owned := false


static func make(p_at: Vector3, p_label: Variant, p_act: Callable, p_r := 2.4) -> Interact:
	var i := Interact.new()
	i.id = "offer_%d" % i.get_instance_id()
	i.at = p_at
	i.words = p_label
	i.act = p_act
	i.reach = p_r
	return i


func text() -> String:
	if _owned and not is_instance_valid(owner):
		return ""
	return str(words.call()) if words is Callable else str(words)
