class_name Target
extends Node3D
## Anything a blow can land on: a foe, a beast, a boss, a boss's helper. The hero's swing, an arrow, a burst of fire and
## the lock all work on this and need to know nothing else. `global_position` is its feet.

signal fell(target: Target)

## Everybody in the land who can be struck. A target puts itself in and takes itself out.
static var all: Array[Target] = []

## Id in the realm ("" for one it does not know).
var key := ""
var kind := ""
var radius := 0.45
var height := 1.8
var yaw := 0.0
var alive := true
var hp := 1.0
var max_hp := 1.0
## Never struck by chance or locked: calm beasts.
var calm := false


func _enter_tree() -> void:
	all.append(self)


func _exit_tree() -> void:
	all.erase(self)


## Can be fought now (a boss before its fight cannot).
func open() -> bool:
	return alive


## Takes a blow. Answers what it really took off, 0 when it did nothing.
func take(_blow: Blow) -> int:
	return 0


func stagger(_seconds: float) -> void:
	pass


## "" or the word for why this moment is worth more: Reeling, Backstab, Opening.
func opening(_from: Vector3) -> String:
	return ""


func unaware() -> bool:
	return false
