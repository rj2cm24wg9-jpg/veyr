class_name LanternRound
extends RefCounted
## Which of a village's lanterns burn, and how far each flame has grown. As night comes they are lit one after another, and
## at dawn they go out in reverse. It is read off the clock, so everyone in a realm sees the same one
## (web/src/game/world/hearthfen-lanterns.ts).

const FIRST := 0.09 ## between the noticeboard's lantern and your own window, of the lamps' level
const LAST := 0.18
const GROW := 0.9 ## seconds a flame takes to grow, and to die
const DIE := 0.5

var lit := PackedByteArray()
var level := PackedFloat32Array()
var turned := false ## one was lit or put out at the last step

var _night := -1.0
var _still := false


func _init(count: int) -> void:
	lit.resize(count)
	level.resize(count)


## The lamps' level at which one is lit.
static func due(i: int, count: int) -> float:
	return FIRST + (LAST - FIRST) * i / maxi(1, count - 1)


## `night` is the lamps' level, 0 by day to 1. True while anything changes.
func step(night: float, dt: float) -> bool:
	turned = false
	if _still and night == _night:
		return false
	for i in lit.size():
		var on := int(night > due(i, lit.size()))
		if on != lit[i]:
			lit[i] = on
			turned = true
	if _night < 0.0: # whoever comes by night finds them burning
		for i in lit.size():
			level[i] = lit[i]
		turned = true
	_night = night
	_still = not turned
	for i in lit.size():
		if level[i] != lit[i]:
			level[i] = clampf(level[i] + (dt / GROW if lit[i] else -dt / DIE), 0.0, 1.0)
			_still = false
	return not _still
