class_name Interact
extends RefCounted
## One thing the interact button can do somewhere. Make one, hand it to Game.offer(), and take it back with
## Game.withdraw() (or let it go with its `owner`).

var at: Vector3
var r := 2.4
## what the button does here, in a word or two: "Talk to Aldric", "Chop". A Callable returning String may change it;
## an empty answer means there is nothing to do here just now.
var label: Variant = ""
var act: Callable
## work done with the hands or a tool: the attack trigger does it too, and keeps on while it is held
var work := false
var owner: Object
## higher wins when two are in reach
var rank := 0
var node: Node3D ## when set, `at` follows it


static func make(p_at: Vector3, p_label: Variant, p_act: Callable, p_r := 2.4) -> Interact:
	var i := Interact.new()
	i.at = p_at
	i.label = p_label
	i.act = p_act
	i.r = p_r
	return i


func words() -> String:
	return str(label.call()) if label is Callable else str(label)
