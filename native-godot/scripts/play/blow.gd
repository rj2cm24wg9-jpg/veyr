class_name Blow
extends RefCounted
## One blow on its way to a target.

var damage := 0
var from := Vector3.ZERO
var heavy := false
var fire := false
## Takes poise as a heavy blow does.
var hard := false
## Weapon family: sword, axe, mace, spear, dagger, greatsword, bow, staff, fists, pick.
var family := ""
var poise := 1.0
## The character that struck.
var by := ""


static func of(damage_: int, from_: Vector3, by_ := "", heavy_ := false, fire_ := false) -> Blow:
	var b := Blow.new()
	b.damage = damage_
	b.from = from_
	b.by = by_
	b.heavy = heavy_
	b.fire = fire_
	return b
